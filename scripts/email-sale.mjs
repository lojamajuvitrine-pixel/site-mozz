// E-mail do Sale de Virada para a base do site (31/12/2026, texto e envio aprovados pelo Brunno).
// Quem recebe: quem deixou e-mail no site - comprou, comecou uma compra, pegou cupom ou se
// cadastrou na Black Friday. Clientes so' da loja fisica (crm_clientes) NAO entram: ninguem
// perguntou a eles se queriam novidades.
// Remetente: dominio de notificacoes da loja (Resend). Respostas vao para o e-mail de alertas.
// Nao repete quem ja' recebeu e pula quem pediu para sair (tabela emails_campanha, campanha "sair").
// MODO=previa manda 1 exemplo so' para o Brunno; MODO=enviar manda em lotes de 25 a cada 5 min.
// SO_HTML=arquivo grava o HTML de exemplo e sai (conferencia local, sem enviar nada).
//
// Repositorio PUBLICO: os logs do Actions sao publicos, entao aqui so' se imprime contagem.
import { writeFileSync } from "node:fs";

const CAMPANHA = "sale-virada-2026";
const REMETENTE = "Loja Mozz <loja@notificacoes.lojamozz.com.br>";
const ASSUNTO = "Sale de Virada: 50% off e Reserva com 60%";
const SITE = "https://lojamozz.com.br";
const WHATSAPP_LOJA = "5542988351888";
const LOTE = 25;
const PAUSA_MS = 5 * 60 * 1000;

