// 24/12/2026 (Brunno): pecas mais vistas com preco definido a mao. A regra diaria "10% abaixo da
// marca" (scripts/nv-preco-regra.ts e scripts/farm-preco-regra.ts) nao mexe nelas. Para devolver
// uma peca para a regra, tire o id daqui.
export const PRECO_MANUAL_IDS = new Set([
  "16739141982", // Vestido Marias Encanto do Rio
  "16747090175", // Vestido Cropped Jardim de Amora Longo
  "16706003910", // Macacao Adriane
  "16739170778", // Vestido Tule Sol de Coqueiro
  "16705996197", // Camisa Seda Antonia
  "16705791856", // Regata Bordada Coqueiro
  "16719489665", // Short Vicky
  "16747121566", // Calca Jeans Barrel Liza
  "16750005663", // Vestido Reto Midi
  "16747064583", // Vestido Cropped Luz do Luar
  "16706194209", // Blazer Zoe
  // 29/12/2026 (Brunno, "pode abaixar todos"): pecas vistas por 25 pessoas ou mais sem nenhuma
  // sacola, com preco baixado a mao - ver o doc do projeto pareto-estoque-x-acessos-29-12-2026.
  // O Vestido Tapete de Flor ja' tinha baixado em 26/12 e a regra da Farm desfez no dia seguinte.
  "16706044287", // Jaqueta Couro Kate (NV)
  "16706002463", // Calca Lovani Alfa (NV)
  "16706696373", // Trench Coat Maria (NV)
  "16718860103", // Macaquinho Lilian (NV)
  "16705909460", // Regata Gabriella (NV)
  "16706690516", // Trench Coat Longo Georgia (NV)
  "16706005967", // Camisa Sasha (NV)
  "16705911989", // Regata Seda Ella (NV)
  "16747847986", // Calca Jeans Andy Puidos (NV)
  "16706276567", // Vestido Longo Manga Tapete de Flor (Farm)
  "16722831461", // Biquini Correntes Liso (Farm)
  "16750055347", // Vestido Cropped Detalhe Busto (Farm)
  "16708383191", // Vestido Midi Flor Nana (Farm)
  "16705512662", // Vestido Cropped Romance E (Farm)
  "16705508163", // Vestido Tshirt Big Lenco Rio Paraiso (Farm)
  "16754636899", // Vestido Longo Ombro So Listras Nana (Farm)
  "16749305291", // Vestido Alcinha Tule Floral Maite (Farm)
  "16705788100", // Vestido Longo Ombro So (Farm)
  "16706268169", // Saia Pontas Ciana (Farm)
  "16707195388", // Vestido Longo Corselet (Farm)
  "16707610483", // Macaquinho Jardim Real E (Farm)
  "16750026934", // Vestido Longo Lenco Paraty (Farm)
  "16707606036", // Vestido Curto Manga Flor Nana (Farm)
  "16712922489" // Saia Emily E (Farm)
]);
