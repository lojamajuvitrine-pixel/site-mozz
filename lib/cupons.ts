// Cupons de desconto ativos na loja. Como o site ainda nao tem painel admin pra cupom, esse
// arquivo E' o "painel" - pra criar, editar ou desativar um cupom, peca pro Claude mexer aqui
// (ou edite direto, se preferir) e publique. Formato de cada cupom:
// - codigo: como o cliente digita no carrinho (nao diferencia maiuscula/minuscula)
// - tipo: "percentual" (ex: valor 10 = 10% de desconto) ou "fixo" (valor em R$ de desconto)
// - valor: numero (percentual de 0 a 100, ou reais, conforme o tipo)
// - validoAte: data limite opcional no formato "AAAA-MM-DD" - depois dela o cupom para de
//   funcionar sozinho, sem precisar lembrar de desativar na mao
// - pedidoMinimo: valor minimo do carrinho (em R$) pra poder usar o cupom (opcional)
// - usoUnicoPorCpf: true = cada CPF so' consegue usar ESSE cupom uma vez, mesmo em navegador
//   ou conta diferente - e' o que faz um cupom ser "de primeira compra" na pratica (pedido do
//   Brunno em 30/08/2026). Fica registrado na tabela cupons_usados do Supabase (ver
//   lib/cupom.ts) no momento em que o PAGAMENTO e' aprovado de verdade (nao so' quando o
//   cliente aplica o cupom no carrinho) - carrinho abandonado ou pagamento recusado nao
//   "gasta" o uso. Omitir ou false = cupom pode ser usado quantas vezes quiser, por qualquer
//   pessoa (cupom de promocao comum).
// - ativo: liga/desliga o cupom sem precisar apagar a linha
export type Cupom = {
  codigo: string;
  tipo: "percentual" | "fixo";
  valor: number;
  validoAte?: string;
  pedidoMinimo?: number;
  usoUnicoPorCpf?: boolean;
  // true = vale tambem em pecas com promocao/Black (28/11/2026). Padrao: nao vale - o cupom so'
  // desconta as pecas sem promocao. Usar so' em cupom pontual, com validoAte curto.
  valeEmPromocao?: boolean;
  ativo: boolean;
};

export const CUPONS: Cupom[] = [
  // Cupom de primeira compra - criado em 30/08/2026 com 10%; subiu pra 15% em 19/10/2026
  // (decisao do Brunno, igual ao da OQVestir). usoUnicoPorCpf faz cada CPF conseguir usar so'
  // uma vez (na pratica, "valido so' na primeira compra"). Sem pedidoMinimo nem validoAte.
  // Nao soma com o desconto do Pix: vale o maior dos dois (ver prepararPedido).
  { codigo: "PRIMEIRACOMPRA", tipo: "percentual", valor: 15, usoUnicoPorCpf: true, ativo: true },

  // 28/11/2026 (Brunno): 5% pontual pra uma cliente fechar pelo site duas pecas da Black.
  // Vale em peca da Black, uma vez por CPF, so' ate 29/11.
  { codigo: "MOZZANA5", tipo: "percentual", valor: 5, usoUnicoPorCpf: true, validoAte: "2026-11-29", valeEmPromocao: true, ativo: true },

  // 13/12/2026 (Brunno): 15% pra Juline. Uma vez por CPF; vale tambem em peca em promocao (pedido do Brunno).
  { codigo: "JULINE15", tipo: "percentual", valor: 15, usoUnicoPorCpf: true, valeEmPromocao: true, ativo: true },

  // 14/12/2026 (Brunno): 25% pros amigos Glauco e Fabio. Uma vez por CPF; vale tambem em peca em promocao.
  { codigo: "GLAUCO25", tipo: "percentual", valor: 25, usoUnicoPorCpf: true, valeEmPromocao: true, ativo: true },
  { codigo: "FABIO25", tipo: "percentual", valor: 25, usoUnicoPorCpf: true, valeEmPromocao: true, ativo: true },

  // 29/12/2026 (Brunno): cliente Erica, Vestido Reto Midi de R$ 249 sai por R$ 201,69 (10% do Pix
  // + 10% extra). Como cupom NAO soma com o Pix (vale o maior), o cupom e' fixo em R$ 47,31, que
  // e' o desconto total combinado. Uma vez por CPF, ate' 31/12.
  { codigo: "ERICA10", tipo: "fixo", valor: 47.31, usoUnicoPorCpf: true, validoAte: "2026-12-31", valeEmPromocao: true, ativo: true }

  // exemplo de cupom de promocao comum (desativado) - qualquer pessoa pode usar, quantas
  // vezes quiser, enquanto estiver ativo:
  // { codigo: "VERAO10", tipo: "percentual", valor: 10, ativo: true }
];
