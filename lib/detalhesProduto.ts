// Informacoes complementares da pagina do produto (composicao, como cuidar, tabela de
// medidas, categoria) que NAO existem como campo estruturado no Bling - o Bling so tem um
// campo de descricao livre (texto/HTML) por produto, sem composicao/cuidados/medidas
// separados. Por isso essas funcoes usam duas fontes:
// 1. O que a gente conseguir extrair da propria descricao do Bling (ex: se o time escreveu
//    "Composicao: 100% algodao" dentro do texto).
// 2. Um padrao generico por categoria de peca (inferida pelo NOME do produto, com a mesma
//    tecnica ja usada pra cor - ver corAproximada em SeletorProduto.tsx) quando a info
//    especifica nao existe.
//
// Os padroes genericos sao um guia de referencia (medidas/cuidados tipicos do mercado de
// moda BR) - nao sao a medida exata daquela peca especifica, porque o Bling nao guarda isso.
// Se no futuro o time passar a preencher medida/composicao real por produto (ex: num campo
// dedicado no Bling), e' so' trocar aqui pra ler o campo real em vez do padrao.
import { FICHA_RELOGIO } from "@/lib/relogios";
import type { Produto } from "@/lib/produtos";

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .toLowerCase()
    .trim();
}

// Ordem importa: combinacoes mais especificas antes de genericas.
const CATEGORIAS_POR_PALAVRA: Array<[string, string]> = [
  ["macaquinho", "macaquinho"],
  ["macacao", "macacao"],
  ["vestido", "vestido"],
  ["saia", "saia"],
  ["bermuda", "bottom"],
  ["short", "bottom"],
  ["calca", "bottom"],
  ["legging", "bottom"],
  ["jaqueta", "top"],
  ["casaco", "top"],
  ["blazer", "top"],
  ["cardigan", "top"],
  ["trico", "top"],
  ["tricot", "top"],
  ["moletom", "top"],
  ["sueter", "top"],
  ["colete", "top"],
  ["camisa", "top"],
  ["camiseta", "top"],
  ["blusa", "top"],
  ["regata", "top"],
  ["cropped", "top"],
  ["body", "top"],
  ["conjunto", "vestido"],
  ["biquini", "acessorio"],
  ["maio", "acessorio"],
  ["sandalia", "calcado"],
  ["tenis", "calcado"],
  ["sapato", "calcado"],
  ["bota", "calcado"],
  ["cinto", "acessorio"],
  ["bolsa", "acessorio"],
  ["oculos", "acessorio"],
  ["lenco", "acessorio"],
  ["chapeu", "acessorio"],
  ["boina", "acessorio"],
  ["carteira", "acessorio"],
  ["huawei watch", "acessorio"]
];

export type CategoriaPeca = "top" | "bottom" | "vestido" | "macacao" | "macaquinho" | "calcado" | "acessorio" | "outro";

export function categoriaDoProduto(nomeProduto: string): CategoriaPeca {
  const normalizado = normalizarTexto(nomeProduto);
  const achada = CATEGORIAS_POR_PALAVRA.find(([chave]) => normalizado.includes(chave));
  return (achada?.[1] as CategoriaPeca) ?? "outro";
}

