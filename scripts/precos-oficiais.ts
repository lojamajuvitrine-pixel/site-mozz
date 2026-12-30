// Le o preco da mesma peca no site oficial da marca e grava em precos_oficiais (02/12/2026, pedido
// do Brunno - ele decide o outlet peca por peca no /admin/produtos vendo o preco da marca).
//
// NV (bynv.com.br) e Reserva (usereserva.com): pela busca de produtos, que o robots.txt deles
// permite. Farm, Animale e Foxton proibem a busca/API no robots.txt, mas liberam o mapa do site e
// as paginas de produto: pra essas o robo acha a peca pelo endereco no mapa do site (as palavras
// do nome e, na Farm, o codigo da cor estao na URL) e le o preco na pagina do produto.
//
// Uma consulta por peca (duas quando a primeira nao acha), com pausa entre elas, e identificando
// o robo no User-Agent. Grava o menor preco da peca e, quando da' pra casar, o preco por cor.
// Uso: tsx scripts/precos-oficiais.ts
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { chavesDeCor, lerEndereco, paginasDaCor } from "../lib/animaleEndereco";

const USER_AGENT = "MozzPrecos/1.0 (+https://www.lojamozz.com.br; comparacao de precos 1x ao dia)";
const PAUSA_MS = 1500;

type ProdutoCatalogo = { id: string; nome: string; marca: string; temEstoque?: boolean; cores?: { cor: string }[] };
type Oferta = { Price: number; ListPrice: number; AvailableQuantity: number };
type ProdutoVtex = {
  productName: string;
  link?: string;
  linkText?: string;
  items?: { name?: string; nameComplete?: string; sellers?: { commertialOffer?: Oferta }[] }[];
};

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

// Palavras que atrapalham a busca: marca, ano, codigos e abreviacoes do cadastro do Bling
const IGNORAR = new Set(["nv", "26", "new", "de", "da", "do", "dos", "das", "e", "m", "reserva", "rsv", "est", "ass", "mc", "ml", "unico"]);
// Mesmo tipo de peca escrito de jeitos diferentes
const SINONIMOS: Record<string, string> = { camiseta: "tshirt", tee: "tshirt", bermuda: "short" };

function limparNome(nome: string): string {
  return nome
    .replace(/\s*-\s*NV\d+\s*$/i, "") // "Blusa Laysa - NV1305"
    .replace(/\s*-\s*\d{3,}\s*$/, "") // "CALCA MARGOT -2327"
    .replace(/:[A-Z]+$/i, "") // ":GGG"
    .replace(/\bt[\s-]?shirt\b/gi, "tshirt");
}

function tokens(texto: string): string[] {
  return semAcento(limparNome(texto))
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((t) => t && !IGNORAR.has(t))
    .map((t) => SINONIMOS[t] ?? t);
}

// Quantos tokens do nosso nome aparecem no nome da peca da marca (sem a cor depois do " - ").
// Exige que a primeira palavra (o tipo: blazer, calca, camiseta...) seja igual.
function pontuacao(nosso: string, deles: string): number {
  const a = tokens(nosso);
  const b = new Set(tokens(deles.split(" - ")[0]));
  if (a.length === 0 || !b.has(a[0])) return 0;
  return a.filter((t) => b.has(t)).length / a.length;
}

// Cor da peca no site deles: NV poe no nome do produto ("Blazer Paola - Bege Sugar"); Reserva
// poe no nome de cada variacao. Compara pelas palavras da cor (Branco tambem casa com Off White).
function corBate(nossaCor: string, textoDeles: string): boolean {
  const deles = semAcento(textoDeles);
  const nossa = semAcento(nossaCor).split(/[\s/]+/).filter((t) => t.length > 2);
  if (nossa.length === 0) return false;
  if (nossa.every((t) => deles.includes(t))) return true;
  return semAcento(nossaCor) === "branco" && deles.includes("off white");
}

async function buscar(marca: string, termo: string): Promise<ProdutoVtex[]> {
  const q = encodeURIComponent(termo);
  const url =
    marca === "NV"
      ? `https://www.bynv.com.br/api/catalog_system/pub/products/search?ft=${q}&_from=0&_to=14`
      : `https://www.usereserva.com/api/io/_v/api/intelligent-search/product_search/?query=${q}&count=15`;
  const resposta = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (!resposta.ok && resposta.status !== 206) throw new Error(`HTTP ${resposta.status}`);
  const dados = await resposta.json();
  return (Array.isArray(dados) ? dados : dados?.products ?? []) as ProdutoVtex[];
}

function urlDoProduto(marca: string, p: ProdutoVtex): string | null {
  const host = marca === "NV" ? "www.bynv.com.br" : "www.usereserva.com";
  if (p.link) return p.link.startsWith("http") ? p.link : `https://${host}${p.link}`;
  if (p.linkText) return `https://${host}/${p.linkText}/p`;
  return null;
}

// ---------- Farm, Animale e Foxton: mapa do site + pagina de produto ----------
const HOSTS_MAPA: Record<string, string> = {
  Farm: "www.farmrio.com.br",
  Animale: "www.animale.com.br",
  Foxton: "www.foxtonbrasil.com.br"
};

