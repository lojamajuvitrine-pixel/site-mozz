// Textos e enderecos das avaliacoes que tambem servem ao navegador (sem nada de servidor).
// Textos aprovados pelo Brunno em 30/12/2026.
export const TOKEN_EXEMPLO = "exemplo";

// Avaliar a loja no Google (perfil "Mozz", Av. Cel. Rogerio Borba, 480 - Reserva-PR). O botao
// aparece para TODO MUNDO que avalia, qualquer que seja a nota: escolher so' quem gostou vai
// contra as regras do Google.
export const LINK_AVALIAR_NO_GOOGLE = "https://search.google.com/local/writereview?placeid=ChIJi2e2i40T6ZQRYBAmmR4RVRw";

export function notaPorExtenso(media: number): string {
  return media.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