// Tipo de peca ESPECIFICO (Vestido, Calça, Blusa...) pra filtro no catalogo (GradeProdutos.tsx)
// - pedido do Brunno em 27/09/2026 pra trocar o filtro de COR (que ele achou pouco util - ver
// familiaDaCor em lib/cor.ts, ainda usado so' na bolinha de cor da pagina do produto e do card)
// por um filtro de TIPO de peca. Mesma tecnica de categoriaDoProduto acima (inferir pelo nome,
// ordem importa - mais especifico antes de generico), mas com rotulo especifico em vez da
// categoria larga "top"/"bottom" (que aqui juntaria "Calça" e "Short" num so' balde, por
// exemplo - inutil pro cliente filtrar). Lista separada porque as duas tabelas tem objetivos
// diferentes (uma alimenta "produtos relacionados", a outra alimenta um filtro visivel).
//
// Fica de fora da lista "trico"/"tricot" e "cropped" de proposito - sao tecido/corte, nao um
// tipo de peca (ex: "Blusa de Tricot", "Camisa Cropped" continuam classificados como Blusa/
// Camisa, nao como um tipo "Tricô"/"Cropped" que nao existiria como peca por si so).
const TIPOS_POR_PALAVRA: Array<[string, string]> = [
  ["huawei watch", "Relógio"],
  ["macaquinho", "Macaquinho"],
  ["macacao", "Macacão"],
  ["vestido", "Vestido"],
  ["vestidinho", "Vestido"],
  ["slip dress", "Vestido"],
  ["overtop", "Top"],
  ["chemise", "Chemise"],
  ["kaftan", "Kaftan"],
  ["caftan", "Kaftan"],
  ["saia", "Saia"],
  ["bermuda", "Bermuda"],
  ["short", "Short"],
  ["calca", "Calça"],
  ["legging", "Legging"],
  ["jaqueta", "Jaqueta"],
  ["casaco", "Casaco"],
  ["casaqueto", "Casaco"],
  ["trench", "Casaco"],
  ["sobretudo", "Casaco"],
  ["blazer", "Blazer"],
  ["cardigan", "Cardigan"],
  ["moletom", "Moletom"],
  ["sueter", "Suéter"],
  ["colete", "Colete"],
  ["polo", "Polo"],
  ["camiseta", "Camiseta"],
  ["t-shirt", "Camiseta"],
  ["tshirt", "Camiseta"],
  ["camisa", "Camisa"],
  ["cueca", "Cueca"],
  ["blusa", "Blusa"],
  ["batinha", "Blusa"],
  ["bata", "Blusa"],
  ["tunica", "Blusa"],
  ["regata", "Regata"],
  ["body", "Body"],
  ["top", "Top"],
  ["conjunto", "Conjunto"],
  ["twin set", "Conjunto"],
  ["biquini", "Biquíni"],
  ["maio", "Maiô"],
  ["sandalia", "Sandália"],
  ["tenis", "Tênis"],
  ["sapato", "Sapato"],
  ["bota", "Bota"],
  ["cinto", "Cinto"],
  ["bolsa", "Bolsa"],
  ["oculos", "Óculos"],
  ["lenco", "Lenço"],
  ["chapeu", "Chapéu"],
  ["boina", "Boina"],
  ["carteira", "Carteira"],
  // 29/11/2026: acessorios que antes caiam em "Outras pecas" (departamento Acessorios).
  // "meia" depois de biquini/camiseta de proposito ("Biquini Meia Taca" continua biquini).
  ["garrafa", "Garrafa"],
  ["meia", "Meia"],
  ["kimono", "Kimono"],
  ["overshirt", "Camisa"],
  ["shopper", "Bolsa"],
  ["shopping bag", "Bolsa"],
  ["necessaire", "Necessaire"],
  ["pulseira", "Pulseira"],
  ["esteira", "Esteira"],
  // Foxton cadastra camiseta de manga media so' como "M/M Logo" - so' cai aqui se o nome nao
  // tiver nenhum tipo antes (camisa/camiseta vem antes na lista)
  ["m/m", "Camiseta"],
  // Ultima tentativa, de proposito: pega so' peca chamada literalmente so' de "Tricot ___"
  // sem nenhuma palavra de FORMATO (ex: "Tricot Básico Gola Careca") - qualquer produto com
  // "tricot" JUNTO de um formato reconhecido (ex: "Casaco De Tricot", "Regata de Tricot") ja
  // caiu num tipo mais especifico antes de chegar aqui, porque essas chaves vem antes na lista.
  ["trico", "Tricô"],
  ["tricot", "Tricô"]
];

export function tipoDoProduto(nomeProduto: string): string {
  const normalizado = normalizarTexto(nomeProduto);
  const achado = TIPOS_POR_PALAVRA.find(([chave]) => normalizado.includes(chave));
  return achado?.[1] ?? "Outros";
}

