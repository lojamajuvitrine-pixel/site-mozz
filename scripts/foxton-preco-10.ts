// Foxton sempre 10% abaixo do site oficial (10/12/2026, decisao do Brunno); algumas pecas 30%
// abaixo (DESCONTO_ESPECIAL, 12/12/2026). Roda todo dia logo
// depois do robo de precos (scripts/precos-oficiais.ts) e grava o preco especial de cada peca
// Foxton em produtos_site:
// - preco de referencia = o preco mais comum no foxtonbrasil.com.br entre as nossas cores com
//   estoque (por_cor), ou o menor preco da peca quando o robo nao separou por cor;
// - 30/12/2026 (Brunno): cor que a Foxton vende por outro preco ganha preco proprio em
//   produtos_site.preco_por_cor, 10% abaixo do preco daquela cor (lib/regraPrecoFoxton.ts);
// - novo preco = 10% abaixo, terminando em ,90 para baixo, nunca abaixo do piso de margem
//   (lib/margem.ts);
// - se o novo preco nao fica abaixo do nosso preco cheio, a peca fica a preco cheio;
// - peca marcada como outlet, peca que o robo nao achou no site oficial e cadastro absorvido em
//   outro anuncio (lib/unificacoes.ts) nao mudam;
// - preco cheio deles mais de 35% diferente do nosso = provavelmente outra peca: nao muda.
// Uso: tsx scripts/foxton-preco-10.ts [conferir]  (conferir = so' mostra, nao grava)
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { mapaSoDaRegraFoxton, mesmoMapaFoxton, precosFoxton, type PrecoFoxtonDaCor } from "../lib/regraPrecoFoxton";
import { UNIFICACOES } from "../lib/unificacoes";

const soConferir = process.argv[2] === "conferir";

// Excecoes (12/12/2026, Brunno): pecas Foxton mais clicadas no Google ficam 30% abaixo do site
// oficial. Peca que o robo nao acha no site oficial usa o nosso preco cheio como referencia.
const DESCONTO_ESPECIAL: Record<string, number> = {
  "16708215303": 0.3, // Camisa Manga Curta Buzios
  "16714545399": 0.3, // Camisa ML Linho Estival
  "16718845179": 0.3, // Camisa MC Linho Estival
  "16706317190": 0.3, // Polo Tricot Saint Michel
  "16708158396": 0.3, // Bermuda Chino
  "16458308923": 0.3 // Calca Chino Slim
};

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const produtos = (JSON.parse(readFileSync("data/produtos.json", "utf8")) as any[]).filter((p) => p.marca === "Foxton");
  const absorvidos = new Set(UNIFICACOES.flatMap((u) => u.absorver.map((a) => a.id)));
  const { data: oficiais } = await supabase
    .from("precos_oficiais")
    .select("produto_id, preco_por, preco_de, por_cor")
    .eq("marca", "Foxton")
    .eq("encontrado", true);
  const oficialPorId = new Map((oficiais ?? []).map((o: any) => [String(o.produto_id), o]));
  const { data: configs } = await supabase
    .from("produtos_site")
    .select("produto_id, preco_especial, outlet, preco_por_cor")
    .in("produto_id", produtos.map((p) => String(p.id)));
  const configPorId = new Map((configs ?? []).map((c: any) => [String(c.produto_id), c]));

  const gravar: { produto_id: string; preco_especial: number | null; preco_por_cor: unknown; atualizado_em: string }[] = [];
  for (const p of produtos) {
    const id = String(p.id);
    if (absorvidos.has(id)) continue;
    const desconto = DESCONTO_ESPECIAL[id] ?? 0.1;
    const cheio = Number(p.preco);
    const oficial = oficialPorId.get(id) ?? (DESCONTO_ESPECIAL[id] ? { preco_por: cheio, preco_de: cheio, por_cor: [] } : undefined);
    const config = configPorId.get(id);
    if (!oficial || config?.outlet) continue;
    const coresComEstoque = ((p.cores ?? []) as any[]).filter((c) => (c.tamanhosDisponiveis ?? []).length).map((c) => String(c.cor));
    const resultado = precosFoxton(cheio, coresComEstoque, oficial, desconto);
    if (!resultado) continue;
    const { referencia, especial } = resultado;
    const atual = config?.preco_especial !== null && config?.preco_especial !== undefined ? Number(config.preco_especial) : null;
    // mapa por cor posto a mao (regra que nao e' da Foxton) fica como esta'
    const mapaManual = !mapaSoDaRegraFoxton(config?.preco_por_cor);
    const mapaNovo: unknown = mapaManual ? config?.preco_por_cor : resultado.porCor;
    const mapaIgual = mapaManual || mesmoMapaFoxton(config?.preco_por_cor, resultado.porCor);
    if (atual === especial && mapaIgual) continue;
    if (atual !== especial) {
      console.log(`${String(p.nome).slice(0, 40).padEnd(40)} cheio ${cheio} | oficial ${referencia} | ${atual ?? "-"} -> ${especial ?? "preco cheio"}`);
    }
    if (!mapaIgual) {
      const antes = (config?.preco_por_cor ?? {}) as Record<string, { preco?: number }>;
      const depois = (resultado.porCor ?? {}) as Record<string, PrecoFoxtonDaCor>;
      for (const cor of new Set([...Object.keys(antes), ...Object.keys(depois)])) {
        const de = Number(antes[cor]?.preco) || atual || cheio;
        const para = depois[cor];
        console.log(`${String(p.nome).slice(0, 40).padEnd(40)} cor ${cor.slice(0, 18).padEnd(18)} ${de} -> ${para ? `${para.preco} (${para.regra})` : `${especial ?? cheio} (preco do modelo)`}`);
      }
    }
    gravar.push({ produto_id: id, preco_especial: especial, preco_por_cor: mapaNovo ?? null, atualizado_em: new Date().toISOString() });
  }
  if (!soConferir && gravar.length) {
    const { error } = await supabase.from("produtos_site").upsert(gravar, { onConflict: "produto_id" });
    if (error) throw new Error(`Falha ao gravar: ${error.code}`);
  }
  console.log(`${soConferir ? "Conferencia" : "Gravado"}: ${gravar.length} pecas Foxton com preco novo`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.slice(0, 200) : "erro");
  process.exit(1);
});
