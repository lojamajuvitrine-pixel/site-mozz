// Comparacao Foxton x site oficial (10/12/2026, pedido do Brunno): para cada peca Foxton com
// estoque no nosso site, abre as paginas da mesma peca no foxtonbrasil.com.br (os enderecos ja'
// achados pelo robo de precos, em precos_oficiais) e le, por cor, quais tamanhos eles tem em
// estoque e o preco. So' paginas de produto (permitidas no robots.txt), com pausa entre elas.
// Imprime um JSON com o resultado (so' dados de produto, nada pessoal).
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";

const USER_AGENT = "MozzPrecos/1.0 (+https://www.lojamozz.com.br; comparacao de precos)";
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Tamanho = { tamanho: string; disponivel: boolean; preco: number | null };

function lerTamanhos(html: string): Tamanho[] {
  // Botoes de tamanho da pagina: data-as-disabled="true" = sem estoque no site oficial
  const saida = new Map<string, Tamanho>();
  for (const m of html.matchAll(/data-testid="pdp-size-option"([^>]*)>/g)) {
    const attrs = m[1];
    const tam = attrs.match(/title="([^"]+)"/)?.[1]?.trim().toUpperCase();
    if (!tam) continue;
    const disponivel = !/data-as-disabled="true"/.test(attrs) && !/disabled=""/.test(attrs);
    const atual = saida.get(tam);
    if (!atual || (!atual.disponivel && disponivel)) saida.set(tam, { tamanho: tam, disponivel, preco: null });
  }
  return [...saida.values()];
}

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const produtos = (JSON.parse(readFileSync("data/produtos.json", "utf8")) as any[]).filter((p) => p.marca === "Foxton" && p.temEstoque);
  const { data: oficiais } = await supabase.from("precos_oficiais").select("produto_id, encontrado, url, por_cor, preco_por, preco_de").eq("marca", "Foxton");
  const porId = new Map((oficiais ?? []).map((o: any) => [String(o.produto_id), o]));

  const cache = new Map<string, Tamanho[] | null>();
  let falhasSeguidas = 0;
  async function tamanhosDe(url: string): Promise<Tamanho[] | null> {
    if (cache.has(url)) return cache.get(url)!;
    if (falhasSeguidas >= 3) return null; // o site esta' recusando: para de insistir
    await dormir(2500);
    let r: Tamanho[] | null = null;
    try {
      const resp = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
      if (cache.size < 3) console.log(`HTTP ${resp.status} ${url.slice(0, 90)}`);
      if (resp.ok) {
        r = lerTamanhos(await resp.text());
        falhasSeguidas = 0;
      } else falhasSeguidas++;
    } catch (e) {
      falhasSeguidas++;
      if (cache.size < 3) console.log(`ERRO ${String(e).slice(0, 80)}`);
      r = null;
    }
    cache.set(url, r);
    return r;
  }

  const resultado: any[] = [];
  const limite = Number(process.env.LIMITE_PECAS || 0);
  for (const p of limite ? produtos.slice(0, limite) : produtos) {
    const of = porId.get(String(p.id));
    const cores: any[] = [];
    for (const c of p.cores ?? []) {
      const nossos: string[] = c.tamanhosDisponiveis ?? [];
      if (!nossos.length) continue;
      const linhaCor = (of?.por_cor ?? []).find((x: any) => x.cor === c.cor);
      const url: string | null = linhaCor?.url ?? (of?.por_cor ? null : of?.url ?? null);
      const deles = url ? await tamanhosDe(url) : null;
      cores.push({
        cor: c.cor,
        nossos,
        oficialUrl: url,
        oficialPreco: linhaCor?.por ?? (url ? of?.preco_por : null) ?? null,
        oficialEmEstoque: deles ? deles.filter((t) => t.disponivel).map((t) => t.tamanho) : null,
        oficialEsgotados: deles ? deles.filter((t) => !t.disponivel).map((t) => t.tamanho) : null
      });
    }
    resultado.push({ id: p.id, nome: p.nome, nossoPreco: p.preco, foto: !!p.imagem, achado: !!of?.encontrado, cores });
  }
  console.log("RESULTADO_INICIO");
  console.log(JSON.stringify(resultado));
  console.log("RESULTADO_FIM");
  console.log(`Paginas lidas: ${cache.size} | com tamanhos: ${[...cache.values()].filter((v) => v && v.length).length}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.slice(0, 200) : "erro");
  process.exit(1);
});
