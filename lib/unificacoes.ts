// Unificacao manual de anuncios (16/10/2026, pedido do Brunno): pecas que no Bling estao em
// cadastros DIFERENTES (ex: cadastro antigo com variacoes + cadastro novo VER26 por cor), mas
// que no site devem aparecer como UM anuncio so', com todas as cores juntas. Nada muda no
// Bling - a juncao acontece so' na hora de montar o catalogo do site (ver aplicarUnificacoes
// em lib/produtos.ts). O sync continua gravando cada cadastro separado em data/produtos.json,
// e o estoque de cada um continua sendo atualizado normalmente.
//
// Como funciona:
// - "principal": o anuncio que fica no ar (nome, preco, descricao e fotos dele).
// - "absorver": os outros cadastros que somem como anuncio proprio e viram cores extras do
//   principal. So' entram as cores que tem estoque (cor esgotada do cadastro absorvido nao
//   aparece). Se a cor tiver o mesmo nome de uma cor do principal, os tamanhos se juntam.
// - "nomeCor": troca o nome da cor vinda do cadastro absorvido (ex: "Único" -> "Marrom").
// - "semFotos": ignora as fotos do cadastro absorvido (use quando as fotos dele estao erradas,
//   ex: as mesmas fotos repetidas em todas as cores). A cor aparece com o aviso "foto do
//   produto" ate' ter foto certa.
// O pedido no Bling continua saindo pro produto certo: cada cor/tamanho absorvido guarda o id
// do cadastro de origem (ver resolverProdutoIdBling em lib/produtos.ts).
export type Unificacao = {
  principal: string;
  absorver: { id: string; nomeCor?: Record<string, string>; semFotos?: boolean }[];
};

export const UNIFICACOES: Unificacao[] = [
  // T-shirt Tricot Basica Gola Alta Color (Animale) - cadastro novo VER26 (principal) + o
  // cadastro antigo com variacoes (fotos repetidas da marrom em todas as cores) + a "MARROM"
  // avulsa.
  {
    principal: "16713909215",
    absorver: [
      {
        id: "16628498405",
        semFotos: true,
        nomeCor: {
          PRETO: "Preto",
          "MARROM DRIES": "Marrom Dries",
          "LARANJA VELUDO": "Laranja Veludo",
          "BEGE SISAL": "Bege Sisal"
        }
      },
      { id: "16648766235", nomeCor: { "Único": "Marrom" } }
    ]
  },
  // Foxton (10/12/2026, pedido do Brunno): os cadastros "26" do Bling (sem foto, com quase todo o
  // estoque) entram no anuncio antigo da mesma peca, que tem foto. Lista conferida na planilha
  // "Foxton x site oficial", aba "Juntar cadastros".
  { principal: "16708247854", absorver: [{ id: "16623366793" }] }, // M/M Logo
  { principal: "16442954738", absorver: [{ id: "16623368339" }, { id: "16707359085" }] }, // Tshirt Suedine Pima Classic
  { principal: "16707365547", absorver: [{ id: "16623404976" }, { id: "16442957822" }] }, // Tshirt Pima Flex Fit
  { principal: "16442956282", absorver: [{ id: "16623369228" }] }, // Calca Casual Pier
  { principal: "16708076724", absorver: [{ id: "16623413722" }] }, // Meia Invisivel
  { principal: "16708078298", absorver: [{ id: "16623407384" }] }, // Cueca Pima
  { principal: "16442953706", absorver: [{ id: "16707353061" }] }, // Tshirt Malha Pima
  { principal: "16449070889", absorver: [{ id: "16707862042" }] }, // Short Puro Linho Pier
  { principal: "16449069138", absorver: [{ id: "16706316503" }] }, // Short Casual Pier
  { principal: "16718845179", absorver: [{ id: "16710114853", nomeCor: { "Único": "0580" } }] }, // Camisa MC Linho Estival
  { principal: "16457370436", absorver: [{ id: "16623362668" }, { id: "16623372149" }] }, // Casaco Tricot Cotton Cashmere
  { principal: "16708217854", absorver: [{ id: "16623360659" }] }, // Tshirt Interlock New (ainda sem foto)
  { principal: "16708154143", absorver: [{ id: "16623357726" }] } // Polo Piquet Basica Rio (ainda sem foto)
];

// id de um cadastro absorvido -> id do anuncio principal (pra link antigo, carrinho antigo e
// anuncio que ainda aponte pro id velho continuarem funcionando).
export function idPrincipalUnificado(id: string): string | null {
  const regra = UNIFICACOES.find((u) => u.absorver.some((a) => a.id === id));
  return regra ? regra.principal : null;
}