const escapar = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const primeiroNome = (n) => {
  const p = String(n ?? "").trim().split(/\s+/)[0] ?? "";
  return /^[\p{L}'-]{2,}$/u.test(p) ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : "";
};

function bloco(percentual, marcas) {
  return `<td width="50%" valign="top" style="padding:0 5px"><div style="border:1px solid #8a7340;padding:14px 10px;text-align:center">
<div style="font:bold 40px Georgia,serif;color:#c9a45c;line-height:1">${percentual}%<span style="font:bold 12px Arial;letter-spacing:3px"> OFF</span></div>
<div style="font:13px/1.4 Arial;color:#fff;margin-top:8px">${marcas}</div></div></td>`;
}

function html(nome) {
  const zap = `https://wa.me/${WHATSAPP_LOJA}?text=${encodeURIComponent("Oi! Vi o e-mail do Sale de Virada da Mozz e quero ajuda para escolher.")}`;
  const ola = nome ? `Oi, ${escapar(nome)}!` : "Oi!";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f4f1ec">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#f4f1ec"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;background:#fff">
<tr><td style="background:#111;padding:26px 20px 8px;text-align:center">
<div style="font:13px Arial;letter-spacing:6px;color:#c9a45c">MOZZ</div>
<div style="font:italic 30px Georgia,serif;color:#fff;margin-top:10px">Sale de Virada</div>
<div style="font:12px Arial;letter-spacing:3px;color:#c9a45c;margin-top:8px">SÓ ATÉ DOMINGO, 23H59</div></td></tr>
<tr><td style="background:#111;padding:10px 13px 24px"><table width="100%" cellpadding="0" cellspacing="0" role="presentation"><tr>
${bloco(50, "Farm, NV,<br>Animale e Foxton")}
${bloco(60, "Todas as peças<br>Reserva")}
</tr></table></td></tr>
<tr><td style="padding:22px 18px 6px;font:15px/1.55 Arial;color:#333">${ola} Aqui é o Brunno, da Mozz.<br><br>Até domingo, 23h59, as roupas do site estão em sale: <b>Farm, NV, Animale e Foxton com 50% off</b> e <b>Reserva com 60% off</b>.<br><br>Pague no Pix ou parcele no cartão, com os juros do cartão. O PAC sai por R$ 20 para todo o Brasil.</td></tr>
<tr><td align="center" style="padding:16px 18px 6px"><a href="${SITE}/relampago?origem=email-sale" style="display:inline-block;background:#c9a45c;color:#111;font:bold 15px Arial;letter-spacing:1px;padding:14px 34px;text-decoration:none">VER AS PEÇAS</a></td></tr>
<tr><td align="center" style="padding:6px 18px 14px;font:13px Arial;color:#666">Prefere falar com a loja? <a href="${zap}" style="color:#111">Chame no WhatsApp</a>.</td></tr>
<tr><td style="padding:6px 18px 24px;font:14px/1.5 Arial;color:#333">Um abraço,<br><b>Brunno</b> · Mozz, Reserva-PR<br><span style="font-size:11px;color:#999">Você recebeu este e-mail porque comprou ou se cadastrou na loja online da Mozz (lojamozz.com.br). Se não quiser mais receber, responda "sair".</span></td></tr>
</table></td></tr></table></body></html>`;
}

if (process.env.SO_HTML) {
  writeFileSync(process.env.SO_HTML, html("Maria"));
  console.log("HTML de exemplo gravado.");
  process.exit(0);
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const CHAVE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const RESEND = process.env.RESEND_API_KEY;
const MODO = process.env.MODO === "enviar" ? "enviar" : "previa";

if (!SUPABASE_URL || !CHAVE || !RESEND) {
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
// le uma tabela inteira, de 1000 em 1000 linhas
async function todas(tabela, colunas) {
  const linhas = [];
  for (let inicio = 0; ; inicio += 1000) {
    const parte = (await supabase(`${tabela}?select=${colunas}&email=not.is.null&order=email&limit=1000&offset=${inicio}`)) ?? [];
    linhas.push(...parte);
    if (parte.length < 1000) break;
  }
  return linhas;
}

// ---------- quem recebe ----------
const [pedidos, checkouts, black, cupom] = await Promise.all([
  todas("pedidos", "email,nome"),
  todas("checkouts", "email,nome"),
  todas("black_friday_cadastros", "email,nome"),
  todas("cadastros_cupom", "email"),
]);
const base = new Map();
// a ordem define a prioridade do envio: quem ja' comprou primeiro
for (const [fonte, linhas] of [["pedidos", pedidos], ["checkouts", checkouts], ["black", black], ["cupom", cupom]]) {
  for (const l of linhas) {
    const email = String(l.email ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) continue;
    const c = base.get(email) ?? { email, nome: "", fonte };
    if (!c.nome) c.nome = primeiroNome(l.nome);
    base.set(email, c);
  }
}
const clientes = [...base.values()];

const marcados = (await supabase(`emails_campanha?campanha=in.(${CAMPANHA},sair)&select=email,campanha`)) ?? [];
const jaEnviados = new Set(marcados.filter((x) => x.campanha === CAMPANHA).map((x) => String(x.email).toLowerCase()));
const sairam = new Set(marcados.filter((x) => x.campanha === "sair").map((x) => String(x.email).toLowerCase()));

const configDestino = await supabase("config_privada?chave=eq.email_alertas&select=valor");
const responderPara = configDestino?.[0]?.valor;

let ultimaFalha = "";
async function enviar(para, assunto, corpoHtml) {
  const corpo = { from: REMETENTE, to: [para], subject: assunto, html: corpoHtml };
  if (responderPara) {
    corpo.reply_to = responderPara;
    corpo.headers = { "List-Unsubscribe": `<mailto:${responderPara}?subject=sair>` };
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  if (!r.ok) {
    // motivo da recusa do Resend (so' codigo e nome do erro, nunca o destinatario)
    const erro = await r.json().catch(() => ({}));
    ultimaFalha = `${r.status} ${erro?.name ?? ""}`.trim();
  }
  return r.ok;
}

if (MODO === "previa") {
  if (!responderPara) { console.log("Sem e-mail de alertas configurado."); process.exit(0); }
  const ok = await enviar(responderPara, `[PRÉVIA] ${ASSUNTO}`, html("Brunno"));
  console.log(`Previa: ${ok ? "enviada" : "falhou"}. Base: ${clientes.length} e-mails, ${sairam.size} pediram para sair, ${jaEnviados.size} ja' receberam.`);
  process.exit(0);
}

let enviados = 0, pulados = 0, falhas = 0, noLote = 0;
for (const c of clientes) {
  if (jaEnviados.has(c.email) || sairam.has(c.email)) { pulados++; continue; }
  if (noLote >= LOTE) {
    console.log(`Lote concluido (${enviados} enviados ate' agora). Pausa de 5 min.`);
    await new Promise((r) => setTimeout(r, PAUSA_MS));
    noLote = 0;
  }
  if (await enviar(c.email, ASSUNTO, html(c.nome))) {
    await supabase("emails_campanha", { method: "POST", body: JSON.stringify({ email: c.email, campanha: CAMPANHA, tipo: c.fonte }), headers: { Prefer: "return=minimal" } });
    enviados++;
  } else {
    falhas++;
    // cota do Resend estourada: nao adianta insistir - para e avisa
    if (/quota|limit/i.test(ultimaFalha)) {
      console.log(`Parou: o Resend recusou o envio (${ultimaFalha}).`);
      break;
    }
  }
  noLote++;
  await new Promise((r) => setTimeout(r, 1500));
}
console.log(`Envio: ${enviados} enviados, ${pulados} pulados, ${falhas} falhas, de ${clientes.length} na base.${ultimaFalha ? ` Ultima falha: ${ultimaFalha}.` : ""}`);
