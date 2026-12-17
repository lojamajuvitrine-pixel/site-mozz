// Checkout parado ha' 30 min sem pagar -> e-mail para o Brunno com botao de WhatsApp e a
// mensagem pronta (pedido dele em 06/12/2026). Roda a cada 10 min pelo GitHub Actions
// (.github/workflows/alertas-checkout.yml). Sem dependencias: so' fetch no Supabase e no Resend.
//
// Repositorio PUBLICO: os logs do Actions sao publicos, entao aqui so' se imprime contagem,
// nunca nome, e-mail ou telefone de cliente.
import { criarMontadorEmailSacola } from "./email-sacola.mjs";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const CHAVE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const RESEND = process.env.RESEND_API_KEY;
const REMETENTE = "MOZZ Alertas <alertas@notificacoes.lojamozz.com.br>";

if (!SUPABASE_URL || !CHAVE || !RESEND) {
  console.log("Faltam variaveis de ambiente - nada a fazer.");
  process.exit(0);
}

const cabecalhos = { apikey: CHAVE, Authorization: `Bearer ${CHAVE}`, "Content-Type": "application/json" };

const ETAPAS = { dados: "parou nos dados", entrega: "parou na entrega", pagamento: "parou no pagamento" };

const escapar = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const brl = (v) => Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const primeiroNome = (n) => {
  const p = String(n ?? "").trim().split(/\s+/)[0] ?? "";
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
};

function linkWhatsapp(telefone, mensagem) {
  let numero = String(telefone ?? "").replace(/\D/g, "");
  if (numero.length === 10 || numero.length === 11) numero = `55${numero}`;
  if (numero.length < 12) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}

async function supabase(caminho, opcoes = {}) {
  const resposta = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, { ...opcoes, headers: { ...cabecalhos, ...(opcoes.headers ?? {}) } });
  if (!resposta.ok) throw new Error(`Supabase ${caminho.split("?")[0]} respondeu ${resposta.status}`);
  const texto = await resposta.text();
  return texto ? JSON.parse(texto) : null;
}

const config = await supabase("config_privada?chave=eq.email_alertas&select=valor");
const destino = config?.[0]?.valor;
if (!destino) {
  console.log("Sem e-mail de alertas configurado.");
  process.exit(0);
}

const checkouts = (await supabase("rpc/checkouts_para_alerta", { method: "POST", body: "{}" })) ?? [];
let enviados = 0;

// 17/12/2026 (Brunno): alem do aviso para a loja, a cliente recebe UMA vez o e-mail "sua sacola
// ficou guardada" (scripts/email-sacola.mjs). Nao manda para quem recebeu e-mail da loja nos
// ultimos 3 dias (campanha) nem para quem ja' recebeu um de sacola nos ultimos 7 dias.
const REMETENTE_CLIENTE = "Loja Mozz <loja@notificacoes.lojamozz.com.br>";
const montarEmailSacola = criarMontadorEmailSacola((await supabase("produtos_site?select=produto_id,preco_especial,ativo")) ?? []);
let sacolasEnviadas = 0;
async function enviarEmailSacola(c) {
  const email = String(c.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return;
  const haTresDias = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const haSeteDias = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const campanha = await supabase(`emails_campanha?email=eq.${encodeURIComponent(email)}&enviado_em=gte.${haTresDias}&select=email&limit=1`);
  if (campanha?.length) return;
  const anteriores = await supabase(`checkouts?email=ilike.${encodeURIComponent(email)}&email_sacola_enviado_em=gte.${haSeteDias}&select=id&limit=1`);
  if (anteriores?.length) return;
  const mensagem = montarEmailSacola({ nome: c.nome, itens: Array.isArray(c.itens) ? c.itens : [] });
  if (!mensagem) return;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: REMETENTE_CLIENTE, to: [email], reply_to: destino, subject: mensagem.assunto, html: mensagem.html, headers: { "List-Unsubscribe": `<mailto:${destino}?subject=sair>` } })
  });
  if (!r.ok) return;
  await supabase(`checkouts?id=eq.${c.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ email_sacola_enviado_em: new Date().toISOString() }) });
  sacolasEnviadas += 1;
}

for (const c of checkouts) {
  const itens = Array.isArray(c.itens) ? c.itens : [];
  const pecas = itens
    .map((i) => [i.nome, i.marca, i.cor, i.tamanho].filter(Boolean).join(", ") + (i.quantidade > 1 ? ` (${i.quantidade})` : ""))
    .join("; ");
  const peca = itens[0]?.nome ?? "peça";
  const hora = new Date(c.atualizado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const mensagem = `Oi, ${primeiroNome(c.nome)}! Aqui é da Mozz. Vi que você começou a compra da ${peca} e não chegou a finalizar. Posso te ajudar? No Pix você ainda ganha 10% off, ou te mando um link de cartão.`;
  const whatsapp = c.whatsapp ? linkWhatsapp(c.whatsapp, mensagem) : null;

  const linhas = [
    `<b>${escapar(c.nome || "Cliente sem nome")}</b> ${ETAPAS[c.etapa] ?? "parou no checkout"} às ${hora} e não pagou.`,
    `Peças: ${escapar(pecas || "-")} · Total: ${brl(c.total)}`,
    `WhatsApp: ${escapar(c.whatsapp || "-")} · E-mail: ${escapar(c.email || "-")}`
  ];
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">${linhas
    .map((l) => `<p style="margin:0 0 8px">${l}</p>`)
    .join("")}${
    whatsapp
      ? `<p style="margin:20px 0"><a href="${escapar(whatsapp)}" style="background:#1a1a1a;color:#fff;padding:12px 20px;text-decoration:none;display:inline-block">Chamar no WhatsApp</a></p>`
      : ""
  }</div>`;

  const resposta = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: REMETENTE, to: [destino], subject: `Checkout parado – ${c.nome || "cliente"}, ${brl(c.total)}`, html })
  });
  if (!resposta.ok) {
    console.log(`Resend respondeu ${resposta.status} - tenta de novo na proxima rodada.`);
    continue;
  }
  await supabase(`checkouts?id=eq.${c.id}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ alerta_enviado_em: new Date().toISOString() })
  });
  enviados += 1;
  try {
    await enviarEmailSacola(c);
  } catch {
    console.log("E-mail de sacola nao enviado nesta rodada.");
  }
}

console.log(`Checkouts parados: ${checkouts.length}, alertas enviados: ${enviados}, e-mails de sacola para clientes: ${sacolasEnviadas}`);
