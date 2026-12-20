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

// Fotos oficiais da pagina (19/12/2026): evento view_item (Farm, site em Deco) ou JSON-LD.
function imagensDaPagina(html) {
  const urls = [];
  const juntar = (v) => {
    if (!v) return;
    if (typeof v === "string") urls.push(v);
    else if (Array.isArray(v)) v.forEach(juntar);
    else if (typeof v === "object") juntar(v.url ?? v.contentUrl);
  };
  const bruto = html.match(/data-dt-event="(%7B%22name%22%3A%22view_item%22[^"]*)"/)?.[1];
  if (bruto) {
    try {
      juntar(JSON.parse(decodeURIComponent(bruto))?.params?.products?.[0]?.image);
    } catch {
      // segue para o JSON-LD
    }
  }
  if (urls.length === 0) {
    for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
      try {
        const dados = JSON.parse(m[1]);
        for (const o of Array.isArray(dados) ? dados : [dados]) {
          if (o && (o["@type"] === "Product" || o["@type"] === "ProductGroup")) juntar(o.image);
        }
      } catch {
        // bloco que nao e' JSON
      }
    }
  }
  return [...new Set(urls)];
}

async function soImagens(url) {
  const resposta = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  const imagens = imagensDaPagina(await resposta.text());
  console.log(`IMAGENS ${url} => ${imagens.length}: ${imagens.join(" ")}`);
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

  // 2a rodada (19/12): o site da Farm e' Deco (schema.org embutido), nao VTEX IO.
  for (const marcador of ['"listPrice"', "hasVariant", "OutOfStock", "InStock", "data-qa-variant-option", "priceSpecification", "ProductDetailsPage"]) {
    let de = 0;
    for (let n = 0; n < 2; n++) {
      const i = texto.indexOf(marcador, de);
      if (i < 0) break;
      console.log(`-- ${marcador} #${n + 1} (posicao ${i}): ${contexto(texto, i, 260, 420)}`);
      de = i + 3000;
    }
  }
  let de = 0;
  for (let n = 0; n < 3; n++) {
    const i = texto.indexOf("inventoryLevel", de);
    if (i < 0) break;
    if (n > 0) console.log(`-- inventoryLevel #${n + 1} (posicao ${i}): ${contexto(texto, i, 420, 300)}`);
    de = i + 200;
  }

  // evento view_item (JSON codificado como URL num atributo)
  const eventos = Array.from(html.matchAll(/data-dt-event="(%7B%22name%22%3A%22view_item%22[^"]*)"/g), (m) => m[1]);
  console.log(`-- eventos view_item: ${eventos.length}`);
  if (eventos[0]) {
    try {
      const evento = JSON.parse(decodeURIComponent(eventos[0]));
      const produto = evento?.params?.products?.[0] ?? evento?.params?.items?.[0];
      console.log(`  campos do evento.params: ${Object.keys(evento?.params ?? {}).join(",")} | campos do produto: ${Object.keys(produto ?? {}).join(",")}`);
      console.log(`  produto (inicio): ${limpar(JSON.stringify(produto)).slice(0, 1800)}`);
      const variantes = produto?.isVariantOf?.hasVariant ?? [];
      console.log(`  variantes no evento: ${variantes.length}`);
      for (const v of variantes.slice(0, 10)) console.log(`    ${limpar(JSON.stringify(v)).slice(0, 700)}`);
    } catch (erro) {
      console.log(`  evento nao e' JSON: ${String(erro).slice(0, 120)}`);
    }
  }

  // objeto JSON completo a partir de uma posicao (casando chaves/colchetes, respeitando textos)
  const extrair = (origem, inicio) => {
    const abre = origem[inicio];
    const fecha = abre === "[" ? "]" : "}";
    let nivel = 0;
    let emTexto = false;
    for (let i = inicio; i < origem.length && i < inicio + 400000; i++) {
      const c = origem[i];
      if (emTexto) {
        if (c === "\\") i++;
        else if (c === '"') emTexto = false;
        continue;
      }
      if (c === '"') emTexto = true;
      else if (c === abre) nivel++;
      else if (c === fecha && --nivel === 0) return origem.slice(inicio, i + 1);
    }
    return null;
  };
  // tenta nas duas formas do texto: com &quot; trocado, e o HTML cru
  for (const [rotulo, origem] of [["sem &quot;", html.replace(/&quot;/g, '"').replace(/&amp;/g, "&")], ["cru", html]]) {
    const i = origem.indexOf('"hasVariant":[');
    if (i < 0) {
      console.log(`-- hasVariant (${rotulo}): nao ha'`);
      continue;
    }
    const bruto = extrair(origem, i + '"hasVariant":'.length);
    let lista = null;
    try {
      lista = bruto ? JSON.parse(bruto) : null;
    } catch (erro) {
      console.log(`-- hasVariant (${rotulo}): achado, ${bruto?.length} caracteres, nao e' JSON (${String(erro).slice(0, 80)}) | inicio: ${limpar(bruto ?? "").slice(0, 500)}`);
      continue;
    }
    console.log(`-- hasVariant (${rotulo}): ${lista?.length} variantes`);
    for (const v of (lista ?? []).slice(0, 10)) {
      const ofertas = v?.offers?.offers ?? [];
      console.log(
        `    nome=${v?.name} | sku=${v?.sku ?? v?.productID} | props=${(v?.additionalProperty ?? []).map((a) => `${a.name}:${a.value}`).join(";").slice(0, 160)} | low=${v?.offers?.lowPrice} high=${v?.offers?.highPrice} | ofertas=${limpar(JSON.stringify(ofertas)).slice(0, 700)}`
      );
    }
    break;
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
    if (process.env.SO_IMAGENS === "sim") await soImagens(url);
    else await diagnosticar(url);
  } catch (erro) {
    console.log(`erro em ${url}: ${String(erro).slice(0, 200)}`);
  }
  await new Promise((r) => setTimeout(r, 1500));
}
