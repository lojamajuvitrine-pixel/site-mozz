// Descobre qual campo do Bling vai no codigo de barras da etiqueta Mozz (06/12/2026).
// Imprime so' dados de produto (id, nome, codigo, gtin) - nada de cliente (repo publico).
import { buscarProdutoDetalheBling } from "../lib/bling";

type Variacao = { id?: number; nome?: string; codigo?: string; gtin?: string; gtinEmbalagem?: string };
type Detalhe = { id?: number; nome?: string; codigo?: string; gtin?: string; variacoes?: Variacao[] };

async function main() {
  const id = Number(process.argv[2]);
  const resposta = (await buscarProdutoDetalheBling(id)) as { data?: Detalhe } | Detalhe;
  const d = ((resposta as { data?: Detalhe }).data ?? resposta) as Detalhe;
  console.log(`PAI ${d.id} | ${d.nome} | codigo=${d.codigo ?? "-"} | gtin=${d.gtin ?? "-"}`);
  for (const v of d.variacoes ?? []) {
    console.log(`VAR ${v.id} | ${v.nome} | codigo=${v.codigo ?? "-"} | gtin=${v.gtin ?? "-"}`);
  }
}

main().catch((erro) => {
  console.error("Erro:", erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