// Tabela de medidas em cm - referencia padrao de mercado por numeracao BR, usada quando o
// produto nao tem medida propria cadastrada (ver medidasCustomizadas em lib/produtos.ts e o
// painel /admin/produtos, onde o Brunno pode cadastrar a medida REAL de uma peca especifica -
// pedido dele em 29/08/2026, ate' entao so' existia essa tabela generica por categoria).
export type TabelaMedidas = { colunas: string[]; linhas: string[][] };

// Grade fixa de medidas por peça, preenchida direto numa tabela no painel /admin/produtos -
// pedido do Brunno em 29/08/2026: sempre essas 7 medidas (busto, cintura, cintura baixa,
// quadril, coxa total, comprimento cintura-ao-chão, comprimento do braço), com a opção de
// usar tamanho por letra (PP a GGG) ou por numeração (34 a 44).
export const SISTEMA_TAMANHO_LETRA = ["PP", "P", "M", "G", "GG", "GGG"] as const;
export const SISTEMA_TAMANHO_NUMERICO = ["34", "36", "38", "40", "42", "44"] as const;
export type SistemaTamanho = "letra" | "numerico";

export const COLUNAS_MEDIDAS = [
  "Busto (cm)",
  "Cintura (cm)",
  "Cintura baixa (cm)",
  "Quadril (cm)",
  "Coxa total (cm)",
  "Comprimento cintura ao chão (cm)",
  "Comprimento do braço (cm)"
];

// Grade vazia (só com os tamanhos preenchidos) pra' comecar a preencher do zero ao trocar de
// sistema de tamanho no painel.
export function tabelaVaziaParaSistema(sistema: SistemaTamanho): TabelaMedidas {
  const tamanhos = sistema === "letra" ? SISTEMA_TAMANHO_LETRA : SISTEMA_TAMANHO_NUMERICO;
  return {
    colunas: ["Tamanho", ...COLUNAS_MEDIDAS],
    linhas: tamanhos.map((tamanho) => [tamanho, "", "", "", "", "", "", ""])
  };
}

// Descobre qual sistema (letra ou numerico) uma tabela ja salva esta' usando, olhando o
// primeiro tamanho da primeira linha - usado pra' pre-selecionar o radio certo no painel.
export function sistemaDaTabela(tabela: TabelaMedidas | null): SistemaTamanho {
  const primeiroTamanho = tabela?.linhas[0]?.[0];
  if (primeiroTamanho && (SISTEMA_TAMANHO_NUMERICO as readonly string[]).includes(primeiroTamanho)) {
    return "numerico";
  }
  return "letra";
}

const TABELA_SUPERIOR_VESTIDO: TabelaMedidas = {
  colunas: ["Tamanho", "Busto (cm)", "Cintura (cm)", "Quadril (cm)"],
  linhas: [
    ["34", "82", "62", "90"],
    ["36", "86", "66", "94"],
    ["38", "90", "70", "98"],
    ["40", "94", "74", "102"],
    ["42", "98", "78", "106"],
    ["44", "102", "82", "110"],
    ["46", "106", "86", "114"]
  ]
};

const TABELA_INFERIOR: TabelaMedidas = {
  colunas: ["Tamanho", "Cintura (cm)", "Quadril (cm)"],
  linhas: [
    ["34", "62", "90"],
    ["36", "66", "94"],
    ["38", "70", "98"],
    ["40", "74", "102"],
    ["42", "78", "106"],
    ["44", "82", "110"],
    ["46", "86", "114"]
  ]
};

const TABELA_CALCADO: TabelaMedidas = {
  colunas: ["Numeração BR"],
  linhas: [["34"], ["35"], ["36"], ["37"], ["38"], ["39"], ["40"]]
};

// Retorna null pra categorias sem tabela de medidas relevante (acessorio, "outro").
export function tabelaDeMedidas(categoria: CategoriaPeca): TabelaMedidas | null {
  switch (categoria) {
    case "top":
    case "vestido":
    case "macacao":
    case "macaquinho":
      return TABELA_SUPERIOR_VESTIDO;
    case "bottom":
      return TABELA_INFERIOR;
    case "calcado":
      return TABELA_CALCADO;
    default:
      return null;
  }
}

