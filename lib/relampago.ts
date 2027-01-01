// Relampago 60% (24/12/2026, Brunno aprovou a lista e os textos): 60% abaixo do preco de etiqueta
// nas pecas mais antigas de Reserva, Animale e Foxton (anteriores ao INV26), ate' 25/12 23h59.
// O preco e' calculado na hora (lib/produtos.ts, aplicarRelampago): vale no site, no pagamento e nos
// feeds, e volta sozinho ao preco de antes no fim, sem gravar nada no Supabase nem no Bling.
// Sem os 10% extras do Pix (entraNoDescontoPix em lib/formato.ts); ate' 5x sem juros.
//
// 31/12/2026 (Brunno aprovou "Tudo pela metade"): a mesma engrenagem vira a liquidacao de virada
// de ano - SITE INTEIRO pela metade do preco de etiqueta (colecao atual incluida), ate' domingo
// 03/01/2027 23h59. Peca ou cor que ja' estava abaixo do preco da campanha fica como estava. Na
// segunda os precos voltam sozinhos. Ajustes do Brunno em 31/12 13h23: relogios FORA; Reserva a
// 60%; preco final no Pix ou no cartao, com os juros do parcelamento por conta da cliente (o
// "sem juros" se desliga no painel do Mercado Pago - o site so' para de prometer); sem frete
// gratis: PAC fixo de R$ 20 e SEDEX pelo valor cheio dos Correios (lib/frete.ts).
// A lista RELAMPAGO_IDS abaixo e' a da relampago de 24 e 25/12 e so' vale quando
// RELAMPAGO_SITE_INTEIRO for false.
export const RELAMPAGO_INICIO = "2026-12-31T13:00:00-03:00";
export const RELAMPAGO_FIM = "2027-01-03T23:59:59-03:00";
export const RELAMPAGO_PERCENTUAL = 50;
export const RELAMPAGO_PERCENTUAL_POR_MARCA: Record<string, number> = { Reserva: 60 };
// Foxton inteira a 60% (01/01/2027, Brunno). Era ate' sabado, 12h; as 16h13 ele estendeu ate' o fim do sale.
export const FOXTON_60_FIM = RELAMPAGO_FIM;
export function foxton60Ativa(agora: Date = new Date()): boolean {
  return agora.getTime() < Date.parse(FOXTON_60_FIM);
}
export function percentualDaMarca(marca?: string, agora: Date = new Date()): number {
  if (marca === "Foxton" && foxton60Ativa(agora)) return 60;
  return (marca ? RELAMPAGO_PERCENTUAL_POR_MARCA[marca] : undefined) ?? RELAMPAGO_PERCENTUAL;
}
export const RELAMPAGO_MARCAS_FORA = new Set(["Huawei"]);
export const RELAMPAGO_SITE_INTEIRO = true;
// 01/01/2027, 19h (Brunno): no sale o cartao e' pela InfinitePay, com juros, em ate' 12x.
export const PARCELAS_CAMPANHA = 12;
// Descricao do site no Google e no link do WhatsApp (01/01/2027, 19h08, aprovada pelo Brunno).
export const DESCRICAO_SALE =
  "Sale de Virada até domingo: 50% off, com Reserva e Foxton a 60% off. Revenda oficial, PAC por R$ 20 e primeira troca grátis em até 30 dias.";
export const FRETE_PAC_CAMPANHA = 20;
// 31/12/2026 14h07 (Brunno): PAC SEMPRE R$ 20, mesmo quando o frete real e' menor. SEDEX pelo
// valor real quando passa de R$ 20; quando o real e' R$ 20 ou menos, cobra R$ 30.
export const SEDEX_MINIMO_CAMPANHA = 30;
export const RELAMPAGO_FAIXA_FOXTON = "50% off · Reserva e Foxton 60% off · até domingo";
export const RELAMPAGO_FAIXA = "50% off · Reserva 60% off · até domingo · PAC R$ 20";

export function relampagoAtivo(agora: Date = new Date()): boolean {
  const t = agora.getTime();
  return t >= Date.parse(RELAMPAGO_INICIO) && t <= Date.parse(RELAMPAGO_FIM);
}

// RELAMPAGO_PERCENTUAL abaixo do cheio, sem centavos, terminando em 9 (a 50%: 398 -> 199, 529 -> 259).
export function precoRelampago(precoCheio: number, marca?: string): number {
  const percentual = percentualDaMarca(marca);
  return Math.floor((precoCheio * (100 - percentual) / 100 - 9) / 10) * 10 + 9;
}

// Campanha de site inteiro no ar: muda frete (PAC fixo, sem frete gratis) e os textos de pagamento.
export function campanhaSiteInteiroAtiva(agora: Date = new Date()): boolean {
  return RELAMPAGO_SITE_INTEIRO && relampagoAtivo(agora);
}

