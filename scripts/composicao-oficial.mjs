// Le a COMPOSICAO verdadeira de cada peca na pagina oficial da marca (pedido do Brunno em
// 16/12/2026: "busque todas as pecas e coloque a composicao correta"). Usa o endereco da mesma
// peca que o robo de precos ja' achou (tabela precos_oficiais) - uma consulta por peca, com
// pausa, identificando o robo. So' aceita composicao com porcentagens que fecham 100%.
//
// MODO=conferir: nao grava nada, so' mostra quantas pecas tem composicao na pagina oficial.
// MODO=gravar: guarda em composicao_oficial (historico, da' para desfazer) e preenche
// produtos_site.composicao_customizada SO' onde ela esta' vazia (nunca troca o que a loja
// ja' digitou no painel).
// Repositorio publico: o log so' tem contagem e dado de produto, nunca dado de cliente.
import { readFileSync } from "node:fs";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const CHAVE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const MODO = process.env.MODO === "gravar" ? "gravar" : "conferir";
const LIMITE = Number(process.env.LIMITE || 0); // por marca; 0 = todas
const MARCAS = (process.env.MARCAS || "").split(/\s+/).filter(Boolean);
const USER_AGENT = "MozzPrecos/1.0 (+https://www.lojamozz.com.br; composicao das pecas)";
const PAUSA_MS = 1500;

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
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const FIBRAS =
  "algod[aã]o(?: pima| peruano| org[aâ]nico| eg[ií]pcio)?|poli[eé]ster|viscose|elastano|linho|poliamida|l[aã]|seda|acetato|acr[ií]lico|liocel|lyocell|modal|couro|poliuretano|cupro|nylon|n[aá]ilon|rayon|tencel|cashmere|caxemira|alpaca|mohair|elastodieno|elastomultiester|fibra met[aá]lica|polipropileno|triacetato|ramie|juta|r[aá]fia|lurex|pele|pvc";
const RE_PARTE = new RegExp(`(\\d{1,3}(?:[.,]\\d)?)\\s?%\\s*(?:de\\s+|em\\s+)?(${FIBRAS})(?![a-zà-ú])`, "gi");
const ACENTOS = { algodao: "algodão", poliester: "poliéster", la: "lã", acrilico: "acrílico", nailon: "náilon", rafia: "ráfia", organico: "orgânico", egipcio: "egípcio", metalica: "metálica" };
const maiuscula = (t) => {
  const p = ACENTOS[t.toLowerCase()] ?? t.toLowerCase();
  return p.charAt(0).toUpperCase() + p.slice(1);
};
const ENTIDADES = { atilde: "ã", ccedil: "ç", eacute: "é", aacute: "á", oacute: "ó", ecirc: "ê", acirc: "â", iacute: "í", otilde: "õ", uacute: "ú", amp: "&", nbsp: " ", quot: '"', lt: "<", gt: ">" };

function decodificar(html) {
  return html
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? m);
}

// Procura "Composição" na pagina e le as porcentagens logo depois. Devolve
// { composicao } ou { motivo } (sem_palavra | sem_percentual | nao_fecha_100).
function lerComposicao(htmlBruto) {
  const html = decodificar(htmlBruto);
  const re = /composi[cç][aã]o/gi;
  let achouPalavra = false;
  let achouPercentual = false;
  let m;
  while ((m = re.exec(html))) {
    achouPalavra = true;
    const janela = html.slice(m.index, m.index + 600).replace(/<[^>]*>/g, " ").replace(/\\[nrt"]/g, " ");
    const partes = [];
    let soma = 0;
    for (const p of janela.matchAll(RE_PARTE)) {
      achouPercentual = true;
      soma += Number(p[1].replace(",", "."));
      partes.push(`${p[1]}% ${p[2].split(" ").map(maiuscula).join(" ")}`);
      if (soma >= 99.5) break;
    }
    if (partes.length > 0 && Math.abs(soma - 100) <= 0.5) return { composicao: partes.join(", ") };
  }
  return { motivo: !achouPalavra ? "sem_palavra" : achouPercentual ? "nao_fecha_100" : "sem_percentual" };
}

const catalogo = JSON.parse(readFileSync(new URL("../data/produtos.json", import.meta.url), "utf8"));
const porId = new Map(catalogo.map((p) => [String(p.id), p]));
const oficiais = (await supabase("precos_oficiais?encontrado=is.true&url=not.is.null&select=produto_id,marca,url")) ?? [];
const site = (await supabase("produtos_site?select=produto_id,composicao_customizada")) ?? [];
const comComposicao = new Set(site.filter((s) => (s.composicao_customizada ?? "").trim()).map((s) => String(s.produto_id)));
const temLinhaNoSite = new Set(site.map((s) => String(s.produto_id)));

const fila = oficiais.filter((o) => {
  const p = porId.get(String(o.produto_id));
  if (!p || !p.temEstoque) return false;
  if (comComposicao.has(String(o.produto_id)) || (p.composicao ?? "").trim()) return false;
  return MARCAS.length === 0 || MARCAS.includes(o.marca);
});

const resumo = {};
const feitasPorMarca = {};
for (const o of fila) {
  const marca = o.marca;
  feitasPorMarca[marca] = (feitasPorMarca[marca] ?? 0) + 1;
  if (LIMITE && feitasPorMarca[marca] > LIMITE) continue;
  const r = (resumo[marca] ??= { tentadas: 0, achadas: 0, sem_palavra: 0, sem_percentual: 0, nao_fecha_100: 0, erro_pagina: 0, gravadas: 0, exemplos: [] });
  r.tentadas++;
  let resultado;
  try {
    const resposta = await fetch(o.url, { headers: { "User-Agent": USER_AGENT } });
    if (!resposta.ok) throw new Error(String(resposta.status));
    resultado = lerComposicao(await resposta.text());
  } catch {
    r.erro_pagina++;
    await dormir(PAUSA_MS);
    continue;
  }
  if (!resultado.composicao) {
    r[resultado.motivo]++;
    await dormir(PAUSA_MS);
    continue;
  }
  r.achadas++;
  const nome = porId.get(String(o.produto_id))?.nome ?? "";
  if (r.exemplos.length < 6) r.exemplos.push(`${nome} => ${resultado.composicao}`);
  if (MODO === "gravar") {
    const id = String(o.produto_id);
    await supabase("composicao_oficial?on_conflict=produto_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ produto_id: id, marca, composicao: resultado.composicao, url: o.url, gravada_no_site: true, lida_em: new Date().toISOString() })
    });
    if (temLinhaNoSite.has(id)) {
      await supabase(`produtos_site?produto_id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ composicao_customizada: resultado.composicao }) });
    } else {
      await supabase("produtos_site", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ produto_id: id, composicao_customizada: resultado.composicao }) });
    }
    r.gravadas++;
  }
  await dormir(PAUSA_MS);
}

console.log(`Modo: ${MODO}. Pecas na fila (com estoque, sem composicao e com pagina oficial): ${fila.length}`);
for (const [marca, r] of Object.entries(resumo)) {
  const { exemplos, ...numeros } = r;
  console.log(`${marca}: ${JSON.stringify(numeros)}`);
  for (const e of exemplos) console.log(`   ${e}`);
}
