// Comparacao Foxton x site oficial (10/12/2026, pedido do Brunno): para cada peca Foxton com
// estoque no nosso site, abre as paginas da mesma peca no foxtonbrasil.com.br (os enderecos ja'
// achados pelo robo de precos, em precos_oficiais) e le, por cor, quais tamanhos eles tem em
// estoque e o preco. So' paginas de produto (permitidas no robots.txt), com pausa entre elas.
// Imprime um JSON com o resultado (so' dados de produto, nada pessoal).
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";

const USER_AGENT = "MozzPrecos/1.0 (+https://www.lojamozz.com.br; comparacao de precos)";
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Tamanho = { tamanho: string; disponivel: boolean; preco: number | null };

function tamanhoDoNome(nome: string): string | null {
  const m = nome.match(/-\s*([A-Z]{1,3}|\d{2}|U|UN|UNICO|ÚNICO)\s*$/i);
  return m ? m[1].toUpperCase() : null;
}

function lerTamanhos(html: string, debug: boolean): Tamanho[] {
  const blocos = Array.from(html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g), (m) => m[1]);
  const saida = new Map<string, Tamanho>();
  for (const bloco of blocos) {
    let dados: any;
    try {
      dados = JSON.parse(bloco);
    } catch {
      continue;
    }
    if (debug) console.log("OFFERS:", JSON.stringify((Array.isArray(dados) ? dados[0] : dados)?.offers ?? null).slice(0, 1500));
    for (const o of Array.isArray(dados) ? dados : [dados]) {
      if (!o || (o["@type"] !== "Product" && o["@type"] !== "ProductGroup")) continue;
      const variantes: any[] = Array.isArray(o.hasVariant) ? o.hasVariant : [];
      for (const v of variantes) {
        const tam = String(v.size ?? tamanhoDoNome(String(v.name ?? "")) ?? "").toUpperCase();
        if (!tam) continue;
        const of = Array.isArray(v.offers) ? v.offers[0] : v.offers;
        const disp = String(of?.availability ?? "").includes("InStock");
        const preco = Number(of?.price ?? of?.lowPrice) || null;
        const atual = saida.get(tam);
        if (!atual || (!atual.disponivel && disp)) saida.set(tam, { tamanho: tam, disponivel: disp, preco });
      }
      const ofertas: any[] = [];
      for (const x of Array.isArray(o.offers) ? o.offers : o.offers ? [o.offers] : []) {
        ofertas.push(x);
        if (Array.isArray(x.offers)) ofertas.push(...x.offers);
      }
      for (const of of ofertas) {
        const nome = String(of.name ?? of.itemOffered?.name ?? of.sku ?? "");
        const tam = tamanhoDoNome(nome);
        if (!tam) continue;
        const disp = String(of.availability ?? "").includes("InStock");
        const preco = Number(of.price ?? of.lowPrice) || null;
        const atual = saida.get(tam);
        if (!atual || (!atual.disponivel && disp)) saida.set(tam, { tamanho: tam, disponivel: disp, preco });
      }
    }
  }
  // VTEX IO: o estado da pagina (__STATE__) traz todos os tamanhos (items) e o estoque de cada um
  const estado = html.match(/data-varname="__STATE__"[^>]*>\s*<script>([\s\S]*?)<\/script>/)?.[1];
  if (estado) {
    try {
      const st = JSON.parse(estado) as Record<string, any>;
      const chaves = Object.keys(st);
      if (debug) console.log("STATE:", chaves.filter((k) => /items/.test(k)).slice(0, 8).join(" || "));
      for (const k of chaves) {
        const v = st[k];
        if (!v || typeof v !== "object" || typeof v.name !== "string" || !("itemId" in v)) continue;
        const tam = tamanhoDoNome(v.name);
        if (!tam) continue;
        const of = st[`${k}.sellers.0.commertialOffer`] ?? st[`$${k}.sellers.0.commertialOffer`];
        const qtd = Number(of?.AvailableQuantity ?? 0);
        const preco = Number(of?.Price) || null;
        if (debug && of) console.log("ITEM:", v.name, qtd, preco);
        const atual = saida.get(tam);
        if (!atual || (!atual.disponivel && qtd > 0)) saida.set(tam, { tamanho: tam, disponivel: qtd > 0, preco });
      }
    } catch {
      if (debug) console.log("STATE: falhou ao ler");
    }
  } else if (debug) {
    console.log("STATE: nao encontrado | tamanho html", html.length);
    for (const marca of ["__NEXT_DATA__", "skuVariants", "availableQuantity", "AvailableQuantity", "isVariantOf", "hasVariant", "\\u0022", "Tamanho", "inventory", "__RUNTIME__", "data-varname"]) {
      const i = html.indexOf(marca);
      console.log("MARCA", marca, i, i >= 0 ? html.slice(Math.max(0, i - 120), i + 380).replace(/\s+/g, " ") : "");
    }
    const m = [...html.matchAll(/.{0,160}(?:- |\\u002d |-)(?:PP|GG|XG|M|G|P)\\?"[\s\S]{0,240}/g)].slice(0, 3);
    for (const x of m) console.log("TAM:", x[0].replace(/\s+/g, " "));
  }
  return [...saida.values()];
}

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const produtos = (JSON.parse(readFileSync("data/produtos.json", "utf8")) as any[]).filter((p) => p.marca === "Foxton" && p.temEstoque);
  const { data: oficiais } = await supabase.from("precos_oficiais").select("produto_id, encontrado, url, por_cor, preco_por, preco_de").eq("marca", "Foxton");
  const porId = new Map((oficiais ?? []).map((o: any) => [String(o.produto_id), o]));

  const cache = new Map<string, Tamanho[] | null>();
  let primeira = true;
  let falhasSeguidas = 0;
  async function tamanhosDe(url: string): Promise<Tamanho[] | null> {
    if (cache.has(url)) return cache.get(url)!;
    if (falhasSeguidas >= 3) return null; // o site esta' recusando: para de insistir
    await dormir(2500);
    let r: Tamanho[] | null = null;
    try {
      const resp = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
      if (cache.size < 3) console.log(`HTTP ${resp.status} ${url.slice(0, 90)}`);
      if (resp.ok) {
        r = lerTamanhos(await resp.text(), primeira);
        primeira = false;
        falhasSeguidas = 0;
      } else falhasSeguidas++;
    } catch (e) {
      falhasSeguidas++;
      if (cache.size < 3) console.log(`ERRO ${String(e).slice(0, 80)}`);
      r = null;
    }
    cache.set(url, r);
    return r;
  }

  const resultado: any[] = [];
  const limite = Number(process.env.LIMITE_PECAS || 0);
  for (const p of limite ? produtos.slice(0, limite) : produtos) {
    const of = porId.get(String(p.id));
    const cores: any[] = [];
    for (const c of p.cores ?? []) {
      const nossos: string[] = c.tamanhosDisponiveis ?? [];
      if (!nossos.length) continue;
      const linhaCor = (of?.por_cor ?? []).find((x: any) => x.cor === c.cor);
      const url: string | null = linhaCor?.url ?? (of?.por_cor ? null : of?.url ?? null);
      const deles = url ? await tamanhosDe(url) : null;
      cores.push({
        cor: c.cor,
        nossos,
        oficialUrl: url,
        oficialPreco: linhaCor?.por ?? (url ? of?.preco_por : null) ?? null,
        oficialEmEstoque: deles ? deles.filter((t) => t.disponivel).map((t) => t.tamanho) : null,
        oficialEsgotados: deles ? deles.filter((t) => !t.disponivel).map((t) => t.tamanho) : null
      });
    }
    resultado.push({ id: p.id, nome: p.nome, nossoPreco: p.preco, foto: !!p.imagem, achado: !!of?.encontrado, cores });
  }
  console.log("RESULTADO_INICIO");
  console.log(JSON.stringify(resultado));
  console.log("RESULTADO_FIM");
  console.log(`Paginas lidas: ${cache.size} | com tamanhos: ${[...cache.values()].filter((v) => v && v.length).length}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.slice(0, 200) : "erro");
  process.exit(1);
});
