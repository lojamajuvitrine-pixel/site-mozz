// Regra de preco da Foxton (10/12/2026, Brunno: sempre 10% abaixo do site oficial; 30/12/2026:
// preco POR COR quando a Foxton cobra precos diferentes entre as nossas cores). Modulo puro, usado
// por scripts/foxton-preco-10.ts, para poder ser testado sozinho. Nunca mexe no preco do Bling.
// - preco do modelo (preco especial) = 10% abaixo do preco mais comum no foxtonbrasil.com.br entre
//   as nossas cores com estoque, ou do menor preco da peca quando o robo nao separou por cor;
// - cor com estoque que a Foxton vende por outro preco ganha preco proprio, 10% abaixo do preco
//   daquela cor (ex.: Camiseta Tricot Corda em 30/12: preta e off white a 578, verde oliva a 239);
// - nunca abaixo do piso de margem (lib/margem.ts) e nunca acima do nosso preco cheio;
// - cor que a Foxton nao lista fica no preco do modelo.
import { precoPisoMargem } from "./margem";

export type PrecoFoxtonDaCor = { preco: number; regra: "foxton-10" | "foxton-piso" };
export type LeituraFoxton = { preco_por?: unknown; preco_de?: unknown; por_cor?: unknown };
export type ResultadoFoxton = {
  referencia: number;
  especial: number | null;
  porCor: Record<string, PrecoFoxtonDaCor> | null;
};

export function abaixoFoxton(valor: number, desconto: number): number {
  return Math.round((Math.floor(valor * (1 - desconto) - 0.9) + 0.9) * 100) / 100;
}

// null = a regra nao mexe na peca (sem preco lido, ou preco cheio deles mais de 35% diferente do
// nosso, que quase sempre e' outra peca).
export function precosFoxton(cheio: number, coresComEstoque: string[], oficial: LeituraFoxton, desconto: number): ResultadoFoxton | null {
  const comEstoque = new Set(coresComEstoque);
  const lidas = (Array.isArray(oficial.por_cor) ? oficial.por_cor : []) as { cor?: unknown; por?: unknown }[];
  const precoDeles = new Map<string, number>();
  for (const c of lidas) {
    const cor = String(c?.cor ?? "");
    const por = Number(c?.por);
    if (comEstoque.has(cor) && por > 0) precoDeles.set(cor, por);
  }
  let referencia = Number(oficial.preco_por);
  if (precoDeles.size) {
    const conta = new Map<number, number>();
    for (const v of precoDeles.values()) conta.set(v, (conta.get(v) ?? 0) + 1);
    referencia = [...conta.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
  }
  const deles = Number(oficial.preco_de) || referencia;
  if (!(referencia > 0) || !(cheio > 0) || Math.abs(deles - cheio) / cheio > 0.35) return null;
  const piso = precoPisoMargem("Foxton", cheio);
  const alvo = (valor: number): PrecoFoxtonDaCor => {
    let preco = abaixoFoxton(valor, desconto);
    let regra: PrecoFoxtonDaCor["regra"] = "foxton-10";
    if (piso && preco < piso) {
      preco = piso;
      regra = "foxton-piso";
    }
    if (preco > cheio) preco = cheio;
    return { preco, regra };
  };
  const doModelo = alvo(referencia).preco;
  const especial = doModelo < cheio ? doModelo : null;
  const mapa: Record<string, PrecoFoxtonDaCor> = {};
  for (const [cor, valor] of precoDeles) {
    if (valor === referencia) continue;
    const daCor = alvo(valor);
    if (daCor.preco !== doModelo) mapa[cor] = daCor;
  }
  return { referencia, especial, porCor: Object.keys(mapa).length ? mapa : null };
}

// O mapa gravado e' so' da regra da Foxton? (mapa com preco posto a mao nao e' mexido pela regra)
export function mapaSoDaRegraFoxton(mapa: unknown): boolean {
  if (!mapa || typeof mapa !== "object" || Array.isArray(mapa)) return true;
  return Object.values(mapa as Record<string, { regra?: unknown }>).every((v) => typeof v?.regra === "string" && v.regra.startsWith("foxton-"));
}

export function mesmoMapaFoxton(a: unknown, b: Record<string, PrecoFoxtonDaCor> | null): boolean {
  const ma = a && typeof a === "object" && !Array.isArray(a) ? (a as Record<string, { preco?: unknown; regra?: unknown }>) : {};
  const mb = b ?? {};
  const ka = Object.keys(ma).sort();
  const kb = Object.keys(mb).sort();
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
  return kb.every((k) => Number(ma[k]?.preco) === mb[k].preco && ma[k]?.regra === mb[k].regra);
}
