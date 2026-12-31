// Preco por COR (19/12/2026, regra de preco da marca - ver lib/regraPrecoMarca.ts e
// scripts/nv-preco-regra.ts). Modulo sem dependencia de servidor, para servir a pagina da peca,
// a sacola, o pagamento e os feeds, e para poder ser testado sozinho.
import type { PrecoDaCor, Produto } from "@/lib/produtos";

function chaveDaCor(cor: string): string {
  return cor
    .normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .trim()
    .toLowerCase();
}

// Preco por cor (19/12/2026, regra de preco da marca - ver scripts/nv-preco-regra.ts). Recebe o
// produto ja' com o preco normal dele e o mapa "cor -> preco" de produtos_site.preco_por_cor.
// Devolve o produto com: precoPorCor preenchido para TODAS as cores (a cor sem regra fica com o
// preco normal), "preco" = menor preco entre as cores com estoque, e precoAPartirDe quando elas
// diferem. precoCheio e' o preco do Bling, usado como o "de" riscado quando a cor esta' abaixo.
export function aplicarPrecoPorCor(
  produto: Produto,
  precoCheio: number,
  mapa: Record<string, { preco: number; regra?: string; anuncio?: boolean; outlet?: boolean }> | null | undefined
): Produto {
  if (!mapa) return produto;
  const porChave = new Map(Object.entries(mapa).map(([cor, v]) => [chaveDaCor(cor), v] as const));
  const cores = produto.cores ?? [];
  const precoPorCor: Record<string, PrecoDaCor> = {};
  let algumaDaRegra = false;
  for (const cor of cores) {
    const daRegra = porChave.get(chaveDaCor(cor.cor));
    if (daRegra && daRegra.preco > 0) {
      algumaDaRegra = true;
      precoPorCor[cor.cor] = {
        preco: daRegra.preco,
        precoOriginal: daRegra.preco < precoCheio ? precoCheio : undefined,
        anuncio: daRegra.anuncio,
        regra: daRegra.regra,
        outlet: daRegra.outlet
      };
    } else {
      precoPorCor[cor.cor] = { preco: produto.preco, precoOriginal: produto.precoOriginal };
    }
  }
  if (!algumaDaRegra) return produto;
  const comEstoque = cores.filter((c) => (c.tamanhosDisponiveis ?? c.tamanhos ?? []).length > 0);
  const precos = (comEstoque.length > 0 ? comEstoque : cores).map((c) => precoPorCor[c.cor].preco);
  const menor = Math.min(...precos);
  return {
    ...produto,
    preco: menor,
    precoOriginal: menor < precoCheio ? precoCheio : undefined,
    precoRegra: true,
    precoAPartirDe: new Set(precos).size > 1,
    precoPorCor
  };
}

// O produto com o preco DAQUELA cor (pagina da peca, sacola, pagamento e anuncio). Produto sem
// preco por cor volta igual. Usar sempre que a cor ja' foi escolhida - nunca cobrar por
// produto.preco direto, que em produto com preco por cor e' so' o "a partir de".
export function produtoNaCor<T extends Produto>(produto: T, cor: string): T {
  if (!produto.precoPorCor) return produto;
  const chave = chaveDaCor(cor);
  const entrada = Object.entries(produto.precoPorCor).find(([nome]) => chaveDaCor(nome) === chave)?.[1];
  if (!entrada) return produto;
  // Outlet por cor (19/12/2026): a peca da regra so' fica no Outlet por causa da cor marcada como
  // outlet pela regra (preco bem abaixo do cheio: "piso" da NV, liquidacao seguida na Farm). As
  // outras cores dela - preco cheio ou 10% abaixo da marca - nao sao outlet: seguem em ate' 10x
  // e, no preco cheio, com cupom.
  const outletNaCor = !!produto.outlet && (entrada.outlet === true || entrada.regra === "piso") && !!entrada.precoOriginal;
  // 31/12/2026: em campanha de site inteiro (lib/relampago.ts) so' a cor que recebeu o preco da
  // campanha fica "relampago" (sem o Pix extra); a cor que ja' estava mais barata segue igual.
  const relampagoNaCor = produto.relampago ? entrada.regra === "relampago" : produto.relampago;
  return { ...produto, preco: entrada.preco, precoOriginal: entrada.precoOriginal, precoAPartirDe: false, outlet: outletNaCor, relampago: relampagoNaCor };
}

// false quando a regra de preco tirou aquela cor do anuncio pago (preco oficial abaixo do piso).
export function anuncioLiberadoNaCor(produto: Produto, cor: string): boolean {
  if (!produto.precoPorCor) return true;
  const chave = chaveDaCor(cor);
  const entrada = Object.entries(produto.precoPorCor).find(([nome]) => chaveDaCor(nome) === chave)?.[1];
  return entrada?.anuncio !== false;
}
