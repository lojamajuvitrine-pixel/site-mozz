// Le o preco da mesma peca no site oficial da marca e grava em precos_oficiais (02/12/2026, pedido
// do Brunno - ele decide o outlet peca por peca no /admin/produtos vendo o preco da marca).
//
// So' NV (bynv.com.br) e Reserva (usereserva.com): sao os sites cujo robots.txt permite ler a
// busca de produtos. Animale proibe (/api/ no robots) e a Foxton nao tem caminho permitido -
// pra essas o painel mostra so' um link da busca no site oficial, pra conferir na mao.
//
// Uma consulta por peca, com pausa entre elas, e identificando o robo no User-Agent.
// Uso: tsx scripts/precos-oficiais.ts
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";

const USER_AGENT = "MozzPrecos/1.0 (+https://www.lojamozz.com.br; comparacao de precos 1x ao dia)";
const PAUSA_MS = 1500;

type ProdutoCatalogo = { id: string; nome: string; marca: string; temEstoque?: boolean };
type Oferta = { Price: number; ListPrice: number; AvailableQuantity: number };
type ProdutoVtex = {
  productName: string;
  link?: string;
  linkText?: string;
  items?: { sellers?: { commertialOffer?: Oferta }[] }[];
};

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

function tokens(texto: string): string[] {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((t) => t && !["nv", "26", "new", "de", "da", "do", "e", "m", "reserva"].includes(t));
}

function termoBusca(nome: string): string {
  return tokens(nome).join(" ");
}

// Quantos tokens do nosso nome aparecem no nome da peca da marca (sem a cor depois do " - ").
// Exige que a primeira palavra (o tipo: blazer, calca, camiseta...) seja igual.
function pontuacao(nosso: string, deles: string): number {
  const a = tokens(nosso);
  const b = new Set(tokens(deles.split(" - ")[0]));
  if (a.length === 0 || !b.has(a[0])) return 0;
  return a.filter((t) => b.has(t)).length / a.length;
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
  if (p.link) return p.link.startsWith("http") ? p.link : `https://${marca === "NV" ? "www.bynv.com.br" : "www.usereserva.com"}${p.link}`;
  if (p.linkText) return `https://${marca === "NV" ? "www.bynv.com.br" : "www.usereserva.com"}/${p.linkText}/p`;
  return null;
}

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const catalogo = JSON.parse(readFileSync("data/produtos.json", "utf8")) as ProdutoCatalogo[];
  const alvos = catalogo.filter((p) => (p.marca === "NV" || p.marca === "Reserva") && p.temEstoque);
  console.log(`${alvos.length} pecas (NV e Reserva com estoque)`);

  let achadas = 0;
  for (const peca of alvos) {
    await dormir(PAUSA_MS);
    let linha: Record<string, unknown> = { produto_id: peca.id, marca: peca.marca, encontrado: false, atualizado_em: new Date().toISOString() };
    try {
      const resultados = await buscar(peca.marca, termoBusca(peca.nome));
      const pontuados = resultados
        .map((p) => ({ p, nota: pontuacao(peca.nome, p.productName) }))
        .filter((x) => x.nota >= 0.75);
      if (pontuados.length > 0) {
        const melhorNota = Math.max(...pontuados.map((x) => x.nota));
        const melhores = pontuados.filter((x) => x.nota === melhorNota);
        // menor preco disponivel entre as cores/tamanhos da peca equivalente
        let melhor: { por: number; de: number; p: ProdutoVtex } | null = null;
        for (const { p } of melhores) {
          for (const item of p.items ?? []) {
            for (const vendedor of item.sellers ?? []) {
              const o = vendedor.commertialOffer;
              if (!o || !(o.AvailableQuantity > 0) || !(o.Price > 0)) continue;
              if (!melhor || o.Price < melhor.por) melhor = { por: o.Price, de: Math.max(o.ListPrice, o.Price), p };
            }
          }
        }
        if (melhor) {
          achadas++;
          linha = {
            ...linha,
            encontrado: true,
            preco_por: melhor.por,
            preco_de: melhor.de,
            nome_encontrado: melhor.p.productName.slice(0, 200),
            url: urlDoProduto(peca.marca, melhor.p)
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
  console.log(`Pronto: ${achadas} de ${alvos.length} pecas encontradas no site oficial`);
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
