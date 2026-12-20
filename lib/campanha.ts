import { campanhaBlackFridayNoAr, freteGratisSuspensoNaBlack } from "./blackFridayDatas";

// Campanha Black November 2026 (pedido do Brunno em 05/11/2026): durante novembro a vitrine de
// outlet vira "Black November" - menu, pagina propria (/black-november) e banner na home. As
// pecas sao as mesmas marcadas como "outlet" no painel /admin/produtos, com o preco especial de
// cada uma. Depois da data abaixo tudo volta sozinho a se chamar "Outlet" (menu, /outlet e o
// banner some), sem precisar subir codigo de novo.
// 20/11/2026: Brunno encerrou a Black November antes da hora pra trabalhar so' com a Black
// Friday. A data abaixo ficou no passado, entao banner, pagina e nome no menu ja' voltaram ao
// "Outlet". As pecas de outlet seguem com o preco especial.
export const BLACK_NOVEMBER_FIM = "2026-11-20T12:40:00-03:00";

// A regra de frete das pecas promocionais (gratis so' acima de R$ 2.000) continua ate' 30/11,
// mesmo com a Black November encerrada - as pecas continuam com desconto fundo.
export const REGRA_FRETE_PROMOCIONAL_FIM = "2026-11-30T23:59:59-03:00";

export function regraFretePromocionalAtiva(agora: Date = new Date()): boolean {
  return agora.getTime() <= Date.parse(REGRA_FRETE_PROMOCIONAL_FIM);
}

// Natal 2026 (textos aprovados pelo Brunno em 03/12/2026): banner na home ate' 25/12 23h59.
// Sem linha de "compre ate'" (Brunno pediu pra tirar) - so' a troca estendida.
export const NATAL_FIM = "2026-12-25T23:59:59-03:00";
export const NATAL_TROCA_ATE = "15/01";

export function natalAtivo(agora: Date = new Date()): boolean {
  return agora.getTime() <= Date.parse(NATAL_FIM);
}

// Linha curta do Natal (banner e pagina Presentes).
export function avisoNatal(): string {
  return `Presentes com troca até ${NATAL_TROCA_ATE}`;
}

// Reveillon 2026 (aprovado pelo Brunno em 20/12/2026): banner "Branco para a virada", pagina
// /reveillon (pecas brancas e de festa, Para ela e Para ele) e item no menu, de 20/12 ate' 30/12 (Brunno pediu para subir no mesmo dia).
// Tudo sai sozinho depois do fim.
export const REVEILLON_INICIO = "2026-12-20T00:00:00-03:00";
export const REVEILLON_FIM = "2026-12-30T23:59:59-03:00";

export function reveillonAtivo(agora: Date = new Date()): boolean {
  const t = agora.getTime();
  return t >= Date.parse(REVEILLON_INICIO) && t <= Date.parse(REVEILLON_FIM);
}

export function blackNovemberAtiva(agora: Date = new Date()): boolean {
  return agora.getTime() <= Date.parse(BLACK_NOVEMBER_FIM);
}

// Nome da vitrine pra usar em texto corrido ("pecas da Black November" / "pecas do outlet").
export function nomeVitrinePromocional(): string {
  return blackNovemberAtiva() ? "da Black November" : "do outlet";
}

export function rotuloMenuVitrine(): string {
  if (campanhaBlackFridayNoAr()) return "Black Friday";
  // 29/11/2026 (Brunno): depois da Black o item do menu se chama "Sale" (leva pro /outlet)
  return blackNovemberAtiva() ? "Black November" : "Sale";
}

// Ate' 30/11 o item do menu vira "Black Friday" e leva pra /black-friday (contagem + cadastro
// antes da abertura, vitrine depois). Depois volta sozinho a ser "Outlet".
export function caminhoVitrinePromocional(): string {
  if (campanhaBlackFridayNoAr()) return "/black-friday";
  return blackNovemberAtiva() ? "/black-november" : "/outlet";
}

export function menuEhBlackFriday(): boolean {
  return campanhaBlackFridayNoAr();
}