async function baixarTexto(url: string): Promise<string> {
  const resposta = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
  return resposta.text();
}

async function urlsDoMapa(host: string): Promise<string[]> {
  const indice = await baixarTexto(`https://${host}/sitemap.xml`);
  const mapas = Array.from(indice.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]).filter((u) => /product/i.test(u));
  const urls: string[] = [];
  for (const mapa of mapas) {
    await dormir(800);
    const xml = await baixarTexto(mapa);
    urls.push(...Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]).filter((u) => /\/p(\?|$)/.test(u)));
  }
  return urls;
}

function tokensDaUrl(url: string): Set<string> {
  const caminho = url.replace(/^https?:\/\/[^/]+\//, "").replace(/\/p.*$/, "");
  return new Set(tokens(caminho.replace(/[-_]+/g, " ")));
}

type PrecoPagina = { nome: string; por: number; de: number; disponivel: boolean; tamanhos?: string[] };

type OfertaSchema = { price?: number; availability?: string; inventoryLevel?: { value?: number }; priceSpecification?: { priceType?: string; price?: number }[] };
type ProdutoSchema = {
  name?: string;
  alternateName?: string;
  additionalProperty?: { name?: string; value?: string }[];
  offers?: { offers?: OfertaSchema[] };
  isVariantOf?: { name?: string; hasVariant?: ProdutoSchema[] };
};

// Farm (19/12/2026): o site e' feito em Deco e nao traz JSON-LD. O produto vem inteiro - cada
// tamanho com o preco e o estoque dele - no evento "view_item", guardado num atributo da pagina
// como JSON codificado em URL. Devolve o menor preco entre os tamanhos COM estoque, o preco cheio
// e a lista desses tamanhos; pagina sem nenhum tamanho em estoque volta com disponivel = false.
function lerPaginaDeco(html: string): PrecoPagina | null {
  const bruto = html.match(/data-dt-event="(%7B%22name%22%3A%22view_item%22[^"]*)"/)?.[1];
  if (!bruto) return null;
  let produto: ProdutoSchema | undefined;
  try {
    produto = (JSON.parse(decodeURIComponent(bruto)) as { params?: { products?: ProdutoSchema[] } })?.params?.products?.[0];
  } catch {
    return null;
  }
  if (!produto) return null;
  const variantes = produto.isVariantOf?.hasVariant?.length ? produto.isVariantOf.hasVariant : [produto];
  let por = Infinity;
  let de = 0;
  const tamanhos = new Set<string>();
  const cheioDaOferta = (o: OfertaSchema) => {
    for (const e of o.priceSpecification ?? []) {
      if (/ListPrice/.test(String(e.priceType ?? "")) && Number(e.price) > de) de = Number(e.price);
    }
  };
  for (const v of variantes) {
    const tamanho = String(v.additionalProperty?.find((a) => a.name === "Tamanho")?.value ?? String(v.name ?? "").split(" - ").pop() ?? "")
      .trim()
      .toUpperCase();
    let menor = Infinity;
    for (const o of v.offers?.offers ?? []) {
      const preco = Number(o.price);
      cheioDaOferta(o);
      if (preco > de) de = preco; // o tamanho esgotado aparece com o preco cheio
      const temEstoque = String(o.availability ?? "").includes("InStock") && Number(o.inventoryLevel?.value ?? 1) > 0;
      if (temEstoque && preco > 0 && preco < menor) menor = preco;
    }
    if (!Number.isFinite(menor)) continue;
    if (tamanho) tamanhos.add(tamanho);
    if (menor < por) por = menor;
  }
  for (const o of produto.offers?.offers ?? []) cheioDaOferta(o);
  const nome = String(produto.alternateName ?? produto.isVariantOf?.name ?? "").trim();
  if (!Number.isFinite(por)) return { nome, por: 0, de, disponivel: false, tamanhos: [] };
  return { nome, por, de: Math.max(de, por), disponivel: true, tamanhos: [...tamanhos] };
}

// Animale (29/12/2026): o site e' VTEX FastStore (Next.js) e o JSON-LD so' traz o preco de um
// tamanho. O produto inteiro vem em __NEXT_DATA__: cada tamanho da cor e' uma variante
// (isVariantOf.hasVariant), com "Tamanho", preco, preco cheio e estoque (availability/quantity).
// Devolve o menor preco entre os tamanhos COM estoque, o preco cheio e a lista desses tamanhos;
// pagina sem nenhum tamanho em estoque volta com disponivel = false.
type VarianteFast = {
  additionalProperty?: { name?: string; value?: string }[];
  name?: string;
  offers?: { offers?: { availability?: string; price?: number; listPrice?: number; quantity?: number }[] };
};
type ProdutoFast = { name?: string; isVariantOf?: { name?: string; hasVariant?: VarianteFast[] } };

