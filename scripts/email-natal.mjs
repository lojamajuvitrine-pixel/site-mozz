// E-mail de Natal personalizado (pedido do Brunno em 16/12/2026).
// - Quem ja' comprou no site: mosaico com 12 pecas da marca e do tamanho dela.
// - Quem nao comprou: "sua sacola ficou guardada" com a peca do carrinho + 9 parecidas.
// Cada foto e' um link para a peca no site. Botao de WhatsApp da loja.
// Remetente: dominio de notificacoes da loja (Resend). Respostas vao para o e-mail de alertas.
// MODO=previa manda 3 exemplos so' para o Brunno; MODO=enviar manda para as clientes em lotes
// de 20 a cada 10 min, sem repetir quem ja' recebeu (tabela emails_campanha).
//
// Repositorio PUBLICO: os logs do Actions sao publicos, entao aqui so' se imprime contagem.
import { readFileSync } from "node:fs";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const CHAVE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const RESEND = process.env.RESEND_API_KEY;
const MODO = process.env.MODO === "enviar" ? "enviar" : "previa";
const CAMPANHA = "natal-2026";
const REMETENTE = "Loja Mozz <loja@notificacoes.lojamozz.com.br>";
const SITE = "https://lojamozz.com.br";
const WHATSAPP_LOJA = "5542988351888";
const LOTE = 20;
const PAUSA_MS = 10 * 60 * 1000;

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

const escapar = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const brl = (v) => Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const primeiroNome = (n) => {
  const p = String(n ?? "").trim().split(/\s+/)[0] ?? "";
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
};
const titulo = (n) => String(n).replace(/\s*-\s*nv\d+\s*$/i, "").toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
const nomeCurto = (n) => {
  const t = titulo(n);
  return t.length <= 30 ? t : t.slice(0, 29).replace(/\s+\S*$/, "");
};
const maisFrequente = (lista) => {
  const c = new Map();
  for (const x of lista) if (x) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
};
const UNICO = new Set(["Único", "Unico", "U", "UN"]);
const ehBiquini = (n) => /biqu[ií]ni|mai[oô]/i.test(n);

// ---------- catalogo ----------
const produtos = JSON.parse(readFileSync(new URL("../data/produtos.json", import.meta.url), "utf8"));
const site = (await supabase("produtos_site?select=produto_id,preco_especial,ativo")) ?? [];
const precoEspecial = new Map();
const inativos = new Set();
for (const s of site) {
  if (s.ativo === false) inativos.add(String(s.produto_id));
  if (s.preco_especial != null) precoEspecial.set(String(s.produto_id), Number(s.preco_especial));
}

// peca disponivel com foto num tamanho (ou tamanho unico quando unico=true)
function pecaNoTamanho(p, tamanho, unico = false) {
  if (!p.temEstoque || inativos.has(String(p.id))) return null;
  for (const c of p.cores ?? []) {
    if (!c.imagens?.length) continue;
    const ok = unico ? c.tamanhosDisponiveis.some((t) => UNICO.has(t)) : c.tamanhosDisponiveis.includes(tamanho);
    if (ok) return { id: String(p.id), nome: p.nome, preco: p.preco, especial: precoEspecial.get(String(p.id)), img: c.imagens[0] };
  }
  return null;
}

function escolher(marca, tamanho, quantos, excluirIds = new Set(), precoRef = null) {
  const usadosImg = new Set();
  let biquinis = 0;
  const lista = [];
  const candidatos = (unico) =>
    produtos
      .filter((p) => p.marca === marca && !excluirIds.has(String(p.id)))
      .map((p) => pecaNoTamanho(p, tamanho, unico))
      .filter(Boolean)
      .sort((a, b) => (precoRef ? Math.abs(a.preco - precoRef) - Math.abs(b.preco - precoRef) : b.preco - a.preco));
  for (const unico of [false, true]) {
    for (const x of candidatos(unico)) {
      if (lista.length >= quantos) break;
      const chaveImg = x.img.split("/").pop().split("--")[0];
      const base = x.nome.split(" - ")[0].trim().toLowerCase();
      if (usadosImg.has(chaveImg) || lista.some((l) => l.id === x.id || l.nome.split(" - ")[0].trim().toLowerCase() === base)) continue;
      if (ehBiquini(x.nome)) {
        if (biquinis >= 1) continue;
        biquinis++;
      }
      usadosImg.add(chaveImg);
      lista.push(x);
    }
  }
  return lista;
}

// ---------- html ----------
const link = (id) => `${SITE}/produto/${id}?origem=email-natal`;
const precoHtml = (x) =>
  x.especial && x.especial < x.preco
    ? `<span style="color:#999;text-decoration:line-through;font-size:11px">${brl(x.preco)}</span><br><b style="color:#1a1a1a">${brl(x.especial)}</b>`
    : `<b style="color:#1a1a1a">${brl(x.preco)}</b>`;

