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

type PrecoPagina = { nome: string; por: number; de: number; disponivel: boolean };

// Preco da pagina do produto: JSON-LD (Animale, Foxton) ou, sem ele, os primeiros "price"/"listPrice"
// do HTML (Farm).
function lerPrecoDaPagina(html: string): PrecoPagina | null {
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
  const texto = html.replace(/\\"/g, '"');
  const por = Number(texto.match(/"(?:price|sellingPrice|spotPrice)":\s*"?([\d.]+)/)?.[1]);
  const de = Number(texto.match(/"listPrice":\s*"?([\d.]+)/)?.[1]);
  const nome = texto.match(/<title>([^<|]+)/)?.[1]?.trim() ?? "";
  // sem JSON-LD nao da' pra saber a disponibilidade com seguranca (a pagina lista outras pecas)
  if (por > 0) return { nome, por, de: Math.max(de || por, por), disponivel: true };
  return null;
}

function corBateUrl(cor: string, url: string): boolean {
  if (/^\d{4,6}$/.test(cor.trim())) return url.includes(cor.trim()); // Farm: codigo da cor na URL
  return corBate(cor, url.replace(/[-_/]+/g, " "));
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
  // ate' 6 paginas: primeiro as das nossas cores, depois as outras
  const cores = (peca.cores ?? []).map((c) => c.cor).filter((c) => c && semAcento(c) !== "unico");
  const daCor = melhores.filter((u) => cores.some((c) => corBateUrl(c, u)));
  const paginas = Array.from(new Set([...daCor, ...melhores])).slice(0, 6);

  let melhor: (PrecoPagina & { url: string }) | null = null;
  let esgotadaEm: string | null = null; // pagina achada, mas sem estoque no site oficial
  const porCor: { cor: string; por: number; de: number; url: string | null }[] = [];
  for (const url of paginas) {
    await dormir(PAUSA_MS);
    let preco: PrecoPagina | null = null;
    try {
      const html = await baixarTexto(url);
      preco = lerPrecoDaPagina(html);
      if (!preco && /avise-me|indispon[ií]vel|OutOfStock/i.test(html)) esgotadaEm ??= url;
    } catch (erro) {
      if (process.env.DEBUG_PRECOS) console.log(`    ${url} -> erro ${erro instanceof Error ? erro.message : erro}`);
      continue;
    }
    if (process.env.DEBUG_PRECOS) console.log(`    ${url} -> ${preco ? `${preco.por} de ${preco.de} disp=${preco.disponivel}` : "sem preco"}`);
    if (preco && !preco.disponivel) esgotadaEm ??= url;
    if (!preco || !preco.disponivel) continue;
    if (!melhor || preco.por < melhor.por) melhor = { ...preco, url };
    for (const cor of cores) {
      if (!corBateUrl(cor, url)) continue;
      const atual = porCor.find((c) => c.cor === cor);
      if (!atual) porCor.push({ cor, por: preco.por, de: preco.de, url });
      else if (preco.por < atual.por) Object.assign(atual, { por: preco.por, de: preco.de, url });
    }
  }
  if (!melhor && esgotadaEm) {
    return {
      encontrado: true,
      esgotado: true,
      nome_encontrado: esgotadaEm.replace(/^https?:\/\/[^/]+\//, "").slice(0, 200),
      url: esgotadaEm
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

async function main() {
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
