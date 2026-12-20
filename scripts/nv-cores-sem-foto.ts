// NV: cores que o site da NV tem para cada peca nossa SEM foto (20/12/2026). So' leitura: nao
// grava nada. Serve para descobrir a cor das pecas de inverno que estao no Bling sem cor e sem
// grade - quando a NV tem a peca numa cor so', a cor e' essa; quando tem varias, a loja diz qual
// e' a nossa. Imprime uma linha por cor (separada por TAB) para ser lida do log:
// NVCOR, id, nosso nome, nome na NV, endereco, preco, preco cheio, tamanhos com estoque, fotos.
// Uso: npx tsx scripts/nv-cores-sem-foto.ts
import { readFileSync } from "fs";

const USER_AGENT = "MozzPrecos/1.0 (+https://www.lojamozz.com.br; comparacao de precos 1x ao dia)";
const PAUSA_MS = 1500;
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Oferta = { Price: number; ListPrice: number; AvailableQuantity: number };
type ProdutoVtex = {
  productName: string;
  link?: string;
  linkText?: string;
  items?: { name?: string; images?: { imageUrl?: string }[]; sellers?: { commertialOffer?: Oferta }[] }[];
};
type Produto = { id: string; nome: string; marca: string; preco: number; imagem?: string | null; temEstoque?: boolean };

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

async function buscar(termo: string): Promise<ProdutoVtex[]> {
  const url = `https://www.bynv.com.br/api/catalog_system/pub/products/search?ft=${encodeURIComponent(termo)}&_from=0&_to=14`;
  const resposta = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (!resposta.ok && resposta.status !== 206) throw new Error(`HTTP ${resposta.status}`);
  const dados = await resposta.json();
  return (Array.isArray(dados) ? dados : []) as ProdutoVtex[];
}

async function main() {
  const catalogo = JSON.parse(readFileSync("data/produtos.json", "utf8")) as Produto[];
  const semFoto = catalogo.filter((p) => p.marca === "NV" && p.temEstoque && !p.imagem);
  console.log(`${semFoto.length} pecas NV com estoque sem foto`);
  let achadas = 0;
  for (const peca of semFoto) {
    await dormir(PAUSA_MS);
    try {
      let pontuados = (await buscar(tokens(peca.nome).join(" ")))
        .map((p) => ({ p, nota: pontuacao(peca.nome, p.productName) }))
        .filter((x) => x.nota >= 0.75);
      const semTipo = tokens(peca.nome).slice(1).join(" ");
      if (pontuados.length === 0 && semTipo.length >= 4) {
        await dormir(PAUSA_MS);
        pontuados = (await buscar(semTipo)).map((p) => ({ p, nota: pontuacao(peca.nome, p.productName) })).filter((x) => x.nota >= 0.66);
      }
      if (pontuados.length === 0) {
        console.log(["NVSEM", peca.id, peca.nome].join("\t"));
        continue;
      }
      achadas++;
      const melhorNota = Math.max(...pontuados.map((x) => x.nota));
      for (const { p } of pontuados.filter((x) => x.nota === melhorNota)) {
        const ofertas = (p.items ?? []).map((i) => ({ tamanho: String(i.name ?? "").trim(), oferta: i.sellers?.[0]?.commertialOffer }));
        const comEstoque = ofertas.filter((o) => (o.oferta?.AvailableQuantity ?? 0) > 0);
        const precos = (comEstoque.length > 0 ? comEstoque : ofertas).map((o) => Number(o.oferta?.Price)).filter((v) => v > 0);
        const cheios = ofertas.map((o) => Number(o.oferta?.ListPrice)).filter((v) => v > 0);
        const fotos = Array.from(new Set((p.items ?? []).flatMap((i) => (i.images ?? []).map((f) => String(f.imageUrl ?? "").split("?")[0])).filter(Boolean))).slice(0, 6);
        console.log(
          [
            "NVCOR",
            peca.id,
            peca.nome,
            p.productName,
            p.linkText ? `https://www.bynv.com.br/${p.linkText}/p` : "",
            precos.length ? Math.min(...precos) : "",
            cheios.length ? Math.max(...cheios) : "",
            comEstoque.map((o) => o.tamanho).join("/"),
            fotos.join(" ")
          ].join("\t")
        );
      }
    } catch (erro) {
      console.log(["NVERRO", peca.id, peca.nome, erro instanceof Error ? erro.message.slice(0, 80) : "erro"].join("\t"));
    }
  }
  console.log(`Achadas na NV: ${achadas} de ${semFoto.length}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.slice(0, 200) : "erro");
  process.exit(1);
});
