// Joias da Esmebras vendidas no site (01/01/2027, pedido do Brunno). Preco sob consulta: o valor
// depende da cotacao do ouro no dia, entao estas pecas NAO passam pela sacola, pelo Bling nem pelos
// feeds do Google/Meta - a cliente cota pelo WhatsApp. Dados do Catalogo de Natal Esmebras 2026.
// Fora da lista de proposito: os brincos com esmeralda da pagina 31 do catalogo (referencia e peso
// repetidos de outra peca). Teor do ouro, medidas, certificado e garantia ainda nao informados.
export type Joia = {
  slug: string;
  ref: string;
  nome: string;
  tipo: string;
  ouro: string;
  peso: string;
  total: string;
  pedras: [string, string][];
  filtro: string[];
  lapidacao: string;
  frase: string;
  texto: string;
  conjunto: string;
  fotos: string[];
  fundoBranco: boolean;
};

export const TIPOS_JOIA = ["Anéis e alianças", "Brincos", "Colares e pingentes", "Pulseiras e tornozeleiras"];
export const PEDRAS_JOIA = ["Brilhante", "Esmeralda", "Safira", "Ametista", "Tanzanita", "Turmalina", "Citrino", "Peridoto"];

export const JOIAS: Joia[] = [
  {"slug": "colar-de-safiras-e-brilhantes-5538", "ref": "5538", "nome": "Colar de safiras e brilhantes", "tipo": "Colares e pingentes", "ouro": "Ouro branco", "peso": "26,70 g", "total": "23,11 ct", "pedras": [["Safiras", "15,11 ct"], ["Brilhantes", "8,00 ct"]], "filtro": ["Brilhante", "Safira"], "lapidacao": "Safiras redondas; flores de brilhantes redondos", "frase": "Mais de 23 quilates de safiras e brilhantes.", "texto": "Safiras azuis e pequenas flores de brilhantes se alternam em toda a volta do pescoço. São 15,11 quilates de safiras e 8,00 de brilhantes, em 26,70 g de ouro branco.", "conjunto": "riviera", "fotos": ["/joias/img/colar-de-safiras-e-brilhantes-5538-1.webp", "/joias/img/colar-de-safiras-e-brilhantes-5538-2.webp"], "fundoBranco": false},
  {"slug": "anel-gota-de-esmeralda-2983", "ref": "2983", "nome": "Anel gota de esmeralda", "tipo": "Anéis e alianças", "ouro": "Ouro amarelo", "peso": "2,39 g", "total": "1,87 ct", "pedras": [["Esmeralda", "1,87 ct"]], "filtro": ["Esmeralda"], "lapidacao": "Esmeralda em gota, em moldura de ouro", "frase": "Uma única esmeralda em gota, em ouro liso.", "texto": "Uma esmeralda em gota de 1,87 quilate, em moldura lisa de ouro amarelo sobre aro fino. A moldura contorna a pedra inteira e protege a borda.", "conjunto": "esmeralda", "fotos": ["/joias/img/anel-gota-de-esmeralda-2983-1.webp", "/joias/img/anel-gota-de-esmeralda-2983-2.webp"], "fundoBranco": true},
  {"slug": "pulseira-de-esmeraldas-ovais-5385", "ref": "5385", "nome": "Pulseira de esmeraldas ovais", "tipo": "Pulseiras e tornozeleiras", "ouro": "Ouro branco", "peso": "7,75 g", "total": "10,53 ct", "pedras": [["Esmeraldas", "9,82 ct"], ["Brilhantes", "0,71 ct"]], "filtro": ["Brilhante", "Esmeralda"], "lapidacao": "Esmeraldas ovais; brilhantes redondos entre elas", "frase": "Esmeraldas em toda a volta do pulso.", "texto": "Esmeraldas ovais em toda a volta, com brilhantes entre uma e outra, em ouro branco. São 9,82 quilates de esmeraldas em uma única pulseira.", "conjunto": "riviera", "fotos": ["/joias/img/pulseira-de-esmeraldas-ovais-5385-1.webp"], "fundoBranco": true},
  {"slug": "anel-com-brilhante-central-e-halo-2226bri", "ref": "2226BRI", "nome": "Anel com brilhante central e halo", "tipo": "Anéis e alianças", "ouro": "Ouro branco", "peso": "3,30 g", "total": "0,82 ct", "pedras": [["Brilhantes", "0,82 ct"]], "filtro": ["Brilhante"], "lapidacao": "Brilhantes redondos; halo no centro e fila nas laterais", "frase": "O brilhante central ganha um halo e parece ainda maior.", "texto": "Um brilhante redondo no centro, cercado por um halo de brilhantes menores que lembra uma flor. A fila de brilhantes continua pelos lados do aro.", "conjunto": "noiva", "fotos": ["/joias/img/anel-com-brilhante-central-e-halo-2226bri-1.webp", "/joias/img/anel-com-brilhante-central-e-halo-2226bri-2.webp"], "fundoBranco": true},
  {"slug": "brincos-coracao-de-tanzanita-2930", "ref": "2930", "nome": "Brincos coração de tanzanita", "tipo": "Brincos", "ouro": "Ouro branco", "peso": "3,10 g", "total": "1,96 ct", "pedras": [["Tanzanitas", "1,64 ct"], ["Brilhantes", "0,32 ct"]], "filtro": ["Brilhante", "Tanzanita"], "lapidacao": "Tanzanitas em coração; halo de brilhantes redondos", "frase": "Dois corações de tanzanita.", "texto": "Tanzanitas lapidadas em coração, entre o azul e o violeta, com halo de brilhantes em ouro branco.", "conjunto": "coracao", "fotos": ["/joias/img/brincos-coracao-de-tanzanita-2930-1.webp", "/joias/img/brincos-coracao-de-tanzanita-2930-2.webp"], "fundoBranco": true},
  {"slug": "anel-com-esmeralda-e-brilhantes-4061ae", "ref": "4061AE", "nome": "Anel com esmeralda e brilhantes", "tipo": "Anéis e alianças", "ouro": "Ouro amarelo", "peso": "2,10 g", "total": "0,57 ct", "pedras": [["Esmeralda", "0,35 ct"], ["Brilhantes", "0,22 ct"]], "filtro": ["Brilhante", "Esmeralda"], "lapidacao": "Esmeralda oval; halo de brilhantes redondos", "frase": "A esmeralda oval com halo de flor, no dedo.", "texto": "Uma esmeralda oval com halo de brilhantes sobre um aro fino e liso de ouro amarelo. Faz conjunto com o colar e a pulseira do mesmo desenho.", "conjunto": "flor", "fotos": ["/joias/img/anel-com-esmeralda-e-brilhantes-4061ae-1.webp", "/joias/img/conjunto-esmeralda-presente.webp"], "fundoBranco": true},
  {"slug": "brincos-folha-com-brilhantes-5582", "ref": "5582", "nome": "Brincos folha com brilhantes", "tipo": "Brincos", "ouro": "Ouro branco", "peso": "4,20 g", "total": "2,45 ct", "pedras": [["Brilhantes", "2,45 ct"]], "filtro": ["Brilhante"], "lapidacao": "Brilhantes redondos cravejados em folhas", "frase": "Folhas de brilhantes que seguem a curva da orelha.", "texto": "Pequenas folhas cravejadas saem de uma linha curva e acompanham o desenho da orelha. São 2,45 quilates de brilhantes no par.", "conjunto": "riviera", "fotos": ["/joias/img/brincos-folha-com-brilhantes-5582-1.webp", "/joias/img/brincos-folha-com-brilhantes-5582-2.webp"], "fundoBranco": false},
  {"slug": "anel-infinito-com-brilhantes-5686a", "ref": "5686A", "nome": "Anel infinito com brilhantes", "tipo": "Anéis e alianças", "ouro": "Ouro amarelo", "peso": "2,45 g", "total": "0,30 ct", "pedras": [["Brilhantes", "0,30 ct"]], "filtro": ["Brilhante"], "lapidacao": "Brilhantes redondos cravejados lado a lado", "frase": "O infinito desenhado em brilhantes.", "texto": "O símbolo do infinito, todo cravejado de brilhantes, sobre um aro liso de ouro amarelo. Um anel para marcar uma data ou uma promessa.", "conjunto": "noiva", "fotos": ["/joias/img/anel-infinito-com-brilhantes-5686a-1.webp", "/joias/img/anel-infinito-com-brilhantes-5686a-2.webp"], "fundoBranco": true},
  {"slug": "colar-riviera-de-brilhantes-2859", "ref": "2859", "nome": "Colar riviera de brilhantes", "tipo": "Colares e pingentes", "ouro": "Ouro branco", "peso": "18,10 g", "total": "10,00 ct", "pedras": [["Brilhantes", "10,00 ct"]], "filtro": ["Brilhante"], "lapidacao": "Brilhantes redondos em garras, maiores no centro", "frase": "Dez quilates de brilhantes em volta do pescoço.", "texto": "Riviera clássica em ouro branco: um fio contínuo de brilhantes redondos, maiores no centro. São 10,00 quilates em 18,10 g de ouro.", "conjunto": "riviera", "fotos": ["/joias/img/colar-riviera-de-brilhantes-2859-1.webp", "/joias/img/colar-riviera-de-brilhantes-2859-2.webp"], "fundoBranco": false},
  {"slug": "anel-com-brilhantes-espacados-5688", "ref": "5688", "nome": "Anel com brilhantes espaçados", "tipo": "Anéis e alianças", "ouro": "Ouro amarelo", "peso": "2,33 g", "total": "0,77 ct", "pedras": [["Brilhantes", "0,77 ct"]], "filtro": ["Brilhante"], "lapidacao": "Brilhantes redondos em garras, espaçados", "frase": "Brilhantes soltos ao longo do aro.", "texto": "Brilhantes redondos, cada um em suas garras, com espaço entre eles sobre um aro liso de ouro amarelo. A luz entra pelos lados de cada pedra.", "conjunto": "classico", "fotos": ["/joias/img/anel-com-brilhantes-espacados-5688-1.webp", "/joias/img/anel-com-brilhantes-espacados-5688-2.webp"], "fundoBranco": true},
  {"slug": "pulseira-riviera-com-flores-de-brilhantes-5380", "ref": "5380", "nome": "Pulseira riviera com flores de brilhantes", "tipo": "Pulseiras e tornozeleiras", "ouro": "Ouro branco", "peso": "7,27 g", "total": "3,27 ct", "pedras": [["Brilhantes", "3,27 ct"]], "filtro": ["Brilhante"], "lapidacao": "Brilhantes redondos em fio e em flores", "frase": "Riviera de brilhantes com pequenas flores.", "texto": "Um fio contínuo de brilhantes, interrompido por flores redondas também de brilhantes. São 3,27 quilates em ouro branco.", "conjunto": "riviera", "fotos": ["/joias/img/pulseira-riviera-com-flores-de-brilhantes-5380-1.webp"], "fundoBranco": true},
  {"slug": "anel-de-esmeraldas-navete-2751", "ref": "2751", "nome": "Anel de esmeraldas navete", "tipo": "Anéis e alianças", "ouro": "Ouro branco", "peso": "4,65 g", "total": "3,50 ct", "pedras": [["Esmeraldas", "3,50 ct"]], "filtro": ["Esmeralda"], "lapidacao": "Esmeraldas navete lado a lado", "frase": "Uma fileira de esmeraldas navete.", "texto": "Esmeraldas navete, finas nas pontas, lado a lado e na diagonal. São 3,50 quilates de esmeraldas em ouro branco, sem outra pedra.", "conjunto": "esmeralda", "fotos": ["/joias/img/anel-de-esmeraldas-navete-2751-1.webp"], "fundoBranco": false},
  {"slug": "brincos-longos-de-esmeralda-2203", "ref": "2203", "nome": "Brincos longos de esmeralda", "tipo": "Brincos", "ouro": "Ouro amarelo", "peso": "4,90 g", "total": "2,21 ct", "pedras": [["Esmeraldas", "2,08 ct"], ["Brilhantes", "0,13 ct"]], "filtro": ["Brilhante", "Esmeralda"], "lapidacao": "Esmeraldas quadradas em moldura de ouro; brilhantes redondos entre elas", "frase": "Quatro esmeraldas em cada brinco, em movimento.", "texto": "Quatro esmeraldas quadradas descem da maior para a menor, ligadas por brilhantes. O brinco é articulado e acompanha o movimento da cabeça.", "conjunto": "esmeralda", "fotos": ["/joias/img/brincos-longos-de-esmeralda-2203-1.webp", "/joias/img/brincos-longos-de-esmeralda-2203-2.webp"], "fundoBranco": false},
  {"slug": "colar-com-esmeralda-e-brilhantes-4138a", "ref": "4138A", "nome": "Colar com esmeralda e brilhantes", "tipo": "Colares e pingentes", "ouro": "Ouro", "peso": "1,83 g", "total": "0,86 ct", "pedras": [["Esmeralda", "0,64 ct"], ["Brilhantes", "0,22 ct"]], "filtro": ["Brilhante", "Esmeralda"], "lapidacao": "Esmeralda oval; halo de brilhantes redondos", "frase": "Uma esmeralda oval cercada de brilhantes.", "texto": "A esmeralda oval fica no centro de um halo de brilhantes com pontas de flor, na corrente fina. Faz conjunto com o anel e a pulseira do mesmo desenho.", "conjunto": "flor", "fotos": ["/joias/img/colar-com-esmeralda-e-brilhantes-4138a-1.webp", "/joias/img/conjunto-esmeralda-presente.webp"], "fundoBranco": true},
  {"slug": "anel-de-tres-fios-com-brilhantes-5685a", "ref": "5685A", "nome": "Anel de três fios com brilhantes", "tipo": "Anéis e alianças", "ouro": "Ouro amarelo", "peso": "2,45 g", "total": "0,30 ct", "pedras": [["Brilhantes", "0,30 ct"]], "filtro": ["Brilhante"], "lapidacao": "Brilhantes redondos em três fileiras", "frase": "Três fios de brilhantes em um anel só.", "texto": "Três fios cravejados se abrem na frente do dedo e se juntam atrás. Tem presença de vários anéis e o conforto de um.", "conjunto": "classico", "fotos": ["/joias/img/anel-de-tres-fios-com-brilhantes-5685a-1.webp", "/joias/img/anel-de-tres-fios-com-brilhantes-5685a-2.webp"], "fundoBranco": false},
  {"slug": "brincos-redondos-de-ametista-4476bame", "ref": "4476BAME", "nome": "Brincos redondos de ametista", "tipo": "Brincos", "ouro": "Ouro branco", "peso": "2,55 g", "total": "0,67 ct", "pedras": [["Ametistas", "0,49 ct"], ["Brilhantes", "0,18 ct"]], "filtro": ["Brilhante", "Ametista"], "lapidacao": "Ametistas redondas; círculo de brilhantes redondos", "frase": "Ametista no centro, brilhantes em volta.", "texto": "Uma ametista redonda em cada brinco, com um círculo de brilhantes e borda polida em ouro branco. Fica rente à orelha.", "conjunto": "ametista", "fotos": ["/joias/img/brincos-redondos-de-ametista-4476bame-1.webp", "/joias/img/brincos-redondos-de-ametista-4476bame-2.webp"], "fundoBranco": true},
  {"slug": "pulseira-de-turmalinas-rosa-5381", "ref": "5381", "nome": "Pulseira de turmalinas rosa", "tipo": "Pulseiras e tornozeleiras", "ouro": "Ouro branco", "peso": "8,40 g", "total": "9,42 ct", "pedras": [["Turmalinas rosa", "8,77 ct"], ["Brilhantes", "0,65 ct"]], "filtro": ["Brilhante", "Turmalina"], "lapidacao": "Turmalinas ovais; brilhantes redondos entre elas", "frase": "Turmalinas rosa em toda a volta do pulso.", "texto": "Turmalinas rosa ovais em toda a volta, separadas por brilhantes, em ouro branco. São 8,77 quilates de turmalina.", "conjunto": "riviera", "fotos": ["/joias/img/pulseira-de-turmalinas-rosa-5381-1.webp"], "fundoBranco": true},
  {"slug": "colar-com-cruz-escrita-jesus-2201", "ref": "2201", "nome": "Colar com cruz escrita Jesus", "tipo": "Colares e pingentes", "ouro": "Ouro branco", "peso": "2,80 g", "total": "0,54 ct", "pedras": [["Brilhantes", "0,54 ct"]], "filtro": ["Brilhante"], "lapidacao": "Brilhantes redondos cravejados em todo o pingente", "frase": "O nome de Jesus escrito em forma de cruz.", "texto": "A palavra Jesus, em letra manuscrita, forma uma cruz inteira de brilhantes. O pingente é em ouro branco, na corrente fina.", "conjunto": "simbolo", "fotos": ["/joias/img/colar-com-cruz-escrita-jesus-2201-1.webp", "/joias/img/colar-com-cruz-escrita-jesus-2201-2.webp"], "fundoBranco": true},
  {"slug": "meia-alianca-de-esmeraldas-1000ea", "ref": "1000EA", "nome": "Meia aliança de esmeraldas", "tipo": "Anéis e alianças", "ouro": "Ouro amarelo", "peso": "1,45 g", "total": "0,22 ct", "pedras": [["Esmeraldas", "0,22 ct"]], "filtro": ["Esmeralda"], "lapidacao": "Esmeraldas redondas em fila", "frase": "Uma linha de esmeraldas para usar sozinha ou com a aliança.", "texto": "Uma fila de esmeraldas redondas ocupa a frente do aro fino em ouro amarelo. Fica bem sozinha e também junto de outros anéis finos.", "conjunto": "bolinhas", "fotos": ["/joias/img/meia-alianca-de-esmeraldas-1000ea-1.webp"], "fundoBranco": true},
  {"slug": "brincos-de-argola-com-brilhantes-4690a", "ref": "4690A", "nome": "Brincos de argola com brilhantes", "tipo": "Brincos", "ouro": "Ouro amarelo", "peso": "10,70 g", "total": "0,28 ct", "pedras": [["Brilhantes", "0,28 ct"]], "filtro": ["Brilhante"], "lapidacao": "Brilhantes redondos em molduras quadradas", "frase": "A argola de todo dia, em 10,70 g de ouro.", "texto": "Argolas em ouro amarelo com uma fila de brilhantes na frente, cada um em sua moldura quadrada. A parte de trás é lisa e polida.", "conjunto": "classico", "fotos": ["/joias/img/brincos-de-argola-com-brilhantes-4690a-1.webp"], "fundoBranco": false},
  {"slug": "anel-de-bolinhas-com-citrino-2761c", "ref": "2761C", "nome": "Anel de bolinhas com citrino", "tipo": "Anéis e alianças", "ouro": "Ouro amarelo", "peso": "1,79 g", "total": "0,35 ct", "pedras": [["Citrino", "0,35 ct"]], "filtro": ["Citrino"], "lapidacao": "Citrino redondo em quatro garras", "frase": "O laranja do citrino em um aro de bolinhas de ouro.", "texto": "Um citrino redondo, preso por quatro garras, sobre um aro formado por pequenas esferas de ouro amarelo. Foi pensado para combinar com o par de peridoto.", "conjunto": "bolinhas", "fotos": ["/joias/img/anel-de-bolinhas-com-citrino-2761c-1.webp"], "fundoBranco": true},
  {"slug": "pulseira-mao-de-hamsa-2004pl", "ref": "2004PL", "nome": "Pulseira mão de Hamsá", "tipo": "Pulseiras e tornozeleiras", "ouro": "Ouro amarelo", "peso": "2,90 g", "total": "0,228 ct", "pedras": [["Brilhantes", "0,22 ct"], ["Safira", "0,008 ct"]], "filtro": ["Brilhante", "Safira"], "lapidacao": "Brilhantes redondos; uma safira redonda no centro", "frase": "A mão de Hamsá com um olho de safira.", "texto": "Pulseira de corrente fina em ouro amarelo com a mão de Hamsá cravejada de brilhantes e uma safira no centro do olho. As argolas perto do fecho ajustam o tamanho.", "conjunto": "simbolo", "fotos": ["/joias/img/pulseira-mao-de-hamsa-2004pl-1.webp", "/joias/img/pulseira-mao-de-hamsa-2004pl-2.webp"], "fundoBranco": true},
  {"slug": "anel-de-bolinhas-com-peridoto-2761p", "ref": "2761P", "nome": "Anel de bolinhas com peridoto", "tipo": "Anéis e alianças", "ouro": "Ouro amarelo", "peso": "1,70 g", "total": "0,49 ct", "pedras": [["Peridoto", "0,49 ct"]], "filtro": ["Peridoto"], "lapidacao": "Peridoto redondo em quatro garras", "frase": "O verde vivo do peridoto em um aro de bolinhas de ouro.", "texto": "Um peridoto redondo, preso por quatro garras, sobre um aro formado por pequenas esferas de ouro amarelo. Usado com o de citrino, forma um par de cores.", "conjunto": "bolinhas", "fotos": ["/joias/img/anel-de-bolinhas-com-peridoto-2761p-1.webp"], "fundoBranco": true},
  {"slug": "pulseira-com-esmeralda-e-brilhantes-5570", "ref": "5570", "nome": "Pulseira com esmeralda e brilhantes", "tipo": "Pulseiras e tornozeleiras", "ouro": "Ouro amarelo", "peso": "1,64 g", "total": "0,34 ct", "pedras": [["Esmeralda", "0,18 ct"], ["Brilhantes", "0,16 ct"]], "filtro": ["Brilhante", "Esmeralda"], "lapidacao": "Esmeralda oval; halo e pontos de brilhantes redondos", "frase": "A flor de esmeralda em corrente fina.", "texto": "A esmeralda com halo de brilhantes no centro e um brilhante de cada lado, na corrente fina de ouro amarelo. As argolas perto do fecho ajustam o tamanho.", "conjunto": "flor", "fotos": ["/joias/img/pulseira-com-esmeralda-e-brilhantes-5570-1.webp", "/joias/img/conjunto-esmeralda-presente.webp"], "fundoBranco": true},
  {"slug": "brincos-quadrados-de-ametista-4616", "ref": "4616", "nome": "Brincos quadrados de ametista", "tipo": "Brincos", "ouro": "Ouro amarelo", "peso": "3,80 g", "total": "8,15 ct", "pedras": [["Ametistas", "8,15 ct"]], "filtro": ["Ametista"], "lapidacao": "Ametistas quadradas em garras", "frase": "Ametistas quadradas, claras e grandes.", "texto": "Uma ametista quadrada de lilás claro em cada brinco, presa por garras nos cantos em ouro amarelo. São 8,15 quilates no par.", "conjunto": "ametista", "fotos": ["/joias/img/brincos-quadrados-de-ametista-4616-1.webp", "/joias/img/brincos-quadrados-de-ametista-4616-2.webp"], "fundoBranco": false},
  {"slug": "colar-com-letra-g-em-brilhantes-2713-g", "ref": "2713-G", "nome": "Colar com letra G em brilhantes", "tipo": "Colares e pingentes", "ouro": "Ouro branco", "peso": "1,48 g", "total": "0,34 ct", "pedras": [["Brilhantes", "0,34 ct"]], "filtro": ["Brilhante"], "lapidacao": "Brilhantes redondos cravejados na letra e na argola", "frase": "A inicial em brilhantes, na altura do colo.", "texto": "A letra G cravejada de brilhantes, presa por uma argola também cravejada, em corrente fina de ouro branco.", "conjunto": "simbolo", "fotos": ["/joias/img/colar-com-letra-g-em-brilhantes-2713-g-1.webp", "/joias/img/colar-com-letra-g-em-brilhantes-2713-g-2.webp"], "fundoBranco": false}
];

