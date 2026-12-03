// Le o preco da mesma peca no site oficial da marca e grava em precos_oficiais (02/12/2026, pedido
// do Brunno - ele decide o outlet peca por peca no /admin/produtos vendo o preco da marca).
//
// So' NV (bynv.com.br) e Reserva (usereserva.com): sao os sites cujo robots.txt permite ler a
// busca de produtos. Animale proibe (/api/ no robots) e a Foxton nao tem caminho permitido -
// pra essas o painel mostra so' um link da busca no site oficial, pra conferir na mao.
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

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const catalogo = JSON.parse(readFileSync("data/produtos.json", "utf8")) as ProdutoCatalogo[];
  const alvos = catalogo.filter((p) => (p.marca === "NV" || p.marca === "Reserva") && p.temEstoque);
  console.log(`${alvos.length} pecas (NV e Reserva com estoque)`);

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
        const porCor: { cor: string; por: number; de: number; url: string | null }[] = [];
        for (const { cor } of peca.cores ?? []) {
          if (!cor || semAcento(cor) === "unico") continue;
          let daCor: { por: number; de: number; url: string | null } | null = null;
          for (const p of melhores) {
            for (const item of p.items ?? []) {
              if (!corBate(cor, `${p.productName} ${item.nameComplete ?? ""} ${item.name ?? ""}`)) continue;
              for (const vendedor of item.sellers ?? []) {
                const o = vendedor.commertialOffer;
                if (!o || !(o.AvailableQuantity > 0) || !(o.Price > 0)) continue;
                if (!daCor || o.Price < daCor.por) {
                  daCor = { por: o.Price, de: Math.max(o.ListPrice, o.Price), url: urlDoProduto(peca.marca, p) };
                }
              }
            }
          }
          if (daCor) porCor.push({ cor, ...daCor });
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
  console.log(`Pronto: ${achadas} de ${alvos.length} pecas encontradas no site oficial (${comCor} com preco por cor)`);
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