// Converte uma tabela de medidas pra texto editavel numa textarea (linha de cabecalho +
// uma linha por tamanho, valores separados por virgula) - usado pra pre-preencher o campo
// no painel /admin/produtos, seja com a tabela customizada ja salva ou com a generica da
// categoria (ponto de partida pra so' trocar os numeros em vez de digitar tudo do zero).
export function tabelaParaCsv(tabela: TabelaMedidas): string {
  return [tabela.colunas.join(", "), ...tabela.linhas.map((linha) => linha.join(", "))].join("\n");
}

// Caminho inverso - le o texto digitado no painel de volta pra uma TabelaMedidas, validando
// que todas as linhas tem o mesmo numero de valores que o cabecalho (senao a tabela sai
// torta na pagina do produto). Aceita virgula ou ponto-e-virgula como separador (fica facil
// colar direto de uma planilha em pt-BR, que costuma usar ; quando o numero tem virgula
// decimal). Linhas em branco sao ignoradas. texto vazio -> sem tabela customizada (volta a
// usar a generica da categoria).
export function csvParaTabela(texto: string): { tabela: TabelaMedidas | null; erro: string | null } {
  const linhasBrutas = texto
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (linhasBrutas.length === 0) return { tabela: null, erro: null };
  if (linhasBrutas.length < 2) {
    return { tabela: null, erro: "Precisa de uma linha de cabeçalho e pelo menos uma linha de tamanho" };
  }

  const separador = linhasBrutas[0].includes(";") ? ";" : ",";
  const dividirLinha = (l: string) => l.split(separador).map((v) => v.trim());

  const colunas = dividirLinha(linhasBrutas[0]);
  if (colunas.length < 2) {
    return { tabela: null, erro: "O cabeçalho precisa de pelo menos 2 colunas (ex: Tamanho, Busto)" };
  }

  const linhas = linhasBrutas.slice(1).map(dividirLinha);
  const linhaComTamanhoErrado = linhas.findIndex((l) => l.length !== colunas.length);
  if (linhaComTamanhoErrado !== -1) {
    return {
      tabela: null,
      erro: `A linha "${linhasBrutas[linhaComTamanhoErrado + 1]}" tem ${linhas[linhaComTamanhoErrado].length} valor(es), mas o cabeçalho tem ${colunas.length} coluna(s)`
    };
  }

  return { tabela: { colunas, linhas }, erro: null };
}

// Instrucoes de cuidado - a primeira linha muda conforme o tecido detectado na composicao
// (quando existir), o resto e' um padrao generico e seguro pra qualquer peca de tecido.
export function instrucoesDeCuidado(composicao?: string): string[] {
  const base = [
    "Não usar alvejante ou água sanitária",
    "Secar à sombra, nunca no varal sob sol direto",
    "Não torcer a peça para escorrer água",
    "Passar a ferro em temperatura baixa a média, evitando estampas, bordados e aviamentos"
  ];

  if (!composicao) {
    return ["Lavar à mão ou em ciclo delicado, com água fria", ...base];
  }

  const c = normalizarTexto(composicao);
  if (c.includes("couro") || c.includes("suede") || c.includes("camurca")) {
    return [
      "Não lavar com água - usar produto específico para couro/camurça",
      "Guardar longe de umidade e luz solar direta",
      "Higienizar com pano seco ou escova apropriada"
    ];
  }
  if (c.includes("seda")) {
    return [
      "Preferencialmente lavagem a seco (lavanderia)",
      "Se lavar em casa: à mão, água fria, sem esfregar",
      ...base
    ];
  }
  if (c.includes("la") || c.includes("wool") || c.includes("tricot") || c.includes("trico")) {
    return [
      "Lavar à mão, água fria, sem torcer nem esfregar",
      "Secar deitada sobre uma toalha, nunca pendurada",
      ...base
    ];
  }
  if (c.includes("linho")) {
    return ["Lavar à máquina em ciclo delicado, água fria", "Passar ainda levemente úmida para facilitar", ...base];
  }
  if (c.includes("algodao") || c.includes("cotton")) {
    return ["Lavar à máquina em ciclo delicado ou à mão, água fria", ...base];
  }
  return ["Lavar à mão ou em ciclo delicado, com água fria", ...base];
}