export const SOBRE_PEDRAS: Record<string, { nome: string; texto: string }> = {
  "Brilhante": {
    "nome": "Brilhante",
    "texto": "É o diamante com a lapidação redonda feita para devolver o máximo de luz. É a pedra mais dura que existe, mas pode lascar com uma batida forte."
  },
  "Esmeralda": {
    "nome": "Esmeralda",
    "texto": "É comum a esmeralda ter pequenas marcas internas, chamadas de jardim. Elas fazem parte da pedra e tornam cada uma única. Evite batidas, água quente e limpeza por ultrassom."
  },
  "Safira": {
    "nome": "Safira",
    "texto": "Só perde em dureza para o diamante, por isso resiste bem ao uso. Limpe com água morna, sabão neutro e escova macia."
  },
  "Ametista": {
    "nome": "Ametista",
    "texto": "É um quartzo que vai do lilás claro ao roxo. Guarde longe do sol forte, que pode clarear a cor com o tempo."
  },
  "Tanzanita": {
    "nome": "Tanzanita",
    "texto": "É encontrada em uma só região do mundo, na Tanzânia, e muda entre azul e violeta conforme a luz. É mais delicada: evite batidas e mudança brusca de temperatura."
  },
  "Turmalina": {
    "nome": "Turmalina rosa",
    "texto": "A turmalina existe em muitas cores, e o rosa é uma das mais procuradas. Limpe com água morna e sabão neutro, sem ultrassom."
  },
  "Citrino": {
    "nome": "Citrino",
    "texto": "É o quartzo amarelo a laranja. Aguenta o uso frequente, mas prefere ficar longe de calor forte."
  },
  "Peridoto": {
    "nome": "Peridoto",
    "texto": "Tem verde próprio, que puxa para o amarelo. É sensível a ácidos: tire antes de usar produtos de limpeza ou cosméticos."
  }
};

export function acharJoia(slug: string): Joia | undefined {
  return JOIAS.find((j) => j.slug === slug);
}

// "Combine com": primeiro o mesmo conjunto, depois a mesma pedra, depois outro tipo de peca.
export function combinaCom(joia: Joia): Joia[] {
  const nota = (x: Joia) =>
    (x.conjunto === joia.conjunto ? 5 : 0) +
    x.filtro.filter((f) => f !== "Brilhante" && joia.filtro.includes(f)).length * 2 +
    (x.tipo !== joia.tipo ? 1 : 0);
  return JOIAS.filter((x) => x.slug !== joia.slug).sort((a, b) => nota(b) - nota(a)).slice(0, 4);
}

export function linkCotacao(joia: Joia, aro?: number | null): string {
  const texto = `Oi! Quero cotar esta joia: ${joia.nome} (ref. ${joia.ref})${aro ? `, aro ${aro}` : ""}.`;
  return `https://wa.me/5542988351888?text=${encodeURIComponent(texto)}`;
}
