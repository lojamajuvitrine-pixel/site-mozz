// Confere se os produtos do Bling tem codigo de barras (GTIN/EAN) - 03/12/2026.
// O Google Shopping da' bem mais alcance para peca de marca COM GTIN; hoje o feed manda sem.
// Le o detalhe de ate' 20 pecas do site (pai + variacoes) e imprime SO' contagens (repo publico).
import { readFileSync } from "fs";
import { buscarProdutoDetalheBling } from "../lib/bling";

type Detalhe = { gtin?: string; variacoes?: Array<{ gtin?: string }> };

async function main() {
  const catalogo = JSON.parse(readFileSync("data/produtos.json", "utf8")) as Array<{ id: number; marca: string; temEstoque: boolean }>;
  const porMarca = new Map<string, number[]>();
  for (const p of catalogo) {
    if (!p.temEstoque) continue;
    const lista = porMarca.get(p.marca) ?? [];
    if (lista.length < 4) lista.push(p.id);
    porMarca.set(p.marca, lista);
  }
  for (const [marca, ids] of porMarca) {
    let pais = 0, paisComGtin = 0, variacoes = 0, variacoesComGtin = 0;
    for (const id of ids) {
      const resposta = (await buscarProdutoDetalheBling(id)) as { data?: Detalhe } | Detalhe;
      const d = ((resposta as { data?: Detalhe }).data ?? resposta) as Detalhe;
      pais++;
      if (d.gtin && d.gtin.trim()) paisComGtin++;
      for (const v of d.variacoes ?? []) {
        variacoes++;
        if (v.gtin && v.gtin.trim()) variacoesComGtin++;
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    console.log(`${marca}: pais ${paisComGtin}/${pais} com GTIN, variacoes ${variacoesComGtin}/${variacoes} com GTIN`);
  }
}

main().catch((erro) => {
  console.error("Erro:", erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