function lerPaginaFastStore(html: string): PrecoPagina | null {
  const bruto = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!bruto) return null;
  let dados: unknown;
  try {
    dados = JSON.parse(bruto);
  } catch {
    return null;
  }
  const temVariantes = (x: unknown): x is ProdutoFast =>
    !!x && typeof x === "object" && Array.isArray((x as ProdutoFast).isVariantOf?.hasVariant) && (x as ProdutoFast).isVariantOf!.hasVariant!.length > 0;
  let produto: ProdutoFast | undefined;
  const direto = (dados as { props?: { pageProps?: { data?: { product?: unknown } } } })?.props?.pageProps?.data?.product;
  if (temVariantes(direto)) produto = direto;
  // caminho diferente do esperado: procura o primeiro objeto com a lista de variantes
  const fila: unknown[] = produto ? [] : [dados];
  for (let i = 0; i < fila.length && i < 20000 && !produto; i++) {
    const x = fila[i];
    if (!x || typeof x !== "object") continue;
    if (temVariantes(x)) produto = x;
    else fila.push(...(Array.isArray(x) ? x : Object.values(x as Record<string, unknown>)).filter((v) => v && typeof v === "object"));
  }
  if (!produto) return null;
  let por = Infinity;
  let de = 0;
  const tamanhos = new Set<string>();
  for (const v of produto.isVariantOf!.hasVariant!) {
    const tamanho = String(v.additionalProperty?.find((a) => a.name === "Tamanho")?.value ?? String(v.name ?? "").split(" - ").pop() ?? "")
      .trim()
      .toUpperCase();
    let menor = Infinity;
    for (const o of v.offers?.offers ?? []) {
      const preco = Number(o.price);
      const cheio = Number(o.listPrice ?? o.price);
      if (cheio > de) de = cheio;
      const temEstoque = String(o.availability ?? "").includes("InStock") && (o.quantity === undefined || Number(o.quantity) > 0);
      if (temEstoque && preco > 0 && preco < menor) menor = preco;
    }
    if (!Number.isFinite(menor)) continue;
    if (tamanho) tamanhos.add(tamanho);
    if (menor < por) por = menor;
  }
  const nome = String(produto.isVariantOf?.name ?? produto.name ?? "").trim();
  if (!(de > 0) && !Number.isFinite(por)) return null;
  if (!Number.isFinite(por)) return { nome, por: 0, de, disponivel: false, tamanhos: [] };
  return { nome, por, de: Math.max(de, por), disponivel: true, tamanhos: [...tamanhos] };
}