// Frete gratis na Black November (decisao do Brunno em 05/11/2026): carrinho com pelo menos uma
// peca da Black November so' ganha frete gratis acima de R$ 2.000 - as pecas ja' estao com
// desconto fundo e o frete comia a margem. Carrinho so' com pecas normais segue o valor do
// painel (/admin/produtos). Usado no servidor (lib/mercadopago.ts), no carrinho e na pagina do
// produto, pra todos mostrarem e cobrarem a mesma regra.
export const FRETE_GRATIS_BLACK_NOVEMBER = 2000;

export function limiarFreteGratis(limiarBase: number | null, temPecaPromocional: boolean): number | null {
  if (limiarBase === null) return null;
  if (freteGratisSuspensoNaBlack()) return null;
  return temPecaPromocional && regraFretePromocionalAtiva() ? Math.max(limiarBase, FRETE_GRATIS_BLACK_NOVEMBER) : limiarBase;
}

// Promocao Foxton de verao (aprovada pelo Brunno em 11/12/2026): 30% off nas pecas Foxton da
// colecao de verao (cadastradas no Bling a partir do id 16700000000 - VER26), menos cueca e
// meia, de 12/12 ate' 24/12 23h59. O preco e' calculado na hora (lib/produtos.ts,
// aplicarPromoFoxton), entao vale no site, no carrinho/pagamento e nos feeds do Google e da
// Meta, e volta sozinho ao preco normal depois do fim - sem gravar nada no Supabase nem no
// Bling. O ajuste diario "Foxton 10% abaixo do site oficial" (scripts/foxton-preco-10.ts)
// continua rodando; durante a promocao vale sempre o menor preco.
export const PROMO_FOXTON_INICIO = "2026-12-11T00:00:00-03:00";
export const PROMO_FOXTON_FIM = "2026-12-24T23:59:59-03:00";
export const PROMO_FOXTON_PERCENTUAL = 30;

export function promoFoxtonAtiva(agora: Date = new Date()): boolean {
  const t = agora.getTime();
  return t >= Date.parse(PROMO_FOXTON_INICIO) && t <= Date.parse(PROMO_FOXTON_FIM);
}

export function entraNaPromoFoxton(produto: { id: string; marca: string; nome: string }): boolean {
  // 15/12/2026 (Brunno): a promocao vale para TODAS as pecas Foxton, de qualquer colecao
  // (antes era so' VER26, id >= 16700000000, sem cueca e meia).
  return produto.marca === "Foxton";
}

// 15/12/2026 (Brunno): 40% nas camisetas M/M Logo e Suedine Pima Classic (ids do Bling do
// anuncio principal e dos cadastros juntados nele - ver lib/unificacoes.ts). O resto da
// Foxton segue com PROMO_FOXTON_PERCENTUAL.
export const PROMO_FOXTON_PERCENTUAL_MAIOR = 40;
export const PROMO_FOXTON_IDS_PERCENTUAL_MAIOR = new Set([
  "16708247854", // M/M Logo
  "16623366793", // TSHIRT M/M LOGO 26 (juntado na M/M Logo)
  "16442954738", // Tshirt Suedine Pima Classic
  "16623368339", // TSHIRT SUEDINE PIMA CLASSIC 26 (juntado)
  "16707359085" // Tshirt Suedine Pima Classic (juntado)
]);

export function percentualPromoFoxton(produtoId: string): number {
  return PROMO_FOXTON_IDS_PERCENTUAL_MAIOR.has(produtoId) ? PROMO_FOXTON_PERCENTUAL_MAIOR : PROMO_FOXTON_PERCENTUAL;
}

// X% abaixo do preco cheio, terminando em ,90 para baixo (ex.: 30% de 348 -> 242,90).
export function precoPromoFoxton(precoCheio: number, percentual: number = PROMO_FOXTON_PERCENTUAL): number {
  const alvo = precoCheio * (1 - percentual / 100);
  return Math.round((Math.floor(alvo - 0.9) + 0.9) * 100) / 100;
}
