// Endereco da foto quadrada (peca inteira, sem corte) usada no catalogo do Meta - 30/12/2026.
// Fica separado de lib/fotoQuadrada.ts para o feed nao carregar a biblioteca de imagem.
export const LADO_FOTO_QUADRADA = 1080;
export const ARQUIVO_DE_FOTO = /^[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/;

// "/produtos/123--preto--0.jpg" -> "<site>/api/foto-quadrada/123--preto--0.jpg". Caminho fora de
// /produtos (ou com nome fora do padrao) volta como o endereco normal da foto.
export function fotoQuadradaUrl(siteUrl: string, caminho: string): string {
  if (!caminho) return "";
  const partes = caminho.split("/");
  const arquivo = partes[partes.length - 1] ?? "";
  if (partes.length === 3 && partes[0] === "" && partes[1] === "produtos" && ARQUIVO_DE_FOTO.test(arquivo)) {
    return `${siteUrl}/api/foto-quadrada/${arquivo}`;
  }
  return `${siteUrl}${caminho}`;
}