// Preco da pagina do produto: JSON-LD (Animale, Foxton) ou, sem ele, os primeiros "price"/"listPrice"
// do HTML (Farm). comTamanhos (Animale): tenta primeiro a leitura do FastStore, que traz o
// estoque de cada tamanho; sem ela segue pelo JSON-LD, como antes.
function lerPrecoDaPagina(html: string, comTamanhos = false): PrecoPagina | null {
  if (comTamanhos) {
    const fast = lerPaginaFastStore(html);
    if (fast) return fast;
  }
  const blocos = Array.from(html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g), (m) => m[1]);
  for (const bloco of blocos) {
    let dados: unknown;
    try {
      dados = JSON.parse(bloco);
    } catch {
      continue;
    }
    for (const o of (Array.isArray(dados) ? dados : [dados]) as Record<string, unknown>[]) {
      if (!o || (o["@type"] !== "Product" && o["@type"] !== "ProductGroup")) continue;
      const ofertasBrutas = o.offers as Record<string, unknown> | Record<string, unknown>[] | undefined;
      const lista: Record<string, unknown>[] = [];
      for (const x of Array.isArray(ofertasBrutas) ? ofertasBrutas : ofertasBrutas ? [ofertasBrutas] : []) {
        lista.push(x);
        if (Array.isArray(x.offers)) lista.push(...(x.offers as Record<string, unknown>[]));
      }
      let por = Infinity;
      let de = 0;
      let disponivel = false;
      for (const oferta of lista) {
        const preco = Number(oferta.price ?? oferta.priceWithTaxes ?? oferta.lowPrice);
        const cheio = Number(oferta.listPrice ?? oferta.listPriceWithTaxes ?? oferta.highPrice ?? preco);
        if (preco > 0 && preco < por) por = preco;
        if (cheio > de) de = cheio;
        if (String(oferta.availability ?? "").includes("InStock")) disponivel = true;
      }
      if (Number.isFinite(por)) return { nome: String(o.name ?? ""), por, de: Math.max(de, por), disponivel };
    }
  }
  const deco = lerPaginaDeco(html);
  if (deco) return deco;
  const texto = html.replace(/\\"/g, '"');
  const por = Number(texto.match(/"(?:price|sellingPrice|spotPrice)":\s*"?([\d.]+)/)?.[1]);
  const de = Number(texto.match(/"listPrice":\s*"?([\d.]+)/)?.[1]);
  const nome = texto.match(/<title>([^<|]+)/)?.[1]?.trim() ?? "";
  // sem JSON-LD nao da' pra saber a disponibilidade com seguranca (a pagina lista outras pecas)
  if (por > 0) return { nome, por, de: Math.max(de || por, por), disponivel: true };
  return null;
}

function corBateUrl(cor: string, url: string): boolean {
  if (/^\d{4,6}$/.test(cor.trim())) {
    // Farm: o codigo da cor FECHA o endereco (".../vestido-...-366459-57837/p"). Compara sem os
    // zeros da frente ("7806" = "07806") e aceita o cadastro com o ultimo digito cortado
    // ("5784" = "57842"). Antes bastava o codigo aparecer em qualquer lugar do endereco.
    const deles = (url.match(/-([0-9a-zA-Z]+)\/p(\?|$)/)?.[1] ?? "").replace(/^0+/, "");
    const nosso = cor.trim().replace(/^0+/, "");
    if (!deles || !nosso) return false;
    return deles === nosso || (nosso.length >= 4 && deles.length === nosso.length + 1 && deles.startsWith(nosso));
  }
  return corBate(cor, url.replace(/[-_/]+/g, " "));
}

// Cores da peca para casar com o endereco. Na Farm, o cadastro sem cor ("Unico") traz a cor no
// fim do nome ("Vestido Longo Lenco Paraty - 57813", "Calca Pregas - Caramelo Salgado"): usa isso
// para casar, mas devolve a cor com o nome do NOSSO cadastro, que e' a chave do preco por cor.
function coresParaCasar(peca: ProdutoCatalogo): { cor: string; chave: string }[] {
  const saida: { cor: string; chave: string }[] = [];
  for (const { cor } of peca.cores ?? []) {
    if (!cor) continue;
    if (semAcento(cor) !== "unico") {
      saida.push({ cor, chave: cor });
      continue;
    }
    const sufixo = peca.marca === "Farm" ? peca.nome.match(/\s-\s*([^-]+)$/)?.[1]?.trim() : undefined;
    if (sufixo) saida.push({ cor, chave: sufixo });
  }
  return saida;
}

async function precoPeloMapa(peca: ProdutoCatalogo, urls: string[]): Promise<Record<string, unknown> | null> {
  const nossos = tokens(peca.nome).filter((t) => !/^\d+$/.test(t));
  if (nossos.length === 0) return null;
  // "ML"/"manga longa" nao pode casar com pagina de manga curta (e vice-versa)
  const mangaLonga = /(^|\s)ml(\s|$)|manga longa/i.test(peca.nome);
  const mangaCurta = /(^|\s)mc(\s|$)|manga curta/i.test(peca.nome);
  const candidatos = urls
    .filter((url) => !(mangaLonga && url.includes("manga-curta")) && !(mangaCurta && url.includes("manga-longa")))
    .map((url) => {
      const deles = tokensDaUrl(url);
      if (!deles.has(nossos[0])) return { url, nota: 0 };
      return { url, nota: nossos.filter((t) => deles.has(t)).length / nossos.length };
    })
    .filter((c) => c.nota >= 0.75)
    .sort((a, b) => b.nota - a.nota);
  if (process.env.DEBUG_PRECOS) console.log(`  [${peca.nome}] tokens=${nossos.join(",")} candidatos=${candidatos.length} ${candidatos.slice(0, 2).map((c) => c.url).join(" ")}`);
  if (candidatos.length === 0) return null;
  const melhorNota = candidatos[0].nota;
  const melhores = candidatos.filter((c) => c.nota === melhorNota).map((c) => c.url);
  const cores = coresParaCasar(peca);
  let paginas: string[];
  if (peca.marca === "Farm") {
    // Farm: cada cor e' uma pagina propria e o codigo da cor fecha o endereco. Le a pagina de cada
    // cor NOSSA (a de melhor nota entre as que passaram no nome); so' quando nenhuma cor nossa tem
    // pagina le ate' 2 de outra cor, como referencia. Menos visitas ao site deles do que antes.
    const dasNossas: string[] = [];
    for (const cor of cores) {
      const daCor = candidatos.filter((c) => corBateUrl(cor.chave, c.url));
      if (daCor.length > 0) dasNossas.push(...daCor.filter((c) => c.nota === daCor[0].nota).slice(0, 2).map((c) => c.url));
    }
    paginas = Array.from(new Set(dasNossas.length > 0 ? dasNossas : melhores.slice(0, 2))).slice(0, 6);
  } else {
    // ate' 6 paginas: primeiro as das nossas cores, depois as outras
    const daCor = melhores.filter((u) => cores.some((c) => corBateUrl(c.chave, u)));
    paginas = Array.from(new Set([...daCor, ...melhores])).slice(0, 6);
  }

  let melhor: (PrecoPagina & { url: string }) | null = null; // menor preco entre as paginas lidas
  let melhorDaCor: (PrecoPagina & { url: string }) | null = null; // idem, so' paginas de cor nossa
  let esgotadaEm: string | null = null; // pagina achada, mas sem estoque no site oficial
  // 19/12/2026: por cor guarda tambem os TAMANHOS que o site deles tem em estoque e, quando a
  // pagina da cor existe mas esta' toda esgotada, "esgotado: true" (preco 0, tamanhos vazios).
  const porCor: { cor: string; por: number; de: number; url: string | null; tamanhos?: string[]; esgotado?: boolean }[] = [];
  for (const url of paginas) {
    await dormir(PAUSA_MS);
    let preco: PrecoPagina | null = null;
    try {
      const html = await baixarTexto(url);
      preco = lerPrecoDaPagina(html, peca.marca === "Animale");
      if (!preco && /avise-me|indispon[ií]vel|OutOfStock/i.test(html)) esgotadaEm ??= url;
    } catch (erro) {
      if (process.env.DEBUG_PRECOS) console.log(`    ${url} -> erro ${erro instanceof Error ? erro.message : erro}`);
      continue;
    }
    if (process.env.DEBUG_PRECOS) console.log(`    ${url} -> ${preco ? `${preco.por} de ${preco.de} disp=${preco.disponivel} tam=${(preco.tamanhos ?? []).join("/")}` : "sem preco"}`);
    if (!preco) continue;
    const coresDaPagina = cores.filter((c) => corBateUrl(c.chave, url));
    if (!preco.disponivel) {
      esgotadaEm ??= url;
      for (const { cor } of coresDaPagina) {
        if (!porCor.some((c) => c.cor === cor)) porCor.push({ cor, por: 0, de: preco.de, url, tamanhos: [], esgotado: true });
      }
      continue;
    }
    if (!melhor || preco.por < melhor.por) melhor = { ...preco, url };
    if (coresDaPagina.length > 0 && (!melhorDaCor || preco.por < melhorDaCor.por)) melhorDaCor = { ...preco, url };
    for (const { cor } of coresDaPagina) {
      const entrada = { cor, por: preco.por, de: preco.de, url, ...(preco.tamanhos ? { tamanhos: preco.tamanhos } : {}) };
      const atual = porCor.find((c) => c.cor === cor);
      if (!atual) porCor.push(entrada);
      else if (atual.esgotado || preco.por < atual.por) Object.assign(atual, { esgotado: undefined, ...entrada });
    }
  }
  // Farm: o preco da linha e' o da NOSSA cor quando ela tem pagina com estoque (cada cor tem preco
  // proprio la'); nas outras marcas segue o menor preco entre as paginas lidas, como sempre foi.
  if (peca.marca === "Farm" && melhorDaCor) melhor = melhorDaCor;
  if (!melhor && esgotadaEm) {
    return {
      encontrado: true,
      esgotado: true,
      nome_encontrado: esgotadaEm.replace(/^https?:\/\/[^/]+\//, "").slice(0, 200),
      url: esgotadaEm,
      por_cor: porCor.length > 0 ? porCor : null
    };
  }
  if (!melhor) return null;
  return {
    encontrado: true,
    esgotado: false,
    preco_por: melhor.por,
    preco_de: melhor.de,
    nome_encontrado: (melhor.nome || melhor.url.replace(/^https?:\/\/[^/]+\//, "")).slice(0, 200),
    url: melhor.url,
    por_cor: porCor.length > 0 ? porCor : null
  };
}

// Marcas pedidas na linha de comando (ex.: tsx scripts/precos-oficiais.ts Farm); sem nada = todas
const MARCAS_PEDIDAS = process.argv.slice(2);
const rodarMarca = (marca: string) => MARCAS_PEDIDAS.length === 0 || MARCAS_PEDIDAS.includes(marca);

// 29/12/2026 (Brunno: "coloca o robo para ir trabalhando e encontrar"): pecas da Animale sem foto
// cujo nome do cadastro nao bate com o nome comercial do site. Procura no mapa do site por paginas
// do mesmo TIPO de peca com pelo menos uma outra palavra em comum, le o preco de ate' 10 por peca
// e guarda so' as de preco cheio IGUAL ao nosso (ate' 1% de diferenca). NAO grava foto nem preco:
// so' preenche fotos_candidatas.candidatos, pra uma pessoa conferir antes.
// Uso: tsx scripts/precos-oficiais.ts Animale-achar
async function acharCandidatasAnimale() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const { data: pecas, error } = await supabase
    .from("fotos_candidatas")
    .select("produto_id, nome, preco")
    .eq("marca", "Animale")
    .is("lido_em", null);
  if (error) throw new Error(error.message);
  console.log(`${pecas?.length ?? 0} pecas da Animale para procurar`);
  if (!pecas || pecas.length === 0) return;
  const urls = await urlsDoMapa(HOSTS_MAPA.Animale);
  console.log(`${urls.length} paginas no mapa do site da Animale`);
  const indice = urls.map((url) => ({ url, palavras: tokensDaUrl(url) }));
  let comCandidata = 0;
  for (const peca of pecas) {
    const nossos = tokens(String(peca.nome)).filter((t) => !/^\d+$/.test(t) && t.length > 2);
    const tipo = nossos[0];
    const outros = nossos.slice(1);
    const nossoPreco = Number(peca.preco ?? 0);
    const possiveis = indice
      .filter((i) => tipo && i.palavras.has(tipo))
      .map((i) => ({ url: i.url, comuns: outros.filter((t) => i.palavras.has(t)).length }))
      .filter((c) => c.comuns >= 1 || outros.length === 0)
      .sort((x, y) => y.comuns - x.comuns)
      .slice(0, 10);
    const candidatos: { url: string; nome: string; de: number; por: number; palavras: number; precoIgual: boolean }[] = [];
    for (const c of possiveis) {
      await dormir(PAUSA_MS);
      try {
        const lido = lerPrecoDaPagina(await baixarTexto(c.url));
        if (!lido) continue;
        const precoIgual = nossoPreco > 0 && Math.abs(lido.de - nossoPreco) / nossoPreco <= 0.01;
        candidatos.push({ url: c.url, nome: lido.nome, de: lido.de, por: lido.por, palavras: c.comuns, precoIgual });
      } catch {
        // pagina fora do ar: segue pra proxima
      }
    }
    const iguais = candidatos.filter((c) => c.precoIgual);
    const guardar = (iguais.length > 0 ? iguais : candidatos).slice(0, 4);
    if (iguais.length > 0) comCandidata += 1;
    await supabase
      .from("fotos_candidatas")
      .update({ candidatos: guardar, lido_em: new Date().toISOString() })
      .eq("produto_id", peca.produto_id);
    console.log(`  ${String(peca.nome).slice(0, 40)}: ${possiveis.length} paginas lidas, ${iguais.length} com preco igual`);
  }
  console.log(`${comCandidata} de ${pecas.length} pecas com pelo menos uma pagina de preco igual`);
}

// 29/12/2026 (dica do Brunno: "todo link da Animale contem a cor"): para cada peca da Animale com
// estoque e sem foto, procura no mapa do site as paginas que terminam no MESMO codigo de cor (ou
// trazem o mesmo nome de cor) e sao do mesmo tipo de peca, le o preco de ate' 8 por cor e guarda
// as candidatas em fotos_candidatas, as de preco cheio igual ao nosso primeiro. NAO grava foto nem
// preco: uma pessoa confere antes. Ver lib/animaleEndereco.ts.
// Uso: tsx scripts/precos-oficiais.ts Animale-cor
type CandidataAnimale = {
  url: string;
  nome: string;
  de: number;
  por: number;
  palavras: number;
  precoIgual: boolean;
  precoProximo?: boolean;
  mesmoTipo?: boolean;
  chave?: string;
  cor?: string;
  aprovada?: boolean;
};
type ProdutoComFoto = { id: string; nome: string; marca: string; preco?: number; temEstoque?: boolean; imagem?: string | null; cores?: { cor: string; imagens?: string[] }[] };

async function acharAnimalePelaCor() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const catalogo = JSON.parse(readFileSync("data/produtos.json", "utf8")) as ProdutoComFoto[];
  const semFoto = catalogo.filter(
    (p) => p.marca === "Animale" && p.temEstoque && !p.imagem && (p.cores ?? []).every((c) => !(c.imagens ?? []).length)
  );
  console.log(`${semFoto.length} pecas da Animale com estoque e sem foto`);
  if (semFoto.length === 0) return;
  const urls = await urlsDoMapa(HOSTS_MAPA.Animale);
  console.log(`${urls.length} paginas no mapa do site da Animale`);
  const indice = urls.map(lerEndereco);
  const { data: anteriores } = await supabase.from("fotos_candidatas").select("produto_id, candidatos").eq("marca", "Animale");
  const antigas = new Map((anteriores ?? []).map((l) => [String(l.produto_id), (l.candidatos ?? []) as CandidataAnimale[]]));

  let semChave = 0;
  let comIgual = 0;
  let certas = 0;
  for (const peca of semFoto) {
    const chaves = chavesDeCor(peca.nome, (peca.cores ?? []).map((c) => c.cor));
    if (chaves.length === 0) {
      semChave += 1;
      console.log(`  ${peca.nome.slice(0, 44)}: sem codigo nem nome de cor no cadastro`);
      continue;
    }
    const nossoPreco = Number(peca.preco ?? 0);
    const achadas: CandidataAnimale[] = [];
    const resumo: string[] = [];
    for (const chave of chaves) {
      const { total, paginas } = paginasDaCor(peca.nome, chave, indice);
      let iguais = 0;
      for (const pagina of paginas) {
        await dormir(PAUSA_MS);
        try {
          const lido = lerPrecoDaPagina(await baixarTexto(pagina.url), true);
          if (!lido) continue;
          const diferenca = nossoPreco > 0 && lido.de > 0 ? Math.abs(lido.de - nossoPreco) / nossoPreco : 1;
          if (diferenca <= 0.01) iguais += 1;
          achadas.push({
            url: pagina.url,
            nome: lido.nome,
            de: lido.de,
            por: lido.por,
            palavras: pagina.comuns,
            precoIgual: diferenca <= 0.01,
            precoProximo: diferenca <= 0.1,
            mesmoTipo: pagina.mesmoTipo,
            chave: chave.tipo,
            cor: chave.rotulo
          });
        } catch {
          // pagina fora do ar: segue pra proxima
        }
      }
      resumo.push(`${chave.tipo} ${chave.rotulo}: ${total} com a cor, ${paginas.length} lidas, ${iguais} de preco igual`);
    }
    const nota = (c: CandidataAnimale) => (c.precoIgual ? 8 : 0) + (c.mesmoTipo ? 4 : 0) + (c.precoProximo ? 2 : 0) + Math.min(c.palavras, 1.9);
    achadas.sort((a, b) => nota(b) - nota(a));
    const iguaisDoTipo = achadas.filter((c) => c.precoIgual && c.mesmoTipo);
    if (iguaisDoTipo.length > 0) comIgual += 1;
    if (chaves.every((ch) => iguaisDoTipo.filter((c) => c.cor === ch.rotulo).length === 1)) certas += 1;
    const antigasIguais = (antigas.get(String(peca.id)) ?? [])
      .filter((c) => c.precoIgual && !achadas.some((a) => a.url === c.url))
      .map((c) => ({ ...c, chave: c.chave ?? "nome" }));
    // pagina que uma pessoa ja' aprovou continua na lista (o gravador de fotos le daqui)
    const aprovadas = (antigas.get(String(peca.id)) ?? []).filter((c) => c.aprovada);
    const guardar = [
      ...aprovadas,
      ...[...achadas.slice(0, 6), ...antigasIguais.slice(0, 2)].filter((c) => !aprovadas.some((a) => a.url === c.url))
    ];
    const { error } = await supabase.from("fotos_candidatas").upsert(
      { produto_id: String(peca.id), marca: "Animale", nome: peca.nome, preco: nossoPreco, candidatos: guardar, lido_em: new Date().toISOString() },
      { onConflict: "produto_id" }
    );
    console.log(`  ${peca.nome.slice(0, 44)}: ${resumo.join(" | ")}${error ? ` | ERRO ao gravar: ${error.message}` : ""}`);
  }
  console.log(
    `${comIgual} de ${semFoto.length} pecas com pagina da mesma cor, mesmo tipo e preco igual; ${certas} com uma unica pagina assim em cada cor; ${semChave} sem cor no cadastro`
  );
}

// 29/12/2026: diagnostico do formato da pagina da Animale (onde estao os tamanhos e o estoque de
// cada um), para o robo passar a ler os tamanhos. So' imprime; nao grava nada.
// Uso: tsx scripts/precos-oficiais.ts Animale-pagina
async function diagnosticoPaginaAnimale() {
  const paginas = [
    "https://www.animale.com.br/calca-de-tricoline-listra-mostarda-com-bordado-mostarda-25-34-3698-1807/p",
    "https://www.animale.com.br/vestido-jersey-longo-decote-costas-franzidos-preto-07-20-8395-0005/p"
  ];
  for (const url of paginas) {
    console.log(`\n===== ${url}`);
    let html = "";
    try {
      html = await baixarTexto(url);
    } catch (erro) {
      console.log(`erro ao baixar: ${erro instanceof Error ? erro.message : erro}`);
      continue;
    }
    console.log(`tamanho do html: ${html.length}`);
    console.log(`view_item (deco): ${/data-dt-event="%7B%22name%22%3A%22view_item/.test(html)}`);
    console.log(`__STATE__: ${html.includes("__STATE__")} | __NEXT_DATA__: ${html.includes("__NEXT_DATA__")} | AvailableQuantity: ${(html.match(/AvailableQuantity/g) ?? []).length} | inventoryLevel: ${(html.match(/inventoryLevel/g) ?? []).length} | additionalProperty: ${(html.match(/additionalProperty/g) ?? []).length} | "Tamanho": ${(html.match(/Tamanho/g) ?? []).length} | OutOfStock: ${(html.match(/OutOfStock/g) ?? []).length} | InStock: ${(html.match(/InStock/g) ?? []).length}`);
    console.log(`lerPaginaDeco: ${JSON.stringify(lerPaginaDeco(html))}`);
    console.log(`lerPrecoDaPagina: ${JSON.stringify(lerPrecoDaPagina(html))}`);
    console.log(`lerPaginaFastStore: ${JSON.stringify(lerPaginaFastStore(html))}`);
  }
}

async function main() {
  if (MARCAS_PEDIDAS.includes("Animale-pagina")) {
    await diagnosticoPaginaAnimale();
    return;
  }
  if (MARCAS_PEDIDAS.includes("Animale-achar")) {
    await acharCandidatasAnimale();
    return;
  }
  if (MARCAS_PEDIDAS.includes("Animale-cor")) {
    await acharAnimalePelaCor();
    return;
  }
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const catalogo = JSON.parse(readFileSync("data/produtos.json", "utf8")) as ProdutoCatalogo[];
  const alvos = catalogo.filter((p) => (p.marca === "NV" || p.marca === "Reserva") && rodarMarca(p.marca) && p.temEstoque);
  console.log(`${alvos.length} pecas NV e Reserva com estoque (busca do site oficial)`);

  let achadas = 0;
  let comCor = 0;
  for (const peca of alvos) {
    await dormir(PAUSA_MS);
    let linha: Record<string, unknown> = {
      produto_id: peca.id,
      marca: peca.marca,
      encontrado: false,
      preco_por: null,
      preco_de: null,
      nome_encontrado: null,
      url: null,
      por_cor: null,
      atualizado_em: new Date().toISOString()
    };
    try {
      let resultados = await buscar(peca.marca, tokens(peca.nome).join(" "));
      let pontuados = resultados
        .map((p) => ({ p, nota: pontuacao(peca.nome, p.productName) }))
        .filter((x) => x.nota >= 0.75);
      // 2a tentativa: so' as palavras do modelo (sem o tipo), que acham nome escrito diferente
      const semTipo = tokens(peca.nome).slice(1).join(" ");
      if (pontuados.length === 0 && semTipo.length >= 4) {
        await dormir(PAUSA_MS);
        resultados = await buscar(peca.marca, semTipo);
        pontuados = resultados
          .map((p) => ({ p, nota: pontuacao(peca.nome, p.productName) }))
          .filter((x) => x.nota >= 0.66);
      }
      if (pontuados.length > 0) {
        const melhorNota = Math.max(...pontuados.map((x) => x.nota));
        const melhores = pontuados.filter((x) => x.nota === melhorNota).map((x) => x.p);

        // menor preco disponivel entre todas as cores/tamanhos da peca equivalente
        let melhor: { por: number; de: number; p: ProdutoVtex } | null = null;
        for (const p of melhores) {
          for (const item of p.items ?? []) {
            for (const vendedor of item.sellers ?? []) {
              const o = vendedor.commertialOffer;
              if (!o || !(o.AvailableQuantity > 0) || !(o.Price > 0)) continue;
              if (!melhor || o.Price < melhor.por) melhor = { por: o.Price, de: Math.max(o.ListPrice, o.Price), p };
            }
          }
        }

        // preco por cor: menor preco disponivel de cada cor nossa no site deles
        // 19/12/2026 (regra de preco da NV, pedido do Brunno): alem do preco, guarda quais TAMANHOS
        // de cada cor o site deles ainda tem em estoque. O codigo da cor (ex.: "NV875", "089") e'
        // procurado tambem no endereco da pagina deles, que termina com esse codigo.
        const porCor: { cor: string; por: number; de: number; url: string | null; tamanhos: string[] }[] = [];
        for (const { cor } of peca.cores ?? []) {
          if (!cor || semAcento(cor) === "unico") continue;
          let daCor: { por: number; de: number; url: string | null } | null = null;
          const tamanhos = new Set<string>();
          for (const p of melhores) {
            const endereco = (p.linkText ?? "").replace(/[-_/]+/g, " ");
            for (const item of p.items ?? []) {
              if (!corBate(cor, `${p.productName} ${item.nameComplete ?? ""} ${item.name ?? ""} ${endereco}`)) continue;
              for (const vendedor of item.sellers ?? []) {
                const o = vendedor.commertialOffer;
                if (!o || !(o.AvailableQuantity > 0) || !(o.Price > 0)) continue;
                const tamanho = ((item.name ?? item.nameComplete ?? "").trim().split(/\s+/).pop() ?? "").toUpperCase();
                if (tamanho) tamanhos.add(tamanho);
                if (!daCor || o.Price < daCor.por) {
                  daCor = { por: o.Price, de: Math.max(o.ListPrice, o.Price), url: urlDoProduto(peca.marca, p) };
                }
              }
            }
          }
          if (daCor) porCor.push({ cor, ...daCor, tamanhos: [...tamanhos] });
        }

        if (melhor) {
          achadas++;
          if (porCor.length > 0) comCor++;
          linha = {
            ...linha,
            encontrado: true,
            preco_por: melhor.por,
            preco_de: melhor.de,
            nome_encontrado: melhor.p.productName.slice(0, 200),
            url: urlDoProduto(peca.marca, melhor.p),
            por_cor: porCor.length > 0 ? porCor : null
          };
        }
      }
    } catch (erro) {
      console.log(`- ${peca.marca} ${peca.nome}: erro ${erro instanceof Error ? erro.message : erro}`);
      continue; // nao apaga o preco lido antes por causa de uma falha momentanea
    }
    const { error } = await supabase.from("precos_oficiais").upsert(linha, { onConflict: "produto_id" });
    if (error) console.log(`- erro ao gravar ${peca.id}: ${error.message}`);
  }
  console.log(`NV/Reserva: ${achadas} de ${alvos.length} encontradas (${comCor} com preco por cor)`);

  for (const [marca, host] of Object.entries(HOSTS_MAPA)) {
    if (!rodarMarca(marca)) continue;
    const pecas = catalogo.filter((p) => p.marca === marca && p.temEstoque);
    let urls: string[] = [];
    try {
      urls = await urlsDoMapa(host);
    } catch (erro) {
      console.log(`${marca}: nao consegui ler o mapa do site (${erro instanceof Error ? erro.message : erro})`);
      continue;
    }
    let achadasMarca = 0;
    let esgotadasMarca = 0;
    for (const peca of pecas) {
      const resultado = await precoPeloMapa(peca, urls).catch(() => null);
      const linha = {
        produto_id: peca.id,
        marca,
        encontrado: false,
        esgotado: false,
        preco_por: null,
        preco_de: null,
        nome_encontrado: null,
        url: null,
        por_cor: null,
        ...(resultado ?? {}),
        atualizado_em: new Date().toISOString()
      };
      if (resultado?.esgotado) esgotadasMarca++;
      else if (resultado) achadasMarca++;
      const { error } = await supabase.from("precos_oficiais").upsert(linha, { onConflict: "produto_id" });
      if (error) console.log(`- erro ao gravar ${peca.id}: ${error.message}`);
    }
    console.log(`${marca}: ${achadasMarca} de ${pecas.length} com preco, ${esgotadasMarca} esgotadas no site oficial (${urls.length} paginas no mapa do site)`);
  }
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
