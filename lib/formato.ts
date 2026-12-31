import { campanhaSiteInteiroAtiva } from "@/lib/relampago";
export function formatarPreco(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// Parcelamento sem juros pra mostrar no card/pagina do produto, no padrao das lojas de moda
// (ex: "ou 5x de R$ 199,80 sem juros"). MAX_PARCELAS_SEM_JUROS e' o teto de parcelas da MOZZ -
// se um dia isso mudar (ex: acordo diferente com a adquirente), so mexer aqui.
export const MAX_PARCELAS_SEM_JUROS = 10;
// Pecas em promocao (preco riscado ou outlet/Black November) vao so' ate 5x sem juros (era 3x ate' 04/12/2026) e NAO tem
// desconto no Pix (decidido pelo Brunno em 09/11/2026). Carrinho com pelo menos uma peca em
// promocao vai ate 5x no pedido inteiro. Nao ha opcao com juros: o numero de parcelas sem juros
// e' configuracao da conta do Mercado Pago (vale pra loja toda); o site so' limita o maximo.
// 04/12/2026 (Brunno): promocao/outlet passa de 3x para 5x sem juros (ticket alto travava no pagamento).
export const MAX_PARCELAS_PROMOCAO = 5;

type ProdutoParaRegras = {
  precoOriginal?: number | null;
  outlet?: boolean | null;
  blackFriday?: boolean | null;
  relampago?: boolean | null;
  precoRegra?: boolean | null;
};

// 19/12/2026 (Brunno): o preco da regra por cor (10% abaixo do site oficial da marca) NAO conta
// como promocao - a peca segue em ate' 10x e com o desconto do Pix. So' o cupom nao soma (semCupom).
export function emPromocao(produto: ProdutoParaRegras): boolean {
  return (!!produto.precoOriginal && !produto.precoRegra) || !!produto.outlet;
}

// Cupom nao vale em promocao/outlet nem em peca que ja' esta' abaixo do preco cheio pela regra da marca.
export function semCupom(produto: ProdutoParaRegras): boolean {
  return emPromocao(produto) || (!!produto.precoRegra && !!produto.precoOriginal);
}

// 22/11/2026 (Brunno): o Pix de 10% vale em TODAS as pecas, inclusive promocao/Black. Para voltar
// a regra antiga ("exceto promocoes"), troque para false.
export const PIX_VALE_EM_PROMOCAO = true;

// 26/11/2026 (Brunno): peca com preco de Black Friday so' no Pix SEM desconto ou no cartao em 1x
// (credito ou debito). Carrinho com pelo menos uma peca da Black vai em 1x no pedido inteiro.
export const PARCELAS_BLACK_FRIDAY = 3; // 27/11 12h: Brunno liberou 3x sem juros na Black

export function entraNoDescontoPix(produto: ProdutoParaRegras): boolean {
  if (produto.blackFriday || produto.relampago) return false;
  return PIX_VALE_EM_PROMOCAO || !emPromocao(produto);
}

// 31/12/2026 (Brunno): na campanha de site inteiro o cartao vai ate' o teto normal de parcelas, com
// os juros por conta da cliente (definido no painel do Mercado Pago).
export function parcelasMaximasProduto(produto: ProdutoParaRegras): number {
  if (produto.relampago) return MAX_PARCELAS_SEM_JUROS;
  return produto.blackFriday ? PARCELAS_BLACK_FRIDAY : maxParcelas(emPromocao(produto));
}

export function parcelasMaximasCarrinho(produtos: Array<ProdutoParaRegras>): number {
  if (produtos.length === 0) return MAX_PARCELAS_SEM_JUROS;
  return Math.min(...produtos.map(parcelasMaximasProduto));
}

// 22/11/2026 (Brunno): cupom fora do site durante a Black. 02/12/2026 (Brunno): campo de cupom
// de volta no carrinho (clientes nao conseguiam usar o PRIMEIRACOMPRA). Para esconder, troque para false.
// 31/12/2026 (Brunno): "tire o cupom e informacao de primeira compra do site" - campo escondido de novo.
export const CUPOM_VISIVEL = false;

export function maxParcelas(promocao: boolean): number {
  return promocao ? MAX_PARCELAS_PROMOCAO : MAX_PARCELAS_SEM_JUROS;
}
// abaixo desse valor a parcela nao compensa: o site reduz o numero de parcelas sozinho (19/10/2026,
// pedido do Brunno: ate 10x, parcela minima de R$ 60). Definir o mesmo minimo no painel do Mercado Pago.
const VALOR_MINIMO_PARCELA = 60;

// Desconto de 10% no Pix (decidido pelo Brunno em 19/10/2026): vale so' sobre as pecas SEM
// promocao (09/11/2026 - ver emPromocao acima), nao sobre o frete, e NAO soma com cupom - quando a cliente tem cupom, vale o maior dos dois. Ver
// prepararPedido em lib/mercadopago.ts (revalidado no servidor) e app/carrinho/page.tsx.
export const PERCENTUAL_DESCONTO_PIX = 10;

export function calcularDescontoPix(subtotal: number): number {
  return Math.round(subtotal * PERCENTUAL_DESCONTO_PIX) / 100;
}

export function calcularParcelamento(
  preco: number,
  maximo: number = MAX_PARCELAS_SEM_JUROS
): { parcelas: number; valorParcela: number } | null {
  for (let parcelas = maximo; parcelas >= 2; parcelas--) {
    const valorParcela = preco / parcelas;
    if (valorParcela >= VALOR_MINIMO_PARCELA) {
      return { parcelas, valorParcela };
    }
  }
  return null;
}

export function formatarParcelamento(preco: number, maximo: number = MAX_PARCELAS_SEM_JUROS): string | null {
  // campanha de site inteiro: o site nao promete parcela sem juros (ver lib/relampago.ts)
  if (campanhaSiteInteiroAtiva()) return null;
  const parcelamento = calcularParcelamento(preco, maximo);
  if (!parcelamento) return null;
  return `ou ${parcelamento.parcelas}x de ${formatarPreco(parcelamento.valorParcela)} sem juros`;
}
