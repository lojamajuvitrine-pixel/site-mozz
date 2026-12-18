// Rotina diaria dos anuncios (pedido do Brunno em 17/12/2026: "automatize uma melhora
// estrutural, verificando o que funciona e o que nao funciona, melhorando o funil").
//
// 1) Peca que recebeu 40 ou mais visitantes do Google Shopping em 14 dias e nao teve nenhuma
//    sacola sai do anuncio do Google por 7 dias (tabela anuncio_pausas; o feed le dali). Depois
//    volta sozinha para um teste novo e so' pode ser pausada de novo 7 dias apos voltar.
// 2) Manda para o e-mail de alertas da loja o resumo do dia anterior: funil do site por origem,
//    pedidos, o que saiu e o que voltou ao anuncio e as pecas que mais geraram sacola.
//
// MODO=conferir nao grava nem manda e-mail, so' mostra o que faria.
// Repositorio publico: o log so' tem contagem e nome de produto, nunca dado de cliente.
import { readFileSync } from "node:fs";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const CHAVE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const RESEND = process.env.RESEND_API_KEY;
const MODO = process.env.MODO === "conferir" ? "conferir" : "rodar";
const REMETENTE = "MOZZ Alertas <alertas@notificacoes.lojamozz.com.br>";
const MINIMO_VISITANTES = 40;
const DIAS_JANELA = 14;
const DIAS_PAUSA = 7;
const DIAS_TESTE = 7;