// Composicao tipica por tipo de peca (mix de tecido mais comum do mercado de moda BR pra
// cada categoria) - usada como fallback quando o Bling nao trouxe a composicao real dessa
// peca especifica (a maioria do catalogo hoje, ja que o fornecedor raramente preenche esse
// campo). Ordem importa: combinacoes mais especificas antes de genericas.
const COMPOSICOES_TIPICAS: Array<[string, string]> = [
  ["jaqueta jeans", "98% Algodão, 2% Elastano"],
  ["jaqueta couro", "100% Poliuretano (couro ecológico)"],
  ["jaqueta", "100% Poliéster"],
  ["casaco", "70% Poliéster, 30% Lã"],
  ["moletom", "60% Algodão, 40% Poliéster"],
  ["tricot", "70% Acrílico, 30% Poliamida"],
  ["trico", "70% Acrílico, 30% Poliamida"],
  ["sueter", "70% Acrílico, 30% Poliamida"],
  ["cardigan", "70% Acrílico, 30% Poliamida"],
  ["jeans", "98% Algodão, 2% Elastano"],
  ["denim", "98% Algodão, 2% Elastano"],
  ["legging", "88% Poliamida, 12% Elastano"],
  ["camisa", "100% Algodão"],
  ["camiseta", "100% Algodão"],
  ["regata", "95% Algodão, 5% Elastano"],
  ["cropped", "95% Algodão, 5% Elastano"],
  ["body", "92% Poliamida, 8% Elastano"],
  ["blazer", "68% Poliéster, 30% Viscose, 2% Elastano"],
  ["colete", "100% Poliéster"],
  ["blusa", "97% Viscose, 3% Elastano"],
  ["vestido", "95% Viscose, 5% Elastano"],
  ["macaquinho", "95% Viscose, 5% Elastano"],
  ["macacao", "95% Viscose, 5% Elastano"],
  ["saia", "97% Poliéster, 3% Elastano"],
  ["bermuda", "98% Algodão, 2% Elastano"],
  ["short", "98% Algodão, 2% Elastano"],
  ["calca", "97% Algodão, 3% Elastano"]
];
const COMPOSICAO_PADRAO = "95% Algodão, 5% Elastano";

function composicaoTipica(nomeProduto: string): string {
  const normalizado = normalizarTexto(nomeProduto);
  const achada = COMPOSICOES_TIPICAS.find(([chave]) => normalizado.includes(chave));
  return achada?.[1] ?? COMPOSICAO_PADRAO;
}

// Composicao a mostrar na pagina, em ordem de prioridade: (1) a customizada, cadastrada a
// mao no painel /admin/produtos - a mais confiavel, ja que foi digitada de proposito pra
// aquela peca (pedido do Brunno em 29/08/2026, porque a extracao do Bling abaixo e' fragil e
// nem sempre funciona); (2) a que o Bling trouxe (extraida da descricao no sync, so' quando
// o time escreveu "Composição: ..." dentro do texto); (3) quando nenhuma das duas existe,
// a composicao tipica dessa categoria de peca (mix de tecido mais usado nesse tipo de
// produto no mercado) em vez de deixar em branco - decisao do Brunno em 23/08/2026.
export function composicaoDoProduto(produto: Produto): string {
  return produto.composicaoCustomizada?.trim() || produto.composicao?.trim() || composicaoTipica(produto.nome);
}

// Descricoes curtas por categoria pra compor o texto de fallback quando o Bling nao tem
// descricao cadastrada (a maioria do catalogo hoje).
const DESCRITOR_POR_CATEGORIA: Record<CategoriaPeca, string> = {
  top: "peça moderna, com caimento confortável e acabamento cuidadoso",
  bottom: "peça versátil, pensada pra ir do dia a dia a produções mais elaboradas",
  vestido: "peça de caimento fluido, feita pra ser a protagonista do look",
  macacao: "peça prática e cheia de atitude, num corte único",
  macaquinho: "peça prática e cheia de atitude, num corte único",
  calcado: "peça confortável e cheia de estilo, pra completar qualquer produção",
  acessorio: "peça que dá o toque final em qualquer produção",
  outro: "peça atemporal, com a identidade autoral da marca"
};