export const RELAMPAGO_IDS = new Set([
  "16455617840", // Reserva Camiseta Malha Breeze
  "16454774824", // Reserva Polo Pima Piquet
  "16628435286", // Animale CALCA JEANS METAL STUD
  "16454980335", // Reserva Camiseta Careca
  "16457591882", // Reserva Tricot Cashmere Raglan Louis
  "16554636912", // Reserva Bermuda Casual Rio
  "16434349218", // Reserva Camiseta Pima Estampada R Pica Pau
  "16535603971", // Reserva Camiseta Est Ass Minimal Logo Peito
  "16565083179", // Reserva Bermuda Moletom Estampa
  "16458368736", // Reserva Camiseta Pois Maquinetada
  "16454785499", // Reserva Polo Piquet Enxuto
  "16565077018", // Reserva Bermuda Moletom Basico New
  "16470685351", // Reserva Camiseta Estampa Reserva Minimal Peito
  "16449066900", // Reserva Camiseta Pima Estampa Classic Minimal
  "16565853924", // Reserva Bermuda De Praia 40 Graus
  "16627926351", // Animale Vestido Longo Textura Palheta
  "16629071276", // Animale CALCA ALGODAO PAPER
  "16457656973", // Foxton Casaco Tricot Texturas
  "16644362339", // Animale SAIA LONGA FIG FLY
  "16628426090", // Animale BATA DECOTE PONTO ABERTO MANGA SINO TRIC
  "16595440905", // Animale Blusa de Malha - Gola Alta Joana
  "16434349114", // Reserva Polo Friso Duplo
  "16458364677", // Reserva Camiseta Regular Malha Linho
  "16443985807", // Reserva Bermuda Casual Tito
  "16455560105", // Reserva Tricot Basico Gola V
  "16505709498", // Foxton Calca Moletom Urbano New
  "16628453055", // Animale BLAZER TRANSPASSE MELANGE CHUMBO
  "16628462502", // Animale VESTIDO COM LINHO MARROM CARAMELO
  "16627937047", // Animale VESTIDO REGATA FUN SUMMER TO
  "16434114006", // Reserva Camisa Ml Linho Basico
  "16454963041", // Reserva Camiseta Paris
  "16457811540", // Reserva Calça Casual Tito
  "16595404575", // Animale Vestido Drapeado
  "16474644737", // Foxton Casaco Moletom Urban
  "16565081675", // Reserva Bermuda Cont. Moletom Londres
  "16628437204", // Animale CALCA RISCAS CHUMBO
  "16458308923", // Foxton Calça Chino Slim
  "16541804447", // Animale Vestido De Rib Decote Nadador Azul Azul Cannes
  "16647338400", // Foxton OVERSHIRT CROMA VERDE OLIVA
  "16535245227", // Animale Calça De Algodão Listras Brick Marinho / Laranja
  "16458362986", // Reserva Camiseta Regular Mc Listrado
  "16532358672", // Reserva Short Praia Liso Premium
  "16434350222", // Reserva Bermuda Casual Linho Plus
  "16443991067", // Reserva Camisa Ml Oxford Color
  "16454786523", // Reserva Polo Pois Maquinetada
  "16629052622", // Animale BATA TOP TRIANGULO
  "16627940309", // Animale SAIA BOLSOS KAKI
  "16434344595", // Reserva Calca Continua Skinny Color Rsv
  "16629062209", // Animale VESTIDO CINTURA BAIXA TRICOT DECOTE V
  "16478886836", // Reserva Calca Indaia
  "16629067888", // Animale SHORT CLOCHARD PRETO
  "16465501890", // Reserva Camiseta Listrado Oliveiras
  "16628428062", // Animale REGATA RIB NADADOR
  "16526010119", // Reserva Camiseta Picapau Algodão Peruano
  "16627928437", // Animale Vestido Longo Decote Costas Franzido JE
  "16442965909", // Foxton Casaco Tricot Dupla Face Preto/Camelo New - XG
  "16458362952", // Reserva CAMISETA REGULAR LISTRA
  "16573796122", // Animale Vestido Jersey Longo Decote Franzido
  "16454786905", // Reserva Polo Piquet Bordado Pica-Pau
  "16461888767", // Animale Mini Saia De Lã Com Botões No Cós Verde Mescla
  "16629184957", // Animale REGATA RIBANA BASIC
  "16525980883", // Reserva Camiseta Pima Ass Minimal Logo Retangulo
  "16535228126", // Reserva Camiseta Slim Light
  "16535606570", // Reserva Camiseta Estampa Pica Pau
  "16462563128", // Reserva Camisa Ml Oxford Listra Conforto
  "16454782959", // Reserva Polo Friso Unico
  "16455221790", // Reserva Camiseta Regular Mc Sardenha
  "16455900426", // Reserva Camiseta Regular Desfibrado
  "16565848757", // Reserva Short Praia Estampado Degrade Anoitecer
  "16630959054", // Animale CALCA COTTON LINEN
  "16628432939", // Animale SHORT XADREZ BEGE
  "16580533590", // Animale Short Basic Off White
  "16569843600", // Animale Short De Algodao
  "16453552646", // Reserva Casaco Careca Moletinho
  "16483503170", // Reserva Jaqueta Puffer Downtown
  "16629053687", // Animale REGATA TRICOT LISA COM LUREX
  "16454780115", // Reserva Polo Piquet Patch Tricolor
  "16434114422", // Reserva Camiseta Brasa Stoned
  "16627939056", // Animale VESTIDO MOLETOM ROCK
  "16628454103", // Animale VESTIDO UMA MANGA SO
  "16628464062", // Animale SHORT ASA DELTA VOYAGE
  "16466039903", // Reserva Polo Piquet Basica
  "16659595285", // Animale VESTIDO CURTO CAMADAS
  "16457779658", // Reserva Camiseta Slim Noah
  "16434344774", // Reserva Calca Casual Rio
  "16457854030", // Reserva Calça Moletom Iron
  "16458206857", // Reserva Calça Jeans Chino
  "16573796123", // Animale Macacão De Algodão Vermelho Busto Transpassado
  "16627942430", // Animale CALÇA JEANS RETA DARK
  "16630948963", // Animale CHEMISE PIED POULE LOCALIZADA
  "16443986836", // Reserva Camiseta Pima Slim
  "16453535504", // Reserva Tricot Básico Gola Careca
  "16535552957", // Reserva Camiseta Básica Gota Pica-Pau Bordado
  "16553554031", // Animale Jaqueta De Sarja Detalhe Costas
  "16557553230", // Animale Macacão Jacquard Onça Cadis
  "16455216929", // Reserva Camiseta Regular Malha Trabalhada
  "16629175112", // Animale BLUSA CROPPED GOLA ALTA TRICOT COLOR
  "16629064401", // Animale VESTIDO LONGO NESGA ONÇA CLASSIC
  "16629070276", // Animale SAIA JEANS METAL LATERAL
  "16474573642", // Reserva Camiseta Pima Est Reserva Peach Skin
  "16454778939", // Reserva Polo Malha Pica-Pau Mono Enxuto
  "16628436295", // Animale CALCA PANTALONA XADREZ
  "16630908752", // Animale CALCA PANTALONA XADREZ
  "16565819577", // Reserva Bermuda Casual Tito
  "16434348492", // Reserva Calca Casual Iron
  "16458369631", // Reserva Tshirt Tricot Color
  "16454787788", // Reserva Polo Piquet Classica
  "16630883255", // Animale CALÇA PIED
  "16629181251", // Animale CAMISA SEDA AMPLA AMARELO CAMPO
  "16573796130", // Animale Saia Midi Fig Sketch
  "16470704074", // Reserva Camiseta Estampa Rsv Retro Minimal
  "16455927787", // Reserva Camisa Ml Flame Leve
  "16474500052", // Reserva Polo Piquet Patch Denim
  "16630932887", // Animale BLAZER COTTON LINEN
  "16595398539", // Animale Vestido Curto Onça Parda
  "16565794748", // Reserva Bermuda Casual Iron
  "16532361979", // Reserva Short Praia Texturas Liso
  "16465505004", // Reserva Sueter Moletom Básico New
  "16628467065", // Animale T-SHIRT BASICA TRICOT CANELADO COLOR
  "16434347842", // Reserva Camiseta Pima Cores
  "16595427882", // Animale Vestido Midi Camadas Onça Parda
  "16455878454", // Reserva Jaqueta Casual Sarja
  "16629169582", // Animale SHORT CONCEPT LIBERTY PALLENBERG AZUL
  "16470713845", // Foxton Calca Linho Positano
  "16595631579", // Animale Vestido Curto Marrom
  "16474494389", // Reserva Camiseta Malha Crepe
  "16629177084", // Animale BLUSA CROPPED GOLA ALTA TRICOT
  "16434354166", // Reserva Camiseta Regular Luca
  "16562241089", // Animale Vestido De Georgette Leve Longo De Alça Estampado Est Paisagem Oasis Color
  "16458367808", // Reserva Camiseta Estampa Lifestyle Relevo
  "16458365821", // Reserva Camiseta Estampada Sombra De Palmeira
  "16443988263", // Reserva Camisa Ml Nova Paraty
  "16627921718", // Animale Vestido longo com babados
  "16434113526", // Reserva Calca Cont. Casual Iron
]);
