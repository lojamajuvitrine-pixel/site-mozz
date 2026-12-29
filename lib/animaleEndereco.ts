// Acha a pagina de uma peca no site da Animale pela COR (29/12/2026, dica do Brunno: "todo link
// da Animale contem a cor"). O endereco de cada peca la' termina assim:
//   .../jaqueta-de-couro-ampla-costas-recortes-verde-eden-03-01-2086-6223/p
//                                              ^ nome da cor ^ referencia ^ codigo da cor
// O nosso cadastro quase sempre guarda esse mesmo codigo (na cor da variacao, "0003", ou no fim do
// nome, "... - 6223") ou o nome da cor ("Marrom Doe"). Entao a busca e': mesma cor + mesmo tipo de
// peca; quem chama le o preco de cada pagina e fica com as de preco igual ao nosso.
// Funcoes puras (sem rede nem banco) - quem usa e' scripts/precos-oficiais.ts (modo Animale-cor).
import { tipoDaPeca } from "./regraPrecoAnimale";

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .toLowerCase();
}

const SEM_PESO = new Set(["de", "da", "do", "das", "dos", "e", "com", "em", "est", "color", "ver26", "inv26", "p", "m", "g"]);
// mesmo tipo de peca escrito de outro jeito no nosso cadastro
const TIPO_IGUAL: Record<string, string> = { batinha: "bata", vestidinho: "vestido", slip: "vestido", tunica: "bata", shopper: "bolsa", shopping: "bolsa" };

function palavrasDe(texto: string): string[] {
  return semAcento(texto)
    .replace(/\bt[\s-]?shirts?\b/g, "camiseta")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((p) => p.length > 1 && !SEM_PESO.has(p) && !/^\d+$/.test(p));
}

function tipoDe(texto: string): string {
  const tipo = tipoDaPeca(texto);
  return TIPO_IGUAL[tipo] ?? tipo;
}

export type PaginaAnimale = { url: string; codigo: string; tipo: string; palavras: Set<string> };

export function lerEndereco(url: string): PaginaAnimale {
  const caminho = url.replace(/^https?:\/\/[^/]+\//, "").replace(/\/p(\?.*)?$/, "");
  const codigo = (caminho.match(/-([0-9a-zA-Z]+)$/)?.[1] ?? "").replace(/^0+/, "");
  const texto = caminho.replace(/-/g, " ");
  return { url, codigo, tipo: tipoDe(texto), palavras: new Set(palavrasDe(texto)) };
}

export type ChaveDeCor = { tipo: "codigo" | "cor"; rotulo: string; codigo?: string; palavras?: string[] };

// Uma chave por cor da peca: o codigo (sem zeros 'a esquerda) ou as palavras do nome da cor.
// Cor "Unico" sem codigo no nome nao da' chave nenhuma.
export function chavesDeCor(nome: string, cores: string[]): ChaveDeCor[] {
  const chaves: ChaveDeCor[] = [];
  const vistos = new Set<string>();
  const porCodigo = (bruto: string) => {
    const codigo = bruto.replace(/^0+/, "");
    if (!codigo || vistos.has(`c${codigo}`)) return;
    vistos.add(`c${codigo}`);
    chaves.push({ tipo: "codigo", rotulo: bruto, codigo });
  };
  for (const cor of cores) {
    const limpa = cor.trim();
    if (/^\d{3,6}$/.test(limpa)) porCodigo(limpa);
    else if (limpa && !/^(unico|único)$/i.test(limpa)) {
      const palavras = palavrasDe(limpa);
      const chave = `n${palavras.join(" ")}`;
      if (palavras.length === 0 || vistos.has(chave)) continue;
      vistos.add(chave);
      chaves.push({ tipo: "cor", rotulo: limpa, palavras });
    }
  }
  const noNome = nome.match(/\s-\s*(\d{3,6})\s*$/)?.[1];
  if (noNome) porCodigo(noNome);
  return chaves;
}

export type PaginaPossivel = { url: string; mesmoTipo: boolean; comuns: number };

// Paginas do site com a mesma cor, da mais parecida para a menos. Se houver paginas do mesmo tipo
// de peca, ficam so' elas; se nao houver e a cor for rara (ate' "limite" paginas), ficam todas -
// o tipo pode estar escrito diferente e o preco desempata.
export function paginasDaCor(
  nome: string,
  chave: ChaveDeCor,
  indice: PaginaAnimale[],
  limite = 8
): { total: number; paginas: PaginaPossivel[] } {
  const tipo = tipoDe(nome);
  const nossas = palavrasDe(nome).slice(1);
  const daCor = indice.filter((p) =>
    chave.tipo === "codigo" ? p.codigo === chave.codigo : (chave.palavras ?? []).every((palavra) => p.palavras.has(palavra))
  );
  const avaliadas = daCor.map((p) => ({ url: p.url, mesmoTipo: p.tipo === tipo, comuns: nossas.filter((n) => p.palavras.has(n)).length }));
  const doTipo = avaliadas.filter((p) => p.mesmoTipo);
  const usar = doTipo.length > 0 ? doTipo : avaliadas.length <= limite ? avaliadas : [];
  return { total: daCor.length, paginas: usar.sort((a, b) => b.comuns - a.comuns).slice(0, limite) };
}