function mosaico(pecas) {
  const celulas = pecas.map(
    (x) => `<td width="33%" valign="top" style="padding:4px"><a href="${link(x.id)}" style="text-decoration:none;color:#1a1a1a"><img src="${SITE}${x.img}" alt="${escapar(nomeCurto(x.nome))}" width="180" style="display:block;width:100%;height:auto;border:1px solid #c9a45c"><div style="font:italic 12px Georgia,serif;margin:6px 2px 2px;line-height:1.25">${escapar(nomeCurto(x.nome))}</div><div style="font:13px Arial,sans-serif;margin:0 2px 8px">${precoHtml(x)}</div></a></td>`
  );
  while (celulas.length % 3) celulas.push(`<td width="33%"></td>`);
  let linhas = "";
  for (let i = 0; i < celulas.length; i += 3) linhas += `<tr>${celulas.slice(i, i + 3).join("")}</tr>`;
  return `<table width="100%" cellpadding="0" cellspacing="0" role="presentation">${linhas}</table>`;
}

function envelope({ nome, marca, tamanho, abertura, destaque, pecas }) {
  const zap = `https://wa.me/${WHATSAPP_LOJA}?text=${encodeURIComponent(`Oi! Vi o e-mail de Natal da Mozz e quero ajuda com uma peça ${marca}.`)}`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f4f1ec">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#f4f1ec"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;background:#fff">
<tr><td style="background:#111;padding:26px 20px;text-align:center">
<div style="font:13px Arial;letter-spacing:6px;color:#c9a45c">NATAL MOZZ</div>
<div style="font:italic 26px Georgia,serif;color:#fff;margin-top:10px">${escapar(nome)}, separei para você</div>
<div style="font:13px Arial;letter-spacing:3px;color:#c9a45c;margin-top:8px">${escapar(marca.toUpperCase())} · TAMANHO ${escapar(tamanho)}</div></td></tr>
<tr><td style="padding:20px 18px 8px;font:15px/1.5 Arial;color:#333">Oi, ${escapar(nome)}! Aqui é o Brunno, proprietário da Mozz.<br><br>${abertura}</td></tr>
${destaque ?? ""}
<tr><td style="padding:4px 10px">${mosaico(pecas)}</td></tr>
<tr><td style="padding:8px 18px"><div style="background:#111;color:#fff;text-align:center;padding:16px;font:14px/1.6 Arial"><b style="color:#c9a45c">Chega antes do Natal:</b> comprando até 18/12 com SEDEX (Sul, Sudeste e Centro-Oeste)<br>Frete R$ 19 para todo o Brasil · 10% off no Pix · até 10x</div></td></tr>
<tr><td align="center" style="padding:14px 18px"><a href="${zap}" style="display:inline-block;background:#c9a45c;color:#111;font:bold 14px Arial;padding:13px 26px;text-decoration:none">FALAR COM A LOJA NO WHATSAPP</a></td></tr>
<tr><td style="padding:6px 18px 24px;font:14px Arial;color:#333">Um abraço,<br><b>Brunno</b> · Mozz, Reserva-PR<br><span style="font-size:11px;color:#999">Você recebeu este e-mail porque visitou a loja online da Mozz (lojamozz.com.br). Se não quiser mais receber, responda "sair".</span></td></tr>
</table></td></tr></table></body></html>`;
}

function emailCompradora(c) {
  const pecas = escolher(c.marca, c.tamanho, 12);
  if (pecas.length < 6) return null;
  const html = envelope({
    nome: c.nome,
    marca: c.marca,
    tamanho: c.tamanho,
    abertura: `Obrigado por comprar na Mozz! Vi que você gosta de <b>${escapar(c.marca)}</b> e separei ${pecas.length} peças que temos <b>no seu tamanho (${escapar(c.tamanho)})</b>. É só tocar na foto para ver no site.`,
    pecas,
  });
  return { assunto: `${c.nome}, separei ${pecas.length} peças ${c.marca} no seu tamanho para o Natal`, html };
}

function emailSacola(c) {
  // peca do carrinho que ainda existe no tamanho escolhido
  let guardada = null;
  for (const it of c.itens) {
    const idBase = String(it.id ?? "").split("--")[0];
    const p = produtos.find((x) => String(x.id) === idBase);
    const disp = p && pecaNoTamanho(p, it.tamanho) ;
    if (disp) { guardada = { ...disp, tamanho: it.tamanho }; break; }
  }
  const pecaCarrinho = c.itens[0]?.nome ? titulo(c.itens[0].nome) : "a peça";
  const precoRef = guardada ? guardada.especial ?? guardada.preco : Number(c.itens[0]?.preco) || null;
  const pecas = escolher(c.marca, c.tamanho, 9, new Set(guardada ? [guardada.id] : []), precoRef);
  if (pecas.length < 6 && !guardada) return null;
  const destaque = guardada
    ? `<tr><td style="padding:4px 18px 14px;text-align:center"><a href="${link(guardada.id)}" style="text-decoration:none;color:#1a1a1a"><img src="${SITE}${guardada.img}" alt="${escapar(nomeCurto(guardada.nome))}" width="300" style="display:block;margin:0 auto;width:60%;height:auto;border:1px solid #c9a45c"><div style="font:italic 16px Georgia,serif;margin:10px 0 4px">${escapar(titulo(guardada.nome))} · ${escapar(guardada.tamanho)}</div><div style="font:15px Arial">${precoHtml(guardada)}</div><div style="display:inline-block;margin-top:12px;background:#111;color:#fff;font:bold 14px Arial;padding:12px 24px">FINALIZAR MINHA COMPRA</div></a></td></tr>
<tr><td style="padding:8px 18px 4px;font:15px/1.5 Arial;color:#333">Se quiser ver outras opções, separei mais peças <b>${escapar(c.marca)}</b> no seu tamanho:</td></tr>`
    : "";
  const abertura = guardada
    ? `Vi que você deixou <b>${escapar(titulo(guardada.nome))} (${escapar(guardada.tamanho)})</b> na sacola do site. Ela ainda está disponível:`
    : `A peça que você deixou na sacola (${escapar(pecaCarrinho)}) acabou, mas separei peças <b>${escapar(c.marca)}</b> parecidas no seu tamanho (${escapar(c.tamanho)}). É só tocar na foto para ver no site.`;
  const assunto = guardada ? `${c.nome}, sua ${nomeCurto(guardada.nome)} ainda está aqui` : `${c.nome}, separei peças ${c.marca} no seu tamanho`;
  return { assunto, html: envelope({ nome: c.nome, marca: c.marca, tamanho: c.tamanho, abertura, destaque, pecas }) };
}

// ---------- clientes ----------
const checkouts = (await supabase("checkouts?select=email,nome,itens,numeros_pedido,aceita_marketing,atualizado_em&email=not.is.null&order=atualizado_em.desc")) ?? [];
const porEmail = new Map();
for (const ck of checkouts) {
  const email = String(ck.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) continue;
  const c = porEmail.get(email) ?? { email, nome: primeiroNome(ck.nome), itens: [], comprou: false, opt: false };
  if (Array.isArray(ck.itens)) c.itens.push(...ck.itens);
  if (Array.isArray(ck.numeros_pedido) && ck.numeros_pedido.length) c.comprou = true;
  if (ck.aceita_marketing) c.opt = true;
  porEmail.set(email, c);
}
const clientes = [];
for (const c of porEmail.values()) {
  c.marca = maisFrequente(c.itens.map((i) => i.marca));
  c.tamanho = maisFrequente(c.itens.map((i) => i.tamanho).filter((t) => t && !UNICO.has(t))) ?? maisFrequente(c.itens.map((i) => i.tamanho));
  if (!c.marca || !c.tamanho || !c.nome) continue;
  clientes.push(c);
}
// ordem: quem aceitou novidades, depois quem comprou, depois sacola
clientes.sort((a, b) => Number(b.opt) - Number(a.opt) || Number(b.comprou) - Number(a.comprou));

const configDestino = await supabase("config_privada?chave=eq.email_alertas&select=valor");
const responderPara = configDestino?.[0]?.valor;

async function enviar(para, assunto, html) {
  const corpo = { from: REMETENTE, to: [para], subject: assunto, html };
  if (responderPara) {
    corpo.reply_to = responderPara;
    corpo.headers = { "List-Unsubscribe": `<mailto:${responderPara}?subject=sair>` };
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  return r.ok;
}

if (MODO === "previa") {
  if (!responderPara) { console.log("Sem e-mail de alertas configurado."); process.exit(0); }
  const exemplos = [
    clientes.find((c) => c.comprou && c.marca === "Farm"),
    clientes.find((c) => c.comprou && c.marca !== "Farm"),
    clientes.find((c) => !c.comprou),
  ].filter(Boolean);
  let n = 0;
  for (const c of exemplos) {
    const e = c.comprou ? emailCompradora(c) : emailSacola(c);
    if (e && (await enviar(responderPara, `[PRÉVIA] ${e.assunto}`, e.html))) n++;
  }
  console.log(`Previa: ${n} de ${exemplos.length} exemplos enviados para o Brunno.`);
  process.exit(0);
}

const jaEnviados = new Set(((await supabase(`emails_campanha?campanha=eq.${CAMPANHA}&select=email`)) ?? []).map((x) => x.email));
let enviados = 0, pulados = 0, falhas = 0, noLote = 0;
for (const c of clientes) {
  if (jaEnviados.has(c.email)) { pulados++; continue; }
  const e = c.comprou ? emailCompradora(c) : emailSacola(c);
  if (!e) { pulados++; continue; }
  if (noLote >= LOTE) {
    console.log(`Lote concluido (${enviados} enviados ate' agora). Pausa de 10 min.`);
    await new Promise((r) => setTimeout(r, PAUSA_MS));
    noLote = 0;
  }
  if (await enviar(c.email, e.assunto, e.html)) {
    await supabase("emails_campanha", { method: "POST", body: JSON.stringify({ email: c.email, campanha: CAMPANHA, tipo: c.comprou ? "compradora" : "sacola" }), headers: { Prefer: "return=minimal" } });
    enviados++;
  } else falhas++;
  noLote++;
  await new Promise((r) => setTimeout(r, 1500));
}
console.log(`Envio: ${enviados} enviados, ${pulados} pulados, ${falhas} falhas.`);
