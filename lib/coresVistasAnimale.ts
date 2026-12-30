// Cor das pecas da Animale que vem do Bling sem nome de cor (so' codigo de estampa ou "Unico").
// 29/12/2026, aprovado pelo Brunno: o Google exige o campo "cor" para roupa anunciada no Brasil e
// 46 cores iam vazias. As cores abaixo foram vistas nas fotos do site (em 10 delas batem com o
// endereco da peca no site da Animale). Lista para conferir e corrigir: planilha "Animale: titulos
// novos para o Google", aba "Cor para o Google".
// - campo: vai no campo "color" do feed (estampada leva ate' duas cores, com barra);
// - titulo: cor que entra no titulo ("" = o nome ja' diz a estampa, nao acrescenta).
// Chave: "id do produto|cor do cadastro normalizada" (o mesmo pedaco do id da variacao no feed).
// So' vale para o feed do Google. As duas bolsas termicas (16711797220 e 16711792124) ficaram de
// fora: as fotos delas estao trocadas uma com a outra.
export const COR_VISTA_ANIMALE: Record<string, { campo: string; titulo: string }> = {
  "16705645369|57558": { campo: "Preto/Branco", titulo: "Preto/Branco" }, // Bata Raglan Babados Estampada Feminina
  "16638507527|55911": { campo: "Preto/Azul", titulo: "Preto/Azul" }, // Bata Textura Drops Feminina
  "16708926338|27170": { campo: "Bege/Marrom", titulo: "" }, // Batinha de Voil Onça Manchas Feminina
  "16705643931|unico": { campo: "Marrom", titulo: "Marrom" }, // Blusa de Tricot com Decote Costas Vazado x Feminina
  "16638499701|55893": { campo: "Marrom/Bege", titulo: "" }, // Body Tule Decote Onca Feminino
  "16470815057|unico": { campo: "Caramelo/Preto", titulo: "" }, // Calça Bomber Cós de Elástico de Viscose Estampada Est Onca Urbe Color Feminina
  "16711804562|57580": { campo: "Terracota", titulo: "Terracota" }, // Calça Cargo Estampada Feminina
  "16705450592|unico": { campo: "Jeans Escuro", titulo: "" }, // Calça Jeans Dark Folga Bolso Feminina
  "16706474781|57567": { campo: "Preto/Branco", titulo: "Preto/Branco" }, // Calça Lenço Listras Pb Feminina
  "16706480422|0001": { campo: "Vinho", titulo: "Vinho" }, // Calça Tricot Estampa Folhagem Feminina
  "16712908447|1194": { campo: "Verde/Branco", titulo: "Verde" }, // Calça Voil de Algodão Aladim Listrada Feminina
  "16546483718|unico": { campo: "Preto", titulo: "Preto" }, // Calça de Couro Italiano Five Pocket Feminina
  "16706262739|01016": { campo: "Verde", titulo: "Verde" }, // Camisa Cambraia de Linho Color Feminina
  "16713843306|57560": { campo: "Marrom/Bege", titulo: "Marrom" }, // Camisa de Chiffon com Micro Babados Estampada Feminina
  "16710524791|unico": { campo: "Marrom", titulo: "Marrom" }, // Cardigan Tricot Bordado Gola v Feminino
  "16630948963|55906": { campo: "Preto/Bege", titulo: "Preto/Bege" }, // Chemise Pied Poule Localizada Feminino
  "16712953745|unico": { campo: "Rosa/Roxo", titulo: "" }, // Esteira de Praia Floral Feminina
  "16710508678|unico": { campo: "Caramelo/Preto", titulo: "" }, // Garrafa Onça Clássica Color 750 ml
  "16553554031|unico": { campo: "Branco", titulo: "Branco" }, // Jaqueta de Sarja Detalhe Costas Feminina
  "16707245013|1239": { campo: "Roxo", titulo: "Roxo" }, // Kaftan de Voil Listrada Feminino
  "16658774141|unico": { campo: "Preto", titulo: "Preto" }, // Macacão de Couro Alfaiataria Clássico Feminino
  "16461888775|unico": { campo: "Marrom", titulo: "Marrom" }, // Mini Saia de Lã com Cós Feminina
  "16708479326|unico": { campo: "Marrom/Bege", titulo: "" }, // Necessaire Liberty Seeds
  "16708403562|unico": { campo: "Caramelo/Preto", titulo: "" }, // Necessaire Pequena Leopard Color
  "16708914859|unico": { campo: "Marrom/Dourado", titulo: "" }, // Pulseira Mix Madeira e Metal Feminina
  "16705642481|unico": { campo: "Vinho", titulo: "Vinho" }, // Regata Intimates Renda Feminina
  "16705648373|1100": { campo: "Prata", titulo: "Prata" }, // Regata de Tricot Lurex Prata Decote V Feminina
  "16718906593|0001": { campo: "Branco", titulo: "Branco" }, // Saia Cargo de Algodão Feminina
  "16708459789|58229": { campo: "Marrom", titulo: "" }, // Saia Enviesada Geo Flow Bronze Feminina
  "16644362339|unico": { campo: "Marrom/Verde", titulo: "" }, // Saia Longa Fig Fly Feminina
  "16705929043|57558": { campo: "Preto/Branco", titulo: "Preto/Branco" }, // Saia Longa Pala Lastex Estampada Feminina
  "16573796130|unico": { campo: "Off White/Bege", titulo: "Off White" }, // Saia Midi Fig Sketch Feminina
  "16706296552|unico": { campo: "Caramelo", titulo: "Caramelo" }, // Shopping Bag de Camurça Listras Feminino
  "16747345864|unico": { campo: "Azul Marinho", titulo: "Azul Marinho" }, // Shortinho Pesponto Deep Blue Feminino
  "16712910395|58229": { campo: "Marrom/Preto", titulo: "" }, // Top Cachecouer Geo Flow Bronze Feminino
  "16638396665|5689": { campo: "Terracota", titulo: "Terracota" }, // Vestido Devoil de Algodão Midi Top Faixa Listrado Feminino
  "16706502586|58040": { campo: "Marrom/Bege", titulo: "Marrom" }, // Vestido Listrado com Lurex Decote V Gola Feminino
  "16706285847|57538": { campo: "Coral/Rosa", titulo: "Coral" }, // Vestido Longo Frente Única Estampado Feminino
  "16629064401|55893": { campo: "Caramelo/Marrom", titulo: "" }, // Vestido Longo Nesga Onça Classic Feminino
  "16638474948|54228": { campo: "Laranja/Bege", titulo: "Laranja" }, // Vestido Midi Liberty Skin Feminino
  "16705626796|57770": { campo: "Off White/Verde", titulo: "Off White" }, // Vestido Slip Floral Botanico Feminino
  "16649330755|unico": { campo: "Bege/Marrom", titulo: "" }, // Vestido Tule Midi Onça Feminino
  "16628454103|55860": { campo: "Amarelo", titulo: "Amarelo" }, // Vestido de Chiffon Midi Estampado Uma Manga Só Feminino
  "16706472169|unico": { campo: "Marrom/Azul", titulo: "Marrom/Azul" }, // Vestido de Tricot Midi Listra Bicolor com Lurex Feminino
  // 30/12/2026 (sim do Brunno): pecas que ganharam foto oficial em 29/12
  "16707347871|unico": { campo: "Verde", titulo: "Verde" }, // Jaqueta de Couro Ampla Costas Recortes
  "16712896045|unico": { campo: "Vermelho", titulo: "Vermelho" }, // Vestido Longo Bia
  "16708070192|57580": { campo: "Terracota/Laranja", titulo: "Terracota" }, // Bata Babado Estampada
  "16712889699|unico": { campo: "Vermelho", titulo: "Vermelho" }, // Cinto de Couro Minibold Laser
  "16707319145|unico": { campo: "Rosa/Roxo", titulo: "" }, // Garrafa Zebrado Terroso
  "16638745848|55753": { campo: "Amarelo/Rosa", titulo: "" }, // Vestido de Georgette Midi Estampada Busto Franzido
  "16638623077|56757": { campo: "Off White/Preto", titulo: "" }, // Short Clochard Onça Abby Cru
  "16712890458|1194": { campo: "Verde/Branco", titulo: "Verde" } // Vestido Voil de Algodão Curto Listrado
};
