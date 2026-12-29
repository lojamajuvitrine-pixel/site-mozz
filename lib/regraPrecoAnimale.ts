// Regra de preco por cor da Animale (29/12/2026, aprovada pelo Brunno) - a mesma ideia da NV
// (lib/regraPrecoMarca.ts), com tres cuidados a mais, porque o robo acha a peca da Animale pelo
// endereco no mapa do site e pode casar com outra peca:
// - a pagina so' vale quando CONFERE: o codigo da cor fecha o endereco, o tipo de peca (primeira
//   palavra) e' o mesmo e o preco cheio dela fica a ate' 10% do nosso;
// - cor que confere e que a Animale tem em pelo menos um dos NOSSOS tamanhos -> 10% abaixo do
//   preco dela, sem centavos e terminando em 9 (pedido do Brunno);
// - cor que confere mas la' esta' esgotada, ou so' em tamanhos que nao temos -> preco cheio;
// - se 10% abaixo dela cair abaixo do piso (35% de desconto sobre o preco cheio), a cor fica com o
//   preco que ja' tinha e sai do anuncio pago (igual a NV);
// - cor que o robo nao achou ou que nao confere -> a regra NAO decide (fica sem preco por cor, ou
//   seja, no preco cheio); cor com tamanho "Unico" nao entra em hipotese alguma.
// A regra nao governa peca com preco especial ou outlet definidos a mao (quem chama decide isso).
// Funcao pura (sem banco); quem grava e' scripts/animale-preco-regra.ts. Nunca mexe no Bling.
import { DESCONTO_SOBRE_OFICIAL, PISO_SOBRE_PRECO_CHEIO, corSemGrade, type ProdutoDoCatalogo } from "./regraPrecoMarca";

export const ANIMALE_DIFERENCA_MAXIMA_DO_CHEIO = 0.1;

export type CorNaAnimale = { cor: string; por: number; de?: number; url?: string | null; tamanhos?: string[]; esgotado?: boolean };
export type LeituraAnimale = { encontrado: boolean; por_cor: CorNaAnimale[] | null };
export type PrecoAnimale = { preco: number; regra: "animale-10" | "animale-nao-tem" | "piso"; anuncio?: false };

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .trim()
    .toLowerCase();
}

const PREFIXOS = new Set(["mini", "maxi", "midi", "max"]);
const SINONIMOS: Record<string, string> = { shorts: "short", shortinho: "short", tee: "camiseta", calcas: "calca" };

// Tipo da peca = primeira palavra do nome ou do endereco ("t-shirt" e "tshirt" viram "camiseta").
export function tipoDaPeca(texto: string): string {
  const palavras = semAcento(texto)
    .replace(/\bt[\s-]?shirts?\b/g, "camiseta")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  const primeira = palavras.find((p) => !PREFIXOS.has(p)) ?? palavras[0] ?? "";
  return SINONIMOS[primeira] ?? primeira;
}

// 718,20 -> 709; 1438,20 -> 1429 (sempre para baixo, sem centavos, terminando em 9)
export function terminaEm9(valor: number): number {
  const v = Math.floor((valor - 9) / 10) * 10 + 9;
  return v > 0 ? v : Math.floor(valor);
}

export function paginaConfere(nomeNosso: string, cheio: number, corNossa: string, naAnimale: CorNaAnimale): boolean {
  const url = String(naAnimale.url ?? "");
  const caminho = url.replace(/^https?:\/\/[^/]+\//, "").replace(/\/p(\?.*)?$/, "");
  if (!caminho) return false;
  if (tipoDaPeca(nomeNosso) !== tipoDaPeca(caminho.replace(/-/g, " "))) return false;
  if (/^\d+$/.test(corNossa.trim())) {
    const deles = (caminho.match(/-([0-9a-zA-Z]+)$/)?.[1] ?? "").replace(/^0+/, "");
    if (!deles || deles !== corNossa.trim().replace(/^0+/, "")) return false;
  }
  const cheioDela = Number(naAnimale.de);
  if (cheioDela > 0 && Math.abs(cheioDela - cheio) / cheio > ANIMALE_DIFERENCA_MAXIMA_DO_CHEIO) return false;
  return true;
}

// Mapa "cor -> preco" so' das cores que a regra decide. Vazio = a regra nao decide nenhuma cor.
export function precosPelaRegraAnimale(
  produto: ProdutoDoCatalogo,
  oficial: LeituraAnimale | undefined,
  precoAtualDaCor: (cor: string) => number
): Record<string, PrecoAnimale> {
  const saida: Record<string, PrecoAnimale> = {};
  const cheio = Number(produto.preco);
  if (!(cheio > 0) || !oficial?.encontrado) return saida;
  for (const cor of produto.cores ?? []) {
    const nossos = (cor.tamanhosDisponiveis ?? cor.tamanhos ?? []).map((t) => t.trim().toUpperCase());
    if (nossos.length === 0 || corSemGrade(cor)) continue;
    const naAnimale = (oficial.por_cor ?? []).find((c) => semAcento(c.cor) === semAcento(cor.cor));
    if (!naAnimale || !paginaConfere(produto.nome, cheio, cor.cor, naAnimale)) continue;
    // leitura antiga do robo, sem a lista de tamanhos: nao da' para afirmar que ela nao tem
    const tamanhosDela = Array.isArray(naAnimale.tamanhos) ? naAnimale.tamanhos.map((t) => t.trim().toUpperCase()) : null;
    const temNosso = !naAnimale.esgotado && Number(naAnimale.por) > 0 && (!tamanhosDela || nossos.some((t) => tamanhosDela.includes(t)));
    if (!temNosso) {
      saida[cor.cor] = { preco: cheio, regra: "animale-nao-tem" };
      continue;
    }
    const alvo = Math.min(terminaEm9(Number(naAnimale.por) * (1 - DESCONTO_SOBRE_OFICIAL)), cheio);
    if (alvo < cheio * PISO_SOBRE_PRECO_CHEIO) saida[cor.cor] = { preco: precoAtualDaCor(cor.cor), regra: "piso", anuncio: false };
    else saida[cor.cor] = { preco: alvo, regra: "animale-10" };
  }
  return saida;
}
