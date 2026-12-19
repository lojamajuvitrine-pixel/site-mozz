// Regra de preco por cor da NV (19/12/2026, decisao do Brunno):
// - peca, cor ou tamanho que o site da NV NAO tem mais -> preco cheio (nao ha' com quem comparar);
// - cor que a NV tem em estoque em pelo menos um dos NOSSOS tamanhos -> 10% abaixo do preco dela;
// - se 10% abaixo dela cair abaixo do nosso piso (35% de desconto sobre o preco cheio), a cor
//   fica com o preco que ja' tinha e sai do anuncio pago;
// - cor com tamanho "Unico" (cadastro antigo sem grade) nao entra em hipotese alguma.
// O preco da NV por cor e os tamanhos que ela tem vem do robo (scripts/precos-oficiais.ts, tabela
// precos_oficiais.por_cor). Esta funcao e' pura (sem banco) para poder ser testada; quem grava e'
// scripts/nv-preco-regra.ts, em produtos_site.preco_por_cor. Nunca mexe no preco do Bling.

export const DESCONTO_SOBRE_OFICIAL = 0.1;
export const PISO_SOBRE_PRECO_CHEIO = 0.65;

export type CorDoCatalogo = { cor: string; tamanhos?: string[]; tamanhosDisponiveis?: string[] };
export type ProdutoDoCatalogo = { id: string; nome: string; preco: number; cores?: CorDoCatalogo[] };
export type CorNoOficial = { cor: string; por: number; de?: number; tamanhos?: string[] };
export type LeituraOficial = { encontrado: boolean; por_cor: CorNoOficial[] | null };
export type PrecoDaRegra = { preco: number; regra: "nv-10" | "nv-nao-tem" | "piso"; anuncio?: false };

function chave(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .trim()
    .toLowerCase();
}

const SEM_GRADE = new Set(["u", "un", "unico"]);

export function corSemGrade(cor: CorDoCatalogo): boolean {
  if (SEM_GRADE.has(chave(cor.cor))) return true;
  return (cor.tamanhos ?? []).some((t) => SEM_GRADE.has(chave(t)));
}

// Mapa "cor -> preco" das cores COM estoque e com grade. null = a regra nao governa esta peca
// (nenhuma cor com estoque e grade), e o preco dela fica como esta'.
export function precosPelaRegraNv(
  produto: ProdutoDoCatalogo,
  oficial: LeituraOficial | undefined,
  precoAtualDaCor: (cor: string) => number
): Record<string, PrecoDaRegra> | null {
  const cheio = Number(produto.preco);
  if (!(cheio > 0)) return null;
  const saida: Record<string, PrecoDaRegra> = {};
  for (const cor of produto.cores ?? []) {
    const nossos = (cor.tamanhosDisponiveis ?? cor.tamanhos ?? []).map((t) => t.trim().toUpperCase());
    if (nossos.length === 0 || corSemGrade(cor)) continue;
    const naNv = oficial?.encontrado ? (oficial.por_cor ?? []).find((c) => chave(c.cor) === chave(cor.cor)) : undefined;
    if (!naNv || !(Number(naNv.por) > 0)) {
      saida[cor.cor] = { preco: cheio, regra: "nv-nao-tem" };
      continue;
    }
    // leitura antiga do robo, sem a lista de tamanhos: nao da' para afirmar que ela nao tem
    const tamanhosNv = naNv.tamanhos ? naNv.tamanhos.map((t) => t.trim().toUpperCase()) : null;
    if (tamanhosNv && !nossos.some((t) => tamanhosNv.includes(t))) {
      saida[cor.cor] = { preco: cheio, regra: "nv-nao-tem" };
      continue;
    }
    const alvo = Math.floor(Number(naNv.por) * (1 - DESCONTO_SOBRE_OFICIAL));
    if (alvo >= cheio) saida[cor.cor] = { preco: cheio, regra: "nv-10" };
    else if (alvo < cheio * PISO_SOBRE_PRECO_CHEIO) saida[cor.cor] = { preco: precoAtualDaCor(cor.cor), regra: "piso", anuncio: false };
    else saida[cor.cor] = { preco: alvo, regra: "nv-10" };
  }
  return Object.keys(saida).length > 0 ? saida : null;
}