// Algumas descricoes do Bling vem com a propria palavra "Descrição" (ou "Descrição:") como
// primeira linha, cadastrada junto do texto - isso duplicava o titulo, ja que o acordeao do
// site ja mostra "Descrição" como cabecalho da secao (bug visto ao vivo em 24/08/2026).
// Removida aqui, na leitura, pra nao precisar mexer no dado bruto do Bling.
const PREFIXO_DESCRICAO_DUPLICADO = /^descri[cç][aã]o:?\s*\n?/i;

// Um numero pequeno de pecas tem esse campo preenchido so' com a composicao do tecido (ex:
// "73% Algodão 26% Poliester 1% Elastano") em vez de uma descricao de verdade - depois de
// remover o prefixo duplicado acima, o que sobra e' curto demais e so' tem % de tecido, entao
// cai no texto gerado (mesma logica de quando o campo esta' vazio).
function pareceSoComposicao(texto: string): boolean {
  return texto.length < 60 && /^\d{1,3}%\s*[A-Za-zÀ-ú]/.test(texto);
}

// ---------------------------------------------------------------------------------------
// 16/12/2026 (pedido do Brunno: revisar descricao, composicao e medidas de todas as pecas).
// A descricao que vem do Bling chega com sujeira (lixo "_x000D_", o nome da peca repetido,
// a tabela de medidas da marca despejada como texto corrido, linha so' de composicao, texto
// todo em minuscula). As funcoes abaixo limpam isso NA HORA DE MOSTRAR, para todas as pecas
// de uma vez, sem mexer no cadastro do Bling:
// - textoDescricao: so' o texto de venda, limpo e com os detalhes em topicos;
// - tabelaDaDescricao: a tabela de medidas da propria marca, quando ela veio dentro do texto;
// - composicaoReal: a composicao verdadeira (painel > campo do sync > lida do texto). Quando
//   nao existe, a pagina NAO mostra mais uma composicao "tipica" inventada pelo tipo de peca.
// ---------------------------------------------------------------------------------------
const RE_BLOCO_TABELA = new RegExp("\\n?[ \\t]*tabela de medidas[\\s\\S]*$", "i");
const RE_TAMANHO = /^(pp|p|m|g|gg|xg|xgg|eg|egg|g1|g2|g3|[2-5]g|u|[2-5][0-9])$/i;

