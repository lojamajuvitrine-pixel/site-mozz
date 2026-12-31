import { NextRequest, NextResponse } from "next/server";
import { campanhaSiteInteiroAtiva } from "@/lib/relampago";
import { clienteServico } from "@/lib/operacao";
import { coresDoProduto, listarProdutos, tamanhosDisponiveisDoColor, type Produto } from "@/lib/produtos";

// Checkout parado ha' 30 minutos: avisa a loja (e-mail com botao de WhatsApp) e manda UMA vez
// para a cliente o e-mail "sua sacola ficou guardada".
//
// 17/12/2026 (Brunno): isso rodava pelo agendador do GitHub (scripts/alertas-checkout.mjs), que
// deveria disparar a cada 10 minutos mas estava disparando a cada ~6 horas - o aviso chegava
// tarde demais. Agora quem chama esta rota a cada 10 minutos e' o relogio do proprio banco
// (pg_cron no Supabase, job "checkouts-parados"). A rota nao devolve dado nenhum e nao repete
// envio (a funcao checkouts_para_alerta so' traz quem ainda nao foi avisado), entao chamar de
// novo nao faz mal a ninguem.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SITE = "https://lojamozz.com.br";
const WHATSAPP_LOJA = "5542988351888";
const REMETENTE_ALERTA = "MOZZ Alertas <alertas@notificacoes.lojamozz.com.br>";
const REMETENTE_CLIENTE = "Loja Mozz <loja@notificacoes.lojamozz.com.br>";
const ETAPAS: Record<string, string> = { dados: "parou nos dados", entrega: "parou na entrega", pagamento: "parou no pagamento" };
const UNICO = new Set(["Único", "Unico", "U", "UN"]);

type ItemSacola = { id?: string; nome?: string; marca?: string; cor?: string; tamanho?: string; quantidade?: number };
type CheckoutParado = { id: string; etapa: string | null; nome: string | null; whatsapp: string | null; email: string | null; itens: ItemSacola[] | null; total: number | null; atualizado_em: string };
type PecaEmail = { id: string; nome: string; preco: number; precoOriginal?: number; img: string };

const escapar = (t: unknown) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const brl = (v: unknown) => Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const primeiroNome = (n: unknown) => {
  const p = String(n ?? "").trim().split(/\s+/)[0] ?? "";
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
};
const titulo = (n: string) => n.replace(/\s*-\s*nv\d+\s*$/i, "").toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
const nomeCurto = (n: string) => {
  const t = titulo(n);
  return t.length <= 30 ? t : t.slice(0, 29).replace(/\s+\S*$/, "");
};

function linkWhatsappCliente(telefone: string, mensagem: string): string | null {
  let numero = telefone.replace(/\D/g, "");
  if (numero.length === 10 || numero.length === 11) numero = `55${numero}`;
  if (numero.length < 12) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}

async function enviarEmail(corpo: Record<string, unknown>): Promise<boolean> {
  const chave = process.env.RESEND_API_KEY;
  if (!chave) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify(corpo)
  });
  return r.ok;
}

function pecaNoTamanho(p: Produto, tamanho: string): PecaEmail | null {
  if (!p.imagem) return null;
  for (const c of coresDoProduto(p)) {
    if (c.imagens.length === 0) continue;
    const disponiveis = tamanhosDisponiveisDoColor(c);
    if (disponiveis.includes(tamanho) || (UNICO.has(tamanho) && disponiveis.some((t) => UNICO.has(t)))) {
      return { id: p.id, nome: p.nome, preco: p.preco, precoOriginal: p.precoOriginal, img: c.imagens[0] };
    }
  }
  return null;
}

