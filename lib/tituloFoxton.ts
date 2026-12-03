// Titulo da Foxton no feed do Google (03/12/2026, aprovado pelo Brunno): no jeito que o cliente
// busca - "Camiseta Masculina Foxton ..." - sem "Tshirt", "New", "26" nem o tamanho/codigo do fim
// do nome do Bling, e "Algodão Pima" nas pecas de pima ("camiseta algodao pima" ~5,4 mil buscas/mes,
// "camiseta pima" ~3,6 mil). So' no feed do Google - o nome da peca no site nao muda.
const TIPOS = /^(camiseta|camisa|cal[cç]a|casaco|polo|short|bermuda|cueca|meia|overshirt|jaqueta|sunga|regata|moletom)\b/i;

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(new RegExp("[\\u0300-\\u036f]", "g"), "").toLowerCase();
}

export function tituloFoxton(nomeLimpo: string, cor: string): string {
  let nome = nomeLimpo
    .replace(/\s+-\s+\S+$/, "") // " - XG", " - 0580"
    .replace(/\b(new|26|foxton)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  // nome todo em maiusculas no Bling ("TSHIRT TRICOT CORDA NEW 26") vira "Tshirt Tricot Corda"
  if (nome === nome.toUpperCase()) {
    nome = nome.toLowerCase().replace(/(^|\s)(\S)/g, (_m, espaco: string, letra: string) => espaco + letra.toUpperCase());
  }
  nome = nome
    .replace(/\bt-?shirt\b/gi, "Camiseta")
    .replace(/\bm\/m\b/gi, " ")
    .replace(/\bml\b/gi, "Manga Longa")
    .replace(/\bmc\b/gi, "Manga Curta")
    .replace(/\bcalca\b/gi, "Calça")
    .replace(/\s+/g, " ")
    .trim();
  if (!TIPOS.test(nome)) nome = `Camiseta ${nome}`; // "M/M Logo" -> "Logo" -> camiseta
  if (/\bpima\b/i.test(nome) && !/algod[aã]o/i.test(nome)) nome = nome.replace(/\bpima\b/i, "Algodão Pima");

  const [tipo, ...resto] = nome.split(" ");
  // "camisa polo masculina" e' como se busca; demais pelo final da palavra (calca, cueca, meia...)
  const feminina = semAcento(tipo).endsWith("a") || semAcento(tipo) === "polo";
  const restoTexto = resto.join(" ");
  const corFinal = cor && !semAcento(restoTexto).includes(semAcento(cor)) ? cor : "";
  return [tipo, feminina ? "Masculina" : "Masculino", "Foxton", restoTexto, corFinal].filter(Boolean).join(" ");
}
