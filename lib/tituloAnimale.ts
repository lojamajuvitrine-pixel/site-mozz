// Titulo, cor e material das pecas da Animale no feed do Google (29/12/2026, pedido do Brunno:
// "precisamos descobrir quem quer Animale busca como"). No planejador do Google, quem procura
// Animale digita marca + tipo de peca e, em quase metade das buscas de peca, o tecido (jeans,
// couro, seda, linho, trico, tule) ou a cor (preto, branco, vermelho, amarelo). Aqui:
// - o tecido entra no titulo logo depois do tipo da peca, e so' quando vem da composicao REAL
//   (painel, cadastro ou texto da marca) - nunca de composicao "tipica";
// - a cor nao repete ("Marrom Marrom Sepia"), nao briga com o nome ("... Crepe Marrom ... Preto",
//   quando o nome oficial e' o de outra cor) e ganha palavra quando o cadastro so' tem codigo;
// - o campo "material" do Google sai da mesma composicao.
// So' muda o que vai para o Google: nome no site, Bling e preco ficam iguais. Funcoes puras.

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .toLowerCase();
}

// ---------- Tecido ----------

// [inicio da palavra na composicao, nome para mostrar, entra no titulo?, e' fibra nobre?]
// Nobre (seda, linho, couro, la): e' o que a cliente digita; entra mesmo em mistura (>= 50%, "com").
// Comum (algodao, viscose): so' entra quando e' praticamente a peca toda (>= 90%, "de").
// Sintetico: nunca vai para o titulo, so' para o campo material.
const FIBRAS: Array<[string, string, boolean, boolean]> = [
  ["seda", "Seda", true, true],
  ["linho", "Linho", true, true],
  ["couro", "Couro", true, true],
  ["la", "Lã", true, true],
  ["cashmere", "Cashmere", true, true],
  ["algod", "Algodão", true, false],
  ["viscose", "Viscose", true, false],
  ["liocel", "Liocel", false, false],
  ["modal", "Modal", false, false],
  ["poliester", "Poliéster", false, false],
  ["poliamida", "Poliamida", false, false],
  ["elastano", "Elastano", false, false],
  ["acetato", "Acetato", false, false],
  ["acrilico", "Acrílico", false, false],
  ["poliuretano", "Poliuretano", false, false]
];

function fibraConhecida(palavra: string): [string, string, boolean, boolean] | undefined {
  const p = semAcento(palavra);
  return FIBRAS.find(([inicio]) => (inicio === "la" ? p === "la" : p.startsWith(inicio)));
}

export type ParteDaComposicao = { fibra: string; parte: number; noTitulo: boolean; nobre: boolean };

// Le so' o tecido principal: para no "forro" e quando as porcentagens fecham 100%.
// Se nao fechar 100%, devolve vazio (melhor nao dizer nada do que dizer errado).
export function partesDaComposicao(composicao: string | null | undefined): ParteDaComposicao[] {
  if (!composicao) return [];
  const principal = composicao.split(/forro/i)[0];
  const partes: ParteDaComposicao[] = [];
  let soma = 0;
  for (const m of principal.matchAll(/(\d+(?:[.,]\d+)?)\s*%\s*(?:de\s+)?([A-Za-zÀ-ÿ]+)/g)) {
    const parte = Number(m[1].replace(",", "."));
    const conhecida = fibraConhecida(m[2]);
    partes.push({
      fibra: conhecida ? conhecida[1] : m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase(),
      parte,
      noTitulo: conhecida ? conhecida[2] : false,
      nobre: conhecida ? conhecida[3] : false
    });
    soma += parte;
    if (soma >= 99.5) break;
  }
  if (soma < 99.5 || soma > 100.5) return [];
  return partes.sort((a, b) => b.parte - a.parte);
}

