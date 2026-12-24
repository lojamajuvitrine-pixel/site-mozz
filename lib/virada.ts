// Branco para a virada (24/12/2026, Brunno aprovou as pecas e os precos): 8 pecas brancas com preco
// de campanha ate' 30/12 23h59, so' na cor branca. As outras cores da peca seguem com o preco delas.
// O preco e' calculado na hora (lib/produtos.ts, aplicarVirada) e volta sozinho no fim, sem gravar
// nada no Supabase nem no Bling.
export const VIRADA_INICIO = "2026-12-24T13:00:00-03:00";
export const VIRADA_FIM = "2026-12-30T23:59:59-03:00";

export function viradaAtiva(agora: Date = new Date()): boolean {
  const t = agora.getTime();
  return t >= Date.parse(VIRADA_INICIO) && t <= Date.parse(VIRADA_FIM);
}

// id do anuncio principal -> cor como esta' no cadastro -> preco
export const VIRADA_PRECOS: Record<string, { cor: string; preco: number }> = {
  "16706005967": { cor: "Branco", preco: 389 }, // Camisa Sasha (NV)
  "16705975999": { cor: "Branco", preco: 709 }, // Body Tricot Vilma (NV)
  "16706262739": { cor: "0003", preco: 789 }, // Camisa Cambraia de Linho Color, off white (Animale)
  "16706256432": { cor: "5457", preco: 1589 }, // Macaquinho Alfaiataria Cosmos, branco nata (Animale)
  "16707365547": { cor: "Branco", preco: 239 }, // Tshirt Pima Flex Fit (Foxton)
  "16708217854": { cor: "Branco", preco: 189 }, // Tshirt Interlock New (Foxton)
  "16714545399": { cor: "Branco", preco: 479 }, // Camisa Ml Linho Estival (Foxton)
  "16623371404": { cor: "Off White", preco: 409 } // Tshirt Tricot Corda New (Foxton)
};
