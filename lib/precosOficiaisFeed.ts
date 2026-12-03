// Etiqueta "ganha no preco" do feed do Google (03/12/2026): o robo de precos (scripts/precos-oficiais.ts,
// todo dia 8h17) grava em precos_oficiais o preco de cada peca no site oficial da marca. O feed marca
// custom_label_4 = "ganha-preco" quando o nosso preco e' igual ou menor que o oficial (na cor, quando
// o robo achou a cor) ou quando a peca esta' esgotada no site oficial - so' essas entram no grupo
// "Ganha no preco" do Google Shopping. Peca que o robo nao achou, ou com preco cheio muito diferente
// do nosso (provavelmente outra peca), fica "nao-ganha".
export type PrecoOficialFeed = {
  por: number;
  de: number;
  esgotado: boolean;
  porCor: { cor: string; por: number }[];
};

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export async function carregarPrecosOficiais(): Promise<Map<string, PrecoOficialFeed>> {
  const mapa = new Map<string, PrecoOficialFeed>();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return mapa;
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(url, chave, { auth: { persistSession: false } });
    const { data } = await supabase
      .from("precos_oficiais")
      .select("produto_id, preco_por, preco_de, esgotado, por_cor")
      .eq("encontrado", true);
    for (const linha of data ?? []) {
      mapa.set(String(linha.produto_id), {
        por: Number(linha.preco_por ?? 0),
        de: Number(linha.preco_de ?? 0),
        esgotado: linha.esgotado === true,
        porCor: Array.isArray(linha.por_cor)
          ? linha.por_cor.map((c: { cor?: string; por?: number }) => ({ cor: String(c.cor ?? ""), por: Number(c.por ?? 0) }))
          : []
      });
    }
  } catch {
    // sem a tabela o feed continua saindo, so' sem a etiqueta "ganha-preco"
  }
  return mapa;
}

export function ganhaNoPreco(oficial: PrecoOficialFeed | undefined, precoAtual: number, precoCheio: number, cor: string): boolean {
  if (!oficial) return false;
  if (oficial.esgotado) return true;
  // preco cheio do oficial muito diferente do nosso (mais de 25%) = provavelmente outra peca
  if (oficial.de > 0 && Math.abs(oficial.de - precoCheio) / precoCheio > 0.25) return false;
  const corNossa = normalizar(cor);
  const daCor = corNossa
    ? oficial.porCor.find((c) => {
        const corDeles = normalizar(c.cor);
        return corDeles && (corDeles.includes(corNossa) || corNossa.includes(corDeles));
      })
    : undefined;
  const referencia = daCor && daCor.por > 0 ? daCor.por : oficial.por;
  return referencia > 0 && precoAtual <= referencia + 0.5;
}