// Campo "material" do Google: fibra principal e ate' duas secundarias, separadas por barra.
// Se o nome diz um tecido nobre que a composicao nao tem ("Short de Linho" com 100% poliester),
// um dos dois esta' errado: nao afirma nada ao Google ate' alguem conferir a etiqueta.
export function materialParaGoogle(composicao: string | null | undefined, nome = ""): string {
  const partes = partesDaComposicao(composicao);
  const texto = semAcento(nome);
  for (const fibra of ["Seda", "Linho", "Couro", "Lã"]) {
    if (SINONIMOS_NO_NOME[fibra].test(texto) && !partes.some((p) => p.fibra === fibra)) return "";
  }
  return partes
    .slice(0, 3)
    .map((p) => p.fibra)
    .join("/");
}

// Palavras de tecido que ja' aparecem nos nomes das pecas (o nome oficial da Animale costuma trazer).
const TECIDOS_NO_NOME =
  /\b(jeans|denim|couro|chamois|camurca|suede|seda|linho|tricot|trico|tric|tule|crepe|renda|rendinhas?|paete|veludo|cetim|malha|la|viscose|algodao|cotton|pima|moletom|sarja|georgette|chiffon|voil|devoil|jersey|tricoline|cambraia|tweed|jacquard|rib|ribana|nylon|organza|lurex)\b/;
const SINONIMOS_NO_NOME: Record<string, RegExp> = {
  Couro: /\b(couro|chamois|camurca|suede)\b/,
  Seda: /\bseda\b/,
  Linho: /\blinho\b/,
  "Lã": /\bla\b/,
  Cashmere: /\bcashmere\b/,
  "Algodão": /\b(algodao|cotton|pima)\b/,
  Viscose: /\bviscose\b/
};

// "de Seda", "com Linho" ou "" (nada a acrescentar).
export function tecidoParaTitulo(nome: string, composicao: string | null | undefined): string {
  const principal = partesDaComposicao(composicao)[0];
  if (!principal || !principal.noTitulo) return "";
  const texto = semAcento(nome);
  if (SINONIMOS_NO_NOME[principal.fibra]?.test(texto)) return "";
  if (principal.nobre) {
    if (principal.parte >= 90) return `de ${principal.fibra}`;
    // o nome diz outro tecido nobre e a composicao nao confirma: nao mexe
    return principal.parte >= 50 ? `com ${principal.fibra}` : "";
  }
  if (TECIDOS_NO_NOME.test(texto)) return "";
  return principal.parte >= 90 ? `de ${principal.fibra}` : "";
}

const TIPOS_DE_DUAS_PALAVRAS = /^(Mini Saia|Short Saia|Camiseta T-shirt|Shopping Bag|Trench Coat|Bolsa Térmica)\b/i;

// Poe o tecido logo depois do tipo da peca: "Blazer Listras Marrom" -> "Blazer de Linho Listras Marrom".
export function nomeComTecido(nome: string, composicao: string | null | undefined): string {
  const tecido = tecidoParaTitulo(nome, composicao);
  if (!tecido) return nome;
  const tipo = TIPOS_DE_DUAS_PALAVRAS.exec(nome)?.[0] ?? nome.split(" ")[0];
  return `${tipo} ${tecido} ${nome.slice(tipo.length).trim()}`.replace(/\s+/g, " ").trim();
}

// ---------- Cor ----------