if (!SUPABASE_URL || !CHAVE) {
  console.log("Faltam variaveis de ambiente - nada a fazer.");
  process.exit(0);
}
const cabecalhos = { apikey: CHAVE, Authorization: `Bearer ${CHAVE}`, "Content-Type": "application/json" };
async function supabase(caminho, opcoes = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, { ...opcoes, headers: { ...cabecalhos, ...(opcoes.headers ?? {}) } });
  if (!r.ok) throw new Error(`Supabase ${caminho.split("?")[0]} respondeu ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const escapar = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const brl = (v) => Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const DIA_MS = 24 * 60 * 60 * 1000;
const agora = new Date();

// ---------- 1) o que sai e o que volta ao anuncio ----------
const catalogo = JSON.parse(readFileSync(new URL("../data/produtos.json", import.meta.url), "utf8"));
const idsPorNome = new Map();
for (const p of catalogo) {
  if (!p.temEstoque) continue;
  const chave = String(p.nome).trim().toLowerCase();
  idsPorNome.set(chave, [...(idsPorNome.get(chave) ?? []), String(p.id)]);
}
const desempenho = (await supabase("rpc/rotina_desempenho_pecas", { method: "POST", body: JSON.stringify({ dias: DIAS_JANELA }) })) ?? [];
const pausas = (await supabase("anuncio_pausas?select=produto_id,nome,volta_em,pausado_em&order=volta_em.desc")) ?? [];
const ultimaVolta = new Map();
for (const p of pausas) if (!ultimaVolta.has(p.produto_id)) ultimaVolta.set(p.produto_id, new Date(p.volta_em));

const novasPausas = [];
for (const d of desempenho) {
  if (Number(d.visitantes_shopping) < MINIMO_VISITANTES || Number(d.sacolas) > 0) continue;
  for (const id of idsPorNome.get(String(d.produto).trim().toLowerCase()) ?? []) {
    const volta = ultimaVolta.get(id);
    if (volta && volta > agora) continue; // ja' esta' pausada
    if (volta && agora - volta < DIAS_TESTE * DIA_MS) continue; // voltou ha' pouco: ainda em teste
    novasPausas.push({
      produto_id: id,
      nome: d.produto,
      motivo: `${d.visitantes_shopping} visitantes do Shopping em ${DIAS_JANELA} dias e nenhuma sacola`,
      visualizacoes: Number(d.visitantes_shopping),
      volta_em: new Date(agora.getTime() + DIAS_PAUSA * DIA_MS).toISOString()
    });
  }
}
const voltaram = pausas.filter((p) => new Date(p.volta_em) <= agora && agora - new Date(p.volta_em) < DIA_MS);
const pausadasAgora = pausas.filter((p) => new Date(p.volta_em) > agora).length + novasPausas.length;
const campeas = desempenho
  .filter((d) => Number(d.sacolas) > 0)
  .sort((a, b) => Number(b.sacolas) - Number(a.sacolas) || Number(a.visitantes) - Number(b.visitantes))
  .slice(0, 8);

console.log(`Modo: ${MODO}. Pecas avaliadas: ${desempenho.length}. Saem do anuncio hoje: ${novasPausas.length}. Voltam hoje: ${voltaram.length}.`);
for (const p of novasPausas) console.log(`   sai: ${p.nome} (${p.visualizacoes} visitantes, 0 sacola)`);
if (MODO === "conferir") process.exit(0);

if (novasPausas.length > 0) {
  await supabase("anuncio_pausas", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(novasPausas) });
}

// ---------- 2) resumo do dia anterior por e-mail ----------
if (!RESEND) process.exit(0);
const config = await supabase("config_privada?chave=eq.email_alertas&select=valor");
const destino = config?.[0]?.valor;
if (!destino) process.exit(0);

const ontem = new Date(agora.getTime() - DIA_MS).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const ontemBr = ontem.split("-").reverse().slice(0, 2).join("/");
const funil = (await supabase("rpc/rotina_funil_por_origem", { method: "POST", body: JSON.stringify({ dia: ontem }) })) ?? [];
const inicio = new Date(`${ontem}T03:00:00Z`).toISOString();
const fim = new Date(new Date(`${ontem}T03:00:00Z`).getTime() + DIA_MS).toISOString();
const pedidos = (await supabase(`pedidos?select=valor_total,origem&troca_de=is.null&criado_em=gte.${inicio}&criado_em=lt.${fim}`)) ?? [];
const sacolasEnviadas = (await supabase(`checkouts?select=id&email_sacola_enviado_em=gte.${inicio}&email_sacola_enviado_em=lt.${fim}`)) ?? [];
const cadastros = (await supabase(`cadastros_cupom?select=email&criado_em=gte.${inicio}&criado_em=lt.${fim}`)) ?? [];

const NOMES = { "google-shopping": "Google Shopping", meta: "Meta (Instagram/Facebook)", "google-organico": "Google (sem anúncio)", "ig/social": "Instagram (sem anúncio)", direto: "Direto", "email-natal": "E-mail de Natal", "email-sacola": "E-mail de sacola" };
const celula = (t, negrito = false) => `<td style="padding:6px 8px;border-bottom:1px solid #eee;${negrito ? "font-weight:bold;" : ""}">${t}</td>`;
const linhasFunil = funil
  .filter((f) => Number(f.viram) > 0 || Number(f.compra) > 0)
  .slice(0, 8)
  .map((f) => `<tr>${celula(escapar(NOMES[f.origem] ?? f.origem))}${celula(f.viram)}${celula(f.sacola)}${celula(f.whats)}${celula(f.checkout)}${celula(f.compra, true)}</tr>`)
  .join("");
const totalPedidos = pedidos.reduce((s, p) => s + Number(p.valor_total ?? 0), 0);
const lista = (itens) => (itens.length ? `<ul style="margin:6px 0 0;padding-left:18px">${itens.map((i) => `<li>${i}</li>`).join("")}</ul>` : `<p style="margin:6px 0 0;color:#777">Nenhuma.</p>`);

const html = `<div style="font-family:Arial,sans-serif;font-size:14.5px;line-height:1.5;color:#1a1a1a;max-width:620px">
<h2 style="font:600 20px Georgia,serif;margin:0 0 4px">Site Mozz: resumo de ${ontemBr}</h2>
<p style="margin:0 0 16px"><b>${pedidos.length} pedido(s)</b> no site, ${brl(totalPedidos)}. E-mails de sacola guardada enviados: ${sacolasEnviadas.length}. Cadastros com cupom: ${cadastros.length}.</p>
<h3 style="font-size:15px;margin:0 0 6px">Onde a cliente parou, por origem</h3>
<table style="border-collapse:collapse;width:100%;font-size:13.5px"><tr style="text-align:left;color:#777">${["Origem", "Viram peça", "Sacola", "WhatsApp", "Pagamento", "Compraram"].map((c) => `<th style="padding:6px 8px;border-bottom:1px solid #ccc;font-weight:normal">${c}</th>`).join("")}</tr>${linhasFunil}</table>
<h3 style="font-size:15px;margin:20px 0 0">Saíram do anúncio do Google hoje (por 7 dias)</h3>
${lista(novasPausas.map((p) => `${escapar(p.nome)}: ${p.visualizacoes} visitantes do Shopping em 14 dias e nenhuma sacola`))}
<h3 style="font-size:15px;margin:20px 0 0">Voltaram ao anúncio para novo teste</h3>
${lista(voltaram.map((p) => escapar(p.nome)))}
<h3 style="font-size:15px;margin:20px 0 0">Peças que mais geraram sacola em 14 dias</h3>
${lista(campeas.map((c) => `${escapar(c.produto)}: ${c.sacolas} sacola(s) em ${c.visitantes} visitantes`))}
<p style="margin:20px 0 0;color:#777;font-size:12.5px">Peças fora do anúncio agora: ${pausadasAgora}. O gasto do Google e do Meta não aparece aqui, só o que o site registrou.</p>
</div>`;

const resposta = await fetch("https://api.resend.com/emails", {
  method: "POST",
  headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
  body: JSON.stringify({ from: REMETENTE, to: [destino], subject: `Site Mozz ${ontemBr}: ${pedidos.length} pedido(s), ${novasPausas.length} peça(s) saíram do anúncio`, html })
});
console.log(`Resumo enviado: ${resposta.ok ? "sim" : "nao (" + resposta.status + ")"}`);
