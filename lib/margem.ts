// Piso de margem do outlet (02/12/2026, decisao do Brunno): o preco de outlet nunca fica abaixo
// de custo x 1,25. O custo vem do markup medio de cada marca (preco cheio / custo):
// Animale 2,54, Foxton 2,67 e NV 2,55 (calculados do estoque em 05/09/2026), Reserva 2,4 e
// Farm 2,2 (informados pelo Brunno em 28/11/2026). Marca fora da lista nao tem piso calculado.
export const MARKUP_POR_MARCA: Record<string, number> = {
  Animale: 2.54,
  Foxton: 2.67,
  NV: 2.55,
  Reserva: 2.4,
  Farm: 2.2
};

export const FATOR_PISO_MARGEM = 1.25;

// Preco piso ja' arredondado pra cima terminando em ,90 (ex.: 182,40 -> 189,90).
// Null quando a marca nao tem markup cadastrado ou o piso nao fica abaixo do preco cheio.
export function precoPisoMargem(marca: string, precoCheio: number): number | null {
  const markup = MARKUP_POR_MARCA[marca];
  if (!markup || !(precoCheio > 0)) return null;
  const piso = (precoCheio / markup) * FATOR_PISO_MARGEM;
  const arredondado = Math.ceil((piso - 9.9) / 10) * 10 + 9.9;
  if (arredondado >= precoCheio) return null;
  return Math.round(arredondado * 100) / 100;
}

export type Colecao = "VER26" | "INV26" | "26" | "antiga";

// Colecao pelo nome das variacoes no Bling: VER26/INV26 quando o nome traz o codigo; "26" quando
// so' termina com o ano (caso da Foxton, que nao usa VER/INV no nome); "antiga" no resto.
export function colecaoPelosNomesBling(nomes: string[]): Colecao {
  if (nomes.some((n) => /\bVER ?26\b/i.test(n))) return "VER26";
  if (nomes.some((n) => /\bINV ?26\b/i.test(n))) return "INV26";
  if (nomes.some((n) => /(^|\s)26(\s|-|$)/.test(n))) return "26";
  return "antiga";
}

// Busca da peca no site oficial (paginas de busca liberadas no robots.txt de cada marca) - usada
// no painel quando nao ha' preco lido automaticamente (Animale, Foxton, Farm).
export function linkBuscaSiteOficial(marca: string, nome: string): string | null {
  const termo = encodeURIComponent(
    nome
      .replace(/\b(new|26|nv|m\/m)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase()
  );
  switch (marca) {
    case "Animale":
      return `https://www.animale.com.br/search?q=${termo}`;
    case "Foxton":
      return `https://www.foxtonbrasil.com.br/search?q=${termo}`;
    case "Farm":
      return `https://www.farmrio.com.br/search?q=${termo}`;
    case "NV":
      return `https://www.bynv.com.br/${termo}?_q=${termo}&map=ft`;
    case "Reserva":
      return `https://www.usereserva.com/${termo}?_q=${termo}&map=ft`;
    default:
      return null;
  }
}
