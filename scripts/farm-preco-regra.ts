// Farm: preco por cor pela regra do Brunno (19/12/2026) - ver lib/regraPrecoMarca.ts
// (precosPelaRegraFarm): 10% abaixo do que a Farm oferece onde ela tem a cor e o nosso tamanho,
// preco cheio onde ela nao tem mais, sem piso. Roda depois do robo de precos (workflow
// precos-oficiais.yml). Grava so' em produtos_site.preco_por_cor (e tira o preco especial das
// pecas que a regra passa a governar; o Outlet fica so' nas pecas com cor bem abaixo do cheio).
// Nunca mexe no preco do Bling. Uso: npx tsx scripts/farm-preco-regra.ts [conferir]
import { PRECO_MANUAL_IDS } from "../lib/precoManual";
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { precosPelaRegraFarm, type LeituraOficial, type PrecoDaRegra, type ProdutoDoCatalogo } from "../lib/regraPrecoMarca";
import { UNIFICACOES } from "../lib/unificacoes";

const soConferir = process.argv[2] === "conferir";

type Config = { produto_id: string; preco_especial: number | null; outlet: boolean | null; preco_por_cor: Record<string, PrecoDaRegra> | null };

function igual(a: Record<string, PrecoDaRegra> | null, b: Record<string, PrecoDaRegra>): boolean {
  if (!a) return false;
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
  return kb.every((k) => Number(a[k]?.preco) === b[k].preco && a[k]?.regra === b[k].regra && (a[k]?.outlet === true) === (b[k].outlet === true));
}

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const absorvidos = new Set(UNIFICACOES.flatMap((u) => u.absorver.map((a) => a.id)));
  const produtos = (JSON.parse(readFileSync("data/produtos.json", "utf8")) as (ProdutoDoCatalogo & { marca: string; temEstoque?: boolean })[]).filter(
    (p) => p.marca === "Farm" && p.temEstoque && !absorvidos.has(String(p.id))
  );
  const { data: oficiais, error: erroOficiais } = await supabase.from("precos_oficiais").select("produto_id, encontrado, por_cor").eq("marca", "Farm");
  if (erroOficiais) throw new Error(`Falha ao ler precos_oficiais: ${erroOficiais.code}`);
  const oficialPorId = new Map((oficiais ?? []).map((o) => [String(o.produto_id), o as unknown as LeituraOficial]));
  // site da Farm fora do ar ou mapa do site vazio: o robo grava "nao achada" em quase tudo. Nesse
  // caso nao aplica nada (a regra so' manteria os precos, mas melhor nem tocar com leitura ruim).
  const lidas = produtos.filter((p) => oficialPorId.has(String(p.id)));
  const achadas = lidas.filter((p) => oficialPorId.get(String(p.id))?.encontrado).length;
  if (lidas.length < produtos.length * 0.5) throw new Error(`robo leu so ${lidas.length} de ${produtos.length} pecas da Farm`);
  if (achadas < lidas.length * 0.5) throw new Error(`leitura da Farm suspeita: so ${achadas} de ${lidas.length} pecas achadas`);

  const { data: configs, error: erroConfigs } = await supabase
    .from("produtos_site")
    .select("produto_id, preco_especial, outlet, preco_por_cor")
    .in("produto_id", produtos.map((p) => String(p.id)));
  if (erroConfigs) throw new Error(`Falha ao ler produtos_site: ${erroConfigs.code}`);
  const configPorId = new Map(((configs ?? []) as Config[]).map((c) => [String(c.produto_id), c]));

  const gravar: { produto_id: string; preco_por_cor: Record<string, PrecoDaRegra>; preco_especial: null; outlet: boolean; atualizado_em: string }[] = [];
  for (const p of produtos) {
    const id = String(p.id);
    if (PRECO_MANUAL_IDS.has(id)) continue; // preco definido a mao pelo Brunno
    if (!oficialPorId.has(id)) continue;
    const config = configPorId.get(id);
    const cheio = Number(p.preco);
    const atualDaCor = (cor: string) => Number(config?.preco_por_cor?.[cor]?.preco) || Number(config?.preco_especial) || cheio;
    // cor que a regra so' mantem: segue no Outlet se ja' estava (pela marca da propria cor, quando
    // a peca ja' tem preco por cor; senao pela marca de outlet da peca)
    const outletDaCor = (cor: string) => (config?.preco_por_cor?.[cor] ? config.preco_por_cor[cor].outlet === true : !!config?.outlet);
    const mapa = precosPelaRegraFarm(p, oficialPorId.get(id), atualDaCor, outletDaCor);
    if (!mapa) continue;
    const outlet = Object.values(mapa).some((v) => v.outlet === true);
    if (igual(config?.preco_por_cor ?? null, mapa) && config?.preco_especial === null && !!config?.outlet === outlet) continue;
    for (const [cor, v] of Object.entries(mapa)) {
      const antes = atualDaCor(cor);
      if (antes !== v.preco) {
        console.log(`${String(p.nome).slice(0, 36).padEnd(36)} ${cor.slice(0, 8).padEnd(8)} ${antes} -> ${v.preco} (${v.regra}${v.outlet ? ", outlet" : ""})`);
      }
    }
    gravar.push({ produto_id: id, preco_por_cor: mapa, preco_especial: null, outlet, atualizado_em: new Date().toISOString() });
  }
  if (!soConferir && gravar.length) {
    const { error } = await supabase.from("produtos_site").upsert(gravar, { onConflict: "produto_id" });
    if (error) throw new Error(`Falha ao gravar: ${error.code}`);
  }
  console.log(`${soConferir ? "Conferencia" : "Gravado"}: ${gravar.length} pecas Farm com preco por cor novo`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.slice(0, 200) : "erro");
  process.exit(1);
});