// Palavra de cor -> familia. Serve para ver se o nome da peca fala de OUTRA cor que a da variacao.
const FAMILIA_DA_COR: Record<string, string> = {
  preto: "preto", preta: "preto", pret: "preto",
  branco: "branco", branca: "branco", off: "branco", nata: "branco", cru: "branco", creme: "branco",
  marrom: "marrom", caramelo: "marrom", castanha: "marrom", chocolate: "marrom",
  bege: "bege", nude: "bege", areia: "bege", camel: "bege",
  cinza: "cinza", chumbo: "cinza", grafite: "cinza",
  azul: "azul", marinho: "azul",
  verde: "verde",
  vermelho: "vermelho", vermelha: "vermelho",
  rosa: "rosa",
  amarelo: "amarelo", amarela: "amarelo",
  laranja: "laranja",
  roxo: "roxo", roxa: "roxo", lilas: "roxo",
  vinho: "vinho", bordo: "vinho",
  caqui: "caqui", kaki: "caqui",
  mostarda: "mostarda"
};
const MESMA_PALAVRA: Record<string, string> = {
  preta: "preto", branca: "branco", vermelha: "vermelho", amarela: "amarelo", roxa: "roxo", kaki: "caqui"
};
// nome que fala de mais de uma cor de proposito (listra, xadrez, estampa): nao se mexe
const NOME_COM_PADRAO = /\b(listra|listras|listrad[oa]|xadrez|estampa|estampad[oa]|bicolor|tweed|pb)\b|\//;
const COR_ABREVIADA: Record<string, string> = { esc: "Escuro", med: "Médio", medio: "Médio" };

function igual(a: string, b: string): boolean {
  const x = semAcento(a);
  const y = semAcento(b);
  return (MESMA_PALAVRA[x] ?? x) === (MESMA_PALAVRA[y] ?? y);
}

// Devolve o nome (sem a cor que briga ou repete) e a cor a escrever depois dele ("" = nada).
export function nomeECor(nomeDaPeca: string, corDaVariacao: string): { nome: string; cor: string } {
  const nome = nomeDaPeca.replace(/\bTric\b/g, "Tricot");
  const cor = corDaVariacao
    .split(" ")
    .map((p) => COR_ABREVIADA[semAcento(p)] ?? p)
    .join(" ")
    .trim();
  if (!cor) return { nome, cor: "" };

  const palavrasNome = nome.split(" ");
  const palavrasCor = cor.split(/[\s/]+/).filter(Boolean);
  const nomeSemAcento = semAcento(nome);

  // 1. o nome ja' diz a cor inteira
  const longas = palavrasCor.map(semAcento).filter((p) => p.length > 2);
  if (longas.length > 0 && longas.every((p) => nomeSemAcento.includes(p))) return { nome, cor: "" };

  // 2. o nome termina onde a cor comeca ("... Marrom" + "Marrom Sepia", "... Marrom Casta" +
  //    "Marrom Castanha", "... Kaki" + "Caqui"): fica uma vez so', com a cor completa
  for (let k = Math.min(palavrasCor.length, palavrasNome.length - 1); k >= 1; k--) {
    const fim = palavrasNome.slice(-k);
    const casa = fim.every((p, i) => {
      if (igual(p, palavrasCor[i])) return true;
      const cortada = semAcento(p);
      return i === k - 1 && cortada.length >= 4 && semAcento(palavrasCor[i]).startsWith(cortada);
    });
    if (casa) return { nome: palavrasNome.slice(0, -k).join(" "), cor };
  }

  // 3. o nome ja' tem a cor basica da variacao ("... Vermelho Busto ..." + "Vermelho Flame"):
  //    nao repete
  const basicasDaCor = palavrasCor.filter((p) => FAMILIA_DA_COR[semAcento(p)]);
  if (basicasDaCor.some((c) => palavrasNome.some((p) => igual(p, c)))) return { nome, cor: "" };

  // 4. o nome fala de outra cor (nome oficial de outra cor da mesma peca): sai do nome
  const familiasDaCor = new Set(basicasDaCor.map((p) => FAMILIA_DA_COR[semAcento(p)]));
  if (familiasDaCor.size > 0 && !NOME_COM_PADRAO.test(nomeSemAcento)) {
    const limpo = palavrasNome.filter((p, i) => {
      const familia = FAMILIA_DA_COR[semAcento(p)];
      return i === 0 || !familia || familiasDaCor.has(familia);
    });
    if (limpo.length !== palavrasNome.length) return { nome: limpo.join(" "), cor };
  }

  return { nome, cor };
}
