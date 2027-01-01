// 01/01/2027 (Brunno aprovou 13h39): "Leve 3 peças Reserva e ganhe mais 15%". Com 3 ou mais pecas
// Reserva na sacola (qualquer modelo), cada uma sai 15% abaixo do preco do sale, sem centavos
// (arredonda para baixo por unidade: 119 -> 101, 139 -> 118, 99 -> 84; as tres = 303).
// A MESMA funcao vale na sacola (lib/cart-context.tsx) e na cobranca (lib/mercadopago.ts, usada
// pelo Pix, pelo Mercado Pago e pela InfinitePay). Sai sozinha com o sale (RELAMPAGO_FIM).
import type { Produto } from "@/lib/produtos";
import { campanhaSiteInteiroAtiva } from "@/lib/relampago";

export const LEVE3_MINIMO = 3;
export const LEVE3_PERCENTUAL = 15;
// 01/01/2027, 16h14 (Brunno): a Foxton entrou. As duas marcas somam juntas para chegar a 3.
const LEVE3_MARCAS = new Set<string>(["Reserva", "Foxton"]);

export function participaLeve3(produto: Pick<Produto, "marca">): boolean {
  return campanhaSiteInteiroAtiva() && LEVE3_MARCAS.has(produto.marca);
}

export function precoLeve3(preco: number): number {
  return Math.floor((preco * (100 - LEVE3_PERCENTUAL)) / 100);
}

// linhas = pecas do pedido. Devolve o produto com o preco da oferta quando ela vale.
export function aplicarLeve3<T>(
  linhas: T[],
  ler: (linha: T) => { produto: Produto; quantidade: number },
  trocar: (linha: T, produto: Produto) => T
): { linhas: T[]; pecas: number; economia: number } {
  let pecas = 0;
  for (const linha of linhas) {
    const { produto, quantidade } = ler(linha);
    if (participaLeve3(produto)) pecas += quantidade;
  }
  if (pecas < LEVE3_MINIMO) return { linhas, pecas, economia: 0 };
  let economia = 0;
  const novas = linhas.map((linha) => {
    const { produto, quantidade } = ler(linha);
    if (!participaLeve3(produto)) return linha;
    const preco = precoLeve3(produto.preco);
    economia += (produto.preco - preco) * quantidade;
    return trocar(linha, { ...produto, preco });
  });
  return { linhas: novas, pecas, economia: Math.round(economia * 100) / 100 };
}