function montarEmailSacola(produtos: Produto[], nome: string | null, itens: ItemSacola[]): { assunto: string; html: string } | null {
  const cliente = primeiroNome(nome);
  const item = itens.find((i) => i?.id && i?.tamanho);
  if (!cliente || !item?.id || !item.tamanho) return null;
  const tamanho = item.tamanho;
  const original = produtos.find((x) => String(x.id) === String(item.id).split("--")[0]);
  if (!original) return null;
  const guardada = pecaNoTamanho(original, tamanho);
  const precoRef = guardada?.preco ?? original.preco;
  const vistas = new Set<string>();
  const parecidas = produtos
    .filter((p) => p.marca === original.marca && p.id !== original.id)
    .map((p) => pecaNoTamanho(p, tamanho))
    .filter((x): x is PecaEmail => !!x)
    .sort((a, b) => Math.abs(a.preco - precoRef) - Math.abs(b.preco - precoRef))
    .filter((x) => {
      const base = x.nome.split(" - ")[0].trim().toLowerCase();
      if (vistas.has(base)) return false;
      vistas.add(base);
      return true;
    })
    .slice(0, 6);
  if (!guardada && parecidas.length < 3) return null;

  const link = (id: string) => `${SITE}/produto/${id}?origem=email-sacola`;
  const precoHtml = (x: PecaEmail) =>
    x.precoOriginal && x.precoOriginal > x.preco
      ? `<span style="color:#999;text-decoration:line-through;font-size:11px">${brl(x.precoOriginal)}</span> <b style="color:#1a1a1a">${brl(x.preco)}</b>`
      : `<b style="color:#1a1a1a">${brl(x.preco)}</b>`;
  const celulas = parecidas.map(
    (x) => `<td width="33%" valign="top" style="padding:4px"><a href="${link(x.id)}" style="text-decoration:none;color:#1a1a1a"><img src="${SITE}${x.img}" alt="${escapar(nomeCurto(x.nome))}" width="180" style="display:block;width:100%;height:auto;border:1px solid #c9a45c"><div style="font:italic 12px Georgia,serif;margin:6px 2px 2px;line-height:1.25">${escapar(nomeCurto(x.nome))}</div><div style="font:13px Arial,sans-serif;margin:0 2px 8px">${precoHtml(x)}</div></a></td>`
  );
  while (celulas.length % 3) celulas.push(`<td width="33%"></td>`);
  let grade = "";
  for (let i = 0; i < celulas.length; i += 3) grade += `<tr>${celulas.slice(i, i + 3).join("")}</tr>`;

  const abertura = guardada
    ? `Vi que você deixou <b>${escapar(titulo(guardada.nome))} (${escapar(tamanho)})</b> na sacola do site. Ela ainda está disponível:`
    : `A peça que você deixou na sacola (${escapar(titulo(original.nome))}) acabou no tamanho ${escapar(tamanho)}, mas separei peças <b>${escapar(original.marca)}</b> parecidas no seu tamanho.`;
  const destaque = guardada
    ? `<tr><td style="padding:4px 18px 14px;text-align:center"><a href="${link(guardada.id)}" style="text-decoration:none;color:#1a1a1a"><img src="${SITE}${guardada.img}" alt="${escapar(nomeCurto(guardada.nome))}" width="300" style="display:block;margin:0 auto;width:60%;height:auto;border:1px solid #c9a45c"><div style="font:italic 16px Georgia,serif;margin:10px 0 4px">${escapar(titulo(guardada.nome))} · ${escapar(tamanho)}</div><div style="font:15px Arial">${precoHtml(guardada)}</div><div style="display:inline-block;margin-top:12px;background:#111;color:#fff;font:bold 14px Arial;padding:12px 24px">FINALIZAR MINHA COMPRA</div></a></td></tr>`
    : "";
  const blocoParecidas = parecidas.length
    ? `${guardada ? `<tr><td style="padding:8px 18px 4px;font:15px/1.5 Arial;color:#333">Se quiser ver outras opções, separei mais peças <b>${escapar(original.marca)}</b> no seu tamanho:</td></tr>` : ""}<tr><td style="padding:4px 10px"><table width="100%" cellpadding="0" cellspacing="0" role="presentation">${grade}</table></td></tr>`
    : "";
  const zap = `https://wa.me/${WHATSAPP_LOJA}?text=${encodeURIComponent(`Oi! Deixei ${titulo(original.nome)} na sacola do site e quero ajuda para finalizar.`)}`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f4f1ec">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#f4f1ec"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;background:#fff">
<tr><td style="background:#111;padding:26px 20px;text-align:center">
<div style="font:13px Arial;letter-spacing:6px;color:#c9a45c">MOZZ</div>
<div style="font:italic 26px Georgia,serif;color:#fff;margin-top:10px">${escapar(cliente)}, sua sacola ficou guardada</div></td></tr>
<tr><td style="padding:20px 18px 8px;font:15px/1.5 Arial;color:#333">Oi, ${escapar(cliente)}! Aqui é o Brunno, proprietário da Mozz.<br><br>${abertura}</td></tr>
${destaque}
${blocoParecidas}
<tr><td style="padding:8px 18px"><div style="background:#111;color:#fff;text-align:center;padding:16px;font:14px/1.6 Arial">${campanhaSiteInteiroAtiva() ? "Metade do preço até domingo · Pix ou cartão · primeira troca grátis" : "10% off no Pix · até 10x sem juros · primeira troca grátis"}</div></td></tr>
<tr><td align="center" style="padding:14px 18px"><a href="${zap}" style="display:inline-block;background:#c9a45c;color:#111;font:bold 14px Arial;padding:13px 26px;text-decoration:none">FALAR COM A LOJA NO WHATSAPP</a></td></tr>
<tr><td style="padding:6px 18px 24px;font:14px Arial;color:#333">Um abraço,<br><b>Brunno</b> · Mozz, Reserva-PR<br><span style="font-size:11px;color:#999">Você recebeu este e-mail porque começou uma compra na loja online da Mozz (lojamozz.com.br). É um aviso único sobre a sua sacola. Se não quiser receber e-mails da Mozz, responda "sair".</span></td></tr>
</table></td></tr></table></body></html>`;
  const assunto = guardada ? `${cliente}, sua ${nomeCurto(guardada.nome)} ainda está aqui` : `${cliente}, separei peças ${original.marca} no seu tamanho`;
  return { assunto, html };
}

async function processar() {
  const supabase = clienteServico();
  if (!supabase || !process.env.RESEND_API_KEY) return { ok: false };
  const { data: config } = await supabase.from("config_privada").select("valor").eq("chave", "email_alertas").maybeSingle();
  const destino = config?.valor as string | undefined;
  if (!destino) return { ok: false };

  const { data } = await supabase.rpc("checkouts_para_alerta");
  const checkouts = ((data ?? []) as CheckoutParado[]).slice(0, 10);
  if (checkouts.length === 0) return { ok: true, avisos: 0, sacolas: 0 };
  const produtos = await listarProdutos();
  let avisos = 0;
  let sacolas = 0;

  for (const c of checkouts) {
    const itens = Array.isArray(c.itens) ? c.itens : [];
    const pecas = itens
      .map((i) => [i.nome, i.marca, i.cor, i.tamanho].filter(Boolean).join(", ") + ((i.quantidade ?? 1) > 1 ? ` (${i.quantidade})` : ""))
      .join("; ");
    const peca = itens[0]?.nome ?? "peça";
    const hora = new Date(c.atualizado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
    const mensagem = `Oi, ${primeiroNome(c.nome)}! Aqui é da Mozz. Vi que você começou a compra da ${peca} e não chegou a finalizar. Posso te ajudar? No Pix você ainda ganha 10% off, ou te mando um link de cartão.`;
    const whatsapp = c.whatsapp ? linkWhatsappCliente(c.whatsapp, mensagem) : null;
    // Dados completos no aviso (17/12/2026, pedido do Brunno): CPF, endereco e frete que a cliente ja'
    // tiver preenchido - quem parou na etapa de dados ainda nao informou nenhum dos tres.
    const { data: extra } = await supabase.from("checkouts").select("cpf, endereco, frete, origem").eq("id", c.id).maybeSingle();
    const e = (extra?.endereco ?? null) as Record<string, string | null> | null;
    const f = (extra?.frete ?? null) as { transportadora?: string | null; servico?: string | null; preco?: number | null } | null;
    const naoInformou = "ainda não informou";
    const endereco = e && (e.rua || e.cep || e.cidade)
      ? [[e.rua, e.numero].filter(Boolean).join(", ") + (e.complemento ? ` (${e.complemento})` : ""), e.bairro, [e.cidade, e.uf].filter(Boolean).join("/"), e.cep ? `CEP ${e.cep}` : null]
          .filter(Boolean)
          .join(" · ")
      : naoInformou;
    const freteEscolhido = f && (f.servico || f.transportadora)
      ? `${[f.transportadora, f.servico].filter(Boolean).join(" ")}${f.preco == null ? "" : ` · ${Number(f.preco) === 0 ? "grátis" : brl(Number(f.preco))}`}`
      : naoInformou;
    const linhas = [
      `<b>${escapar(c.nome || "Cliente sem nome")}</b> ${ETAPAS[c.etapa ?? ""] ?? "parou no checkout"} às ${hora} e não pagou.`,
      `Peças: ${escapar(pecas || "-")} · Total: ${brl(c.total)}`,
      `WhatsApp: ${escapar(c.whatsapp || "-")} · E-mail: ${escapar(c.email || "-")}`,
      `CPF: ${escapar(String(extra?.cpf || naoInformou))} · Origem: ${escapar(String(extra?.origem || "não registrada"))}`,
      `Endereço: ${escapar(endereco)}`,
      `Frete escolhido: ${escapar(freteEscolhido)}`
    ];
    const htmlAlerta = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">${linhas.map((l) => `<p style="margin:0 0 8px">${l}</p>`).join("")}${
      whatsapp ? `<p style="margin:20px 0"><a href="${escapar(whatsapp)}" style="background:#1a1a1a;color:#fff;padding:12px 20px;text-decoration:none;display:inline-block">Chamar no WhatsApp</a></p>` : ""
    }</div>`;
    const avisou = await enviarEmail({ from: REMETENTE_ALERTA, to: [destino], subject: `Checkout parado – ${c.nome || "cliente"}, ${brl(c.total)}`, html: htmlAlerta });
    if (!avisou) continue; // tenta de novo na proxima rodada
    await supabase.from("checkouts").update({ alerta_enviado_em: new Date().toISOString() }).eq("id", c.id);
    avisos += 1;

    // e-mail para a cliente: uma vez, e nao para quem recebeu e-mail da loja nos ultimos dias
    try {
      const email = String(c.email ?? "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) continue;
      const haTresDias = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
      const haSeteDias = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const { data: campanha } = await supabase.from("emails_campanha").select("email").eq("email", email).gte("enviado_em", haTresDias).limit(1);
      if (campanha?.length) continue;
      const { data: anteriores } = await supabase.from("checkouts").select("id").ilike("email", email).gte("email_sacola_enviado_em", haSeteDias).limit(1);
      if (anteriores?.length) continue;
      const sacola = montarEmailSacola(produtos, c.nome, itens);
      if (!sacola) continue;
      const enviou = await enviarEmail({
        from: REMETENTE_CLIENTE,
        to: [email],
        reply_to: destino,
        subject: sacola.assunto,
        html: sacola.html,
        headers: { "List-Unsubscribe": `<mailto:${destino}?subject=sair>` }
      });
      if (!enviou) continue;
      await supabase.from("checkouts").update({ email_sacola_enviado_em: new Date().toISOString() }).eq("id", c.id);
      sacolas += 1;
    } catch {
      // o aviso da loja ja' foi; o e-mail da cliente fica para la'
    }
  }
  return { ok: true, avisos, sacolas };
}

export async function POST(request: NextRequest) {
  if (request.headers.get("x-rotina") !== "mozz") return NextResponse.json({ ok: false }, { status: 404 });
  const resultado = await processar();
  return NextResponse.json({ ok: resultado.ok });
}