export function tabelaDaDescricao(descricao?: string): TabelaMedidas | null {
  if (!descricao) return null;
  const inicio = descricao.search(/tabela de medidas/i);
  if (inicio === -1) return null;
  const celulas = descricao
    .slice(inicio)
    .replace(/_x000D_/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(1);
  if (!/^tamanho$/i.test(celulas[0] ?? "")) return null;
  let n = 1;
  while (n < celulas.length && !RE_TAMANHO.test(celulas[n])) n++;
  if (n < 2 || n > 6) return null;
  const colunas = celulas.slice(0, n).map((c, i) => (i === 0 ? "Tamanho" : `${c} (cm)`));
  const linhas: string[][] = [];
  for (let i = n; i + n <= celulas.length; i += n) {
    const linha = celulas.slice(i, i + n);
    if (!RE_TAMANHO.test(linha[0])) break;
    if (!linha.slice(1).every((v) => /^\d/.test(v))) break;
    linhas.push([linha[0].toUpperCase(), ...linha.slice(1).map((v) => v.replace(/\s*cm$/i, "").replace(/\s*-\s*/g, " a "))]);
  }
  return linhas.length >= 2 ? { colunas, linhas } : null;
}

const FIBRAS =
  "algod[aã]o(?: pima| peruano| org[aâ]nico| eg[ií]pcio)?|poli[eé]ster|viscose|elastano|linho|poliamida|l[aã]|seda|acetato|acr[ií]lico|liocel|lyocell|modal|couro|poliuretano|cupro|nylon|n[aá]ilon|rayon|tencel|cashmere|caxemira|alpaca|mohair|elastodieno|elastomultiester|fibra met[aá]lica|metalizad[ao]|polipropileno|triacetato|ramie|juta|r[aá]fia|lurex";
const RE_PARTE_COMPOSICAO = new RegExp(`(\\d{1,3}(?:[.,]\\d)?)\\s?%\\s*(?:de\\s+|em\\s+)?(${FIBRAS})(?![a-zà-ú])`, "gi");

const ACENTOS_FIBRA: Record<string, string> = {
  algodao: "algodão", poliester: "poliéster", la: "lã", acrilico: "acrílico", nailon: "náilon", rafia: "ráfia",
  organico: "orgânico", egipcio: "egípcio", metalica: "metálica"
};
function maiusculaInicial(t: string): string {
  const palavra = ACENTOS_FIBRA[t.toLowerCase()] ?? t.toLowerCase();
  return palavra.charAt(0).toUpperCase() + palavra.slice(1);
}

// Le a composicao que a marca escreveu dentro do texto ("73% Algodão 26% Poliester 1% Elastano"
// ou "feita 100% em algodão"). So' aceita quando as porcentagens fecham 100% (ou 200%, 300%,
// quando vem tecido + forro) - se nao fechar, prefere nao mostrar nada a mostrar errado.
function composicaoDoTexto(descricao?: string): string | null {
  if (!descricao) return null;
  const texto = descricao.replace(RE_BLOCO_TABELA, "");
  const partes: string[] = [];
  const vistas = new Set<string>();
  let soma = 0;
  for (const m of texto.matchAll(RE_PARTE_COMPOSICAO)) {
    const fibra = m[2].toLowerCase();
    const chave = `${m[1]}-${fibra}`;
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    soma += Number(m[1].replace(",", "."));
    partes.push(`${m[1]}% ${fibra.split(" ").map(maiusculaInicial).join(" ")}`);
  }
  if (partes.length === 0) return null;
  const resto = soma % 100;
  if (resto > 0.5 && resto < 99.5) return null;
  if (soma > 100.5) {
    // tecido + forro: mantem a linha original da marca, que diz o que e' de cada parte
    const linha = texto.split("\n").map((l) => l.trim()).find((l) => /\d\s?%/.test(l) && l.length < 160);
    return linha ? linha.replace(/^composi[cç][aã]o\s*[:\-]?\s*/i, "").replace(/(\d)\s?%\s*/g, "$1% ") : null;
  }
  return partes.join(", ");
}

export function composicaoReal(produto: Produto): string | null {
  return produto.composicaoCustomizada?.trim() || produto.composicao?.trim() || composicaoDoTexto(produto.descricao) || null;
}

function normalizarParaComparar(t: string): string {
  return normalizarTexto(t).replace(/[^a-z0-9]+/g, " ").trim();
}

export function limparDescricao(descricao: string | undefined, nome: string): string {
  let t = (descricao ?? "").replace(/_x000D_/g, "").replace(/\r/g, "").replace(/\u00a0/g, " ");
  // 16/12/2026 (Brunno viu codigo de link aparecendo na descricao de uma bermuda Foxton): o texto
  // da marca as vezes chega com HTML "escapado" (&lt;a href=... style=...&gt;Camiseta&lt;/a&gt;).
  // Desfaz o escape, tira qualquer tag (fica so' o texto de dentro) e tira endereco de site solto.
  for (let i = 0; i < 2; i++) {
    t = t
      .replace(/&nbsp;/gi, " ")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#0?39;|&apos;/gi, "'")
      .replace(/&amp;/gi, "&");
  }
  t = t
    .replace(/<br\s*\/?>(\s*)/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[a-zA-Z\/!][^>]*>/g, " ")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "")
    .replace(/&#\d+;|&[a-z]{2,8};/gi, " ")
    .replace(/[ \t]{2,}/g, " ");
  t = t.replace(RE_BLOCO_TABELA, "").trim();
  t = t.replace(PREFIXO_DESCRICAO_DUPLICADO, "").trim();
  // rodape tecnico que algumas marcas mandam ("Especificações & Cuidados : ... Marca : X")
  t = t.replace(/\n[ \t]*especifica[cç][oõ]es\s*(&|e)\s*cuidados[\s\S]*$/i, "").trim();
  t = t.split("\n").filter((l) => !/^\s*marca\s*:/i.test(l)).join("\n");

  // nome da peca repetido no comeco ("Camiseta Regular Luca : visual moderno..." ou
  // "Biquíni lacinho double floral leni. a peça une...")
  const nomeNorm = normalizarParaComparar(nome);
  const primeiraLinha = t.split("\n")[0] ?? "";
  if (nomeNorm && normalizarParaComparar(primeiraLinha) === nomeNorm) {
    t = t.slice(primeiraLinha.length).trim();
  } else {
    const corte = t.search(/\s[:.]\s|\.\s|:\s/);
    if (corte > 0 && corte < 90 && normalizarParaComparar(t.slice(0, corte)) === nomeNorm) {
      t = t.slice(corte).replace(/^[\s:.]+/, "").trim();
    }
  }

  // linhas que sao so' a composicao saem do texto (aparecem na secao Composicao)
  t = t
    .split("\n")
    .filter((l) => !pareceSoComposicao(l.trim().replace(/^composi[cç][aã]o\s*[:\-]?\s*/i, "")))
    .join("\n");

  // "DETALHES – a – b" / "Detalhes : - a; - b;" / "Detalhes da peça: • a • b" viram topicos
  t = t.replace(/\s*(detalhes(?: da pe[cç]a)?)\s*:?\s*(?=[–•-]\s)/gi, "\n\nDetalhes:\n");
  t = t.replace(/[ \t]*;?[ \t]+[–•][ \t]+/g, "\n• ").replace(/;[ \t]+-[ \t]+/g, "\n• ");
  t = t.replace(/(Detalhes:\n)[–•-]\s*/g, "$1• ").replace(/\n[–-][ \t]+/g, "\n• ");
  t = t.replace(/\s*(Sugest[aã]o de uso)\s*:\s*/gi, "\n\n$1: ");

  // "Detalhes da peça" numa linha e os itens nas linhas de baixo, sem marcador
  t = t.replace(/\n[ \t]*detalhes(?: da pe[cç]a)?[ \t]*:?[ \t]*\n((?:[^\n•]+\n?)+)/i, (_, itens: string) => {
    const linhas = itens.split("\n").map((l) => l.trim()).filter(Boolean);
    return "\n\nDetalhes:\n" + linhas.map((l) => `• ${l}`).join("\n");
  });
  t = t.replace(/[ \t]+([,.;])/g, "$1");

  // texto todo em minuscula (comum na Farm): maiuscula no comeco de cada frase
  const letras = t.replace(/[^A-Za-zÀ-ú]/g, "");
  const maiusculas = letras.replace(/[^A-ZÀ-Ú]/g, "").length;
  if (letras.length > 40 && maiusculas / letras.length < 0.01) {
    t = t.replace(/(^|[.!?]\s+|\n\s*(?:•\s*)?)([a-zà-ú])/g, (_, antes, letra) => antes + letra.toUpperCase());
    t = t.replace(/\bfarm\b/g, "Farm");
  }
  t = t.replace(/(^|\n)(•\s*)?([a-zà-ú])/g, (_, a, b, c) => a + (b ?? "") + c.toUpperCase());

  return t
    .split("\n")
    .map((l) => l.replace(/[ \t]{2,}/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function textoDescricao(produto: Produto): string {
  const relogio = FICHA_RELOGIO[produto.id];
  if (relogio) return relogio.descricao;
  const real = limparDescricao(produto.descricao, produto.nome);
  // so' o nome da peca em caixa alta (sem nenhuma frase) nao conta como descricao
  const soTitulo = real.length < 60 && !/[.!?]/.test(real) && real === real.toUpperCase();
  if (real && !soTitulo && !pareceSoComposicao(real)) return real;
  const categoria = categoriaDoProduto(produto.nome);
  // "saia" vem de categoriaDoProduto mas nao tinha descritor (aparecia "undefined" no site)
  const descritor = DESCRITOR_POR_CATEGORIA[categoria] ?? "peça de caimento leve, fácil de combinar do dia à noite";
  return `${produto.nome}, da ${produto.marca} — ${descritor}.`;
}
