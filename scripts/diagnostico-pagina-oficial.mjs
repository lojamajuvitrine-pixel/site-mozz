// Diagnostico (19/12/2026): mostra COMO a pagina de produto do site oficial de uma marca chega
// para o robo de precos (scripts/precos-oficiais.ts) - onde estao o preco, o preco cheio e os
// tamanhos com estoque. Nao grava nada em lugar nenhum e nao mexe em preco: so' imprime no log.
// Uso: URLS="https://www.farmrio.com.br/.../p https://..." node scripts/diagnostico-pagina-oficial.mjs
const USER_AGENT = "MozzPrecos/1.0 (+https://www.lojamozz.com.br; comparacao de precos 1x ao dia)";
const HOSTS = new Set(["www.farmrio.com.br", "www.animale.com.br", "www.foxtonbrasil.com.br", "www.bynv.com.br"]);
const MARCADORES = [
  "application/ld+json",
  "__STATE__",
  "__RUNTIME__",
  "__NEXT_DATA__",
  "commertialOffer",
  "AvailableQuantity",
  "availableQuantity",
  "inventoryLevel",
  "\"ListPrice\"",
  "\"listPrice\"",
  "\"Price\"",
  "\"price\"",
  "\"spotPrice\"",
  "\"sellingPrice\"",
  "skuSpecifications",
  "\"nameComplete\"",
  "esgotado",
  "avise-me",
  "OutOfStock",
  "InStock"
];

const limpar = (t) => t.replace(/\s+/g, " ");

function contexto(texto, indice, antes = 120, depois = 380) {
  return limpar(texto.slice(Math.max(0, indice - antes), indice + depois));
}

function resolver(estado, valor, nivel = 0) {
  if (nivel > 6 || valor === null || typeof valor !== "object") return valor;
  if (Array.isArray(valor)) return valor.map((v) => resolver(estado, v, nivel + 1));
  const ref = valor.__ref ?? (valor.type === "id" ? valor.id : undefined);
  if (typeof ref === "string" && estado[ref]) return resolver(estado, estado[ref], nivel + 1);
  return valor;
}

async function diagnosticar(url) {
  console.log(`\n================ ${url}`);
  const resposta = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  const html = await resposta.text();
  console.log(`status ${resposta.status} | ${html.length} caracteres | content-type ${resposta.headers.get("content-type")}`);
  const texto = html.replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\\"/g, '"');
  const idProduto = url.match(/-(\d{5,7})-[0-9a-zA-Z]+\/p/)?.[1] ?? "";
  console.log(`id do produto na URL: ${idProduto} | <title>: ${limpar(html.match(/<title>([^<]*)/)?.[1] ?? "")}`);

  console.log("-- marcadores (quantas vezes aparecem)");
  console.log(MARCADORES.map((m) => `${m}=${texto.split(m).length - 1}`).join(" | "));

  const blocos = Array.from(html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g), (m) => m[1]);
  console.log(`-- JSON-LD: ${blocos.length} bloco(s)`);
  blocos.forEach((b, i) => console.log(`  [${i}] ${limpar(b).slice(0, 900)}`));

  const leituraAtual = texto.match(/"(?:price|sellingPrice|spotPrice)":\s*"?([\d.]+)/);
  if (leituraAtual) console.log(`-- o robo de hoje leria: ${leituraAtual[0]} | contexto: ${contexto(texto, leituraAtual.index ?? 0, 300, 200)}`);

  for (const marcador of ["AvailableQuantity", "availableQuantity", "inventoryLevel", "commertialOffer", "skuSpecifications", "esgotado", "avise-me"]) {
    const i = texto.indexOf(marcador);
    if (i >= 0) console.log(`-- 1a vez de ${marcador} (posicao ${i}): ${contexto(texto, i)}`);
  }
  if (idProduto) {
    let de = 0;
    for (let n = 0; n < 4; n++) {
      const i = texto.indexOf(idProduto, de);
      if (i < 0) break;
      console.log(`-- id ${idProduto}, ocorrencia ${n + 1} (posicao ${i}): ${contexto(texto, i, 160, 260)}`);
      de = i + idProduto.length + 2000;
    }
  }

  // tentativa: estado da loja (VTEX IO) embutido na pagina
  const bruto =
    html.match(/data-varname="__STATE__"[^>]*>\s*<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ??
    html.match(/__STATE__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/)?.[1];
  if (!bruto) {
    console.log("-- __STATE__ nao encontrado no formato esperado");
    return;
  }
  let estado;
  try {
    estado = JSON.parse(bruto);
  } catch (erro) {
    console.log(`-- __STATE__ achado (${bruto.length} caracteres) mas nao e' JSON: ${String(erro).slice(0, 120)} | inicio: ${limpar(bruto).slice(0, 300)}`);
    return;
  }
  const chaves = Object.keys(estado);
  console.log(`-- __STATE__ lido: ${chaves.length} chaves | primeiras: ${chaves.slice(0, 12).join(" ; ").slice(0, 900)}`);
  const doProduto = chaves.filter((k) => idProduto && k.includes(idProduto));
  console.log(`-- chaves com o id do produto: ${doProduto.length} | ${doProduto.slice(0, 14).join(" ; ").slice(0, 1400)}`);
  const produtos = chaves.filter((k) => estado[k] && typeof estado[k] === "object" && (String(estado[k].productId) === idProduto || (estado[k].linkText && url.includes(`/${estado[k].linkText}/p`))));
  console.log(`-- objetos de produto desta pagina: ${produtos.join(" ; ").slice(0, 600)}`);
  for (const chave of produtos.slice(0, 2)) {
    const p = estado[chave];
    console.log(`  campos de ${chave}: ${Object.keys(p).join(", ").slice(0, 700)}`);
    console.log(`  nome=${p.productName} | linkText=${p.linkText} | items bruto: ${limpar(JSON.stringify(p.items ?? null)).slice(0, 400)}`);
    const itens = resolver(estado, p.items ?? []);
    for (const item of (Array.isArray(itens) ? itens : []).slice(0, 12)) {
      const vendedores = Array.isArray(item?.sellers) ? item.sellers : [];
      const oferta = vendedores[0]?.commertialOffer ?? null;
      console.log(
        `    item nome=${item?.name} | completo=${item?.nameComplete} | Price=${oferta?.Price} ListPrice=${oferta?.ListPrice} spot=${oferta?.spotPrice} AvailableQuantity=${oferta?.AvailableQuantity} | campos da oferta: ${oferta ? Object.keys(oferta).join(",").slice(0, 300) : "sem oferta"}`
      );
    }
  }
}

const urls = (process.env.URLS ?? "").split(/\s+/).filter(Boolean);
for (const url of urls) {
  let host = "";
  try {
    host = new URL(url).host;
  } catch {
    // ignora
  }
  if (!HOSTS.has(host)) {
    console.log(`ignorada (site fora da lista): ${url.slice(0, 80)}`);
    continue;
  }
  try {
    await diagnosticar(url);
  } catch (erro) {
    console.log(`erro em ${url}: ${String(erro).slice(0, 200)}`);
  }
  await new Promise((r) => setTimeout(r, 1500));
}
