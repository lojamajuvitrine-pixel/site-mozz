// NV: preco por cor pela regra do Brunno (19/12/2026) - ver lib/regraPrecoMarca.ts.
// Roda depois do robo de precos (workflow precos-oficiais.yml). Grava so' em
// produtos_site.preco_por_cor (e tira o preco especial e o outlet das pecas que a regra passa a
// governar). Nunca mexe no preco do Bling. Uso: npx tsx scripts/nv-preco-regra.ts [conferir]
// Outlet (19/12/2026, Brunno): a peca com cor no "piso" que segue abaixo do preco cheio (preco
// antigo de promocao) CONTINUA na pagina Outlet - sem isso ela ficava sem Outlet e sem anuncio.
import { PRECO_MANUAL_IDS } from "../lib/precoManual";
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { precosPelaRegraNv, type LeituraOficial, type PrecoDaRegra, type ProdutoDoCatalogo } from "../lib/regraPrecoMarca";
import { UNIFICACOES } from "../lib/unificacoes";

const soConferir = process.argv[2] === "conferir";

type Config = { produto_id: string; preco_especial: number | null; outlet: boolean | null; preco_por_cor: Record<string, PrecoDaRegra> | null };

function igual(a: Record<string, PrecoDaRegra> | null, b: Record<string, PrecoDaRegra>): boolean {
  if (!a) return false;
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
  return kb.every((k) => Number(a[k]?.preco) === b[k].preco && a[k]?.regra === b[k].regra && (a[k]?.anuncio === false) === (b[k].anuncio === false));
}

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const absorvidos = new Set(UNIFICACOES.flatMap((u) => u.absorver.map((a) => a.id)));
  const produtos = (JSON.parse(readFileSync("data/produtos.json", "utf8")) as (ProdutoDoCatalogo & { marca: string; imagem?: string | null; temEstoque?: boolean })[]).filter(
    (p) => p.marca === "NV" && p.imagem && p.temEstoque && !absorvidos.has(String(p.id))
  );
  const { data: oficiais, error: erroOficiais } = await supabase.from("precos_oficiais").select("produto_id, encontrado, por_cor").eq("marca", "NV");
  if (erroOficiais) throw new Error(`Falha ao ler precos_oficiais: ${erroOficiais.code}`);
  // sem leitura do robo nao aplica nada: "nao achei" viraria "a NV nao tem" e subiria tudo a preco cheio
  if (!oficiais || oficiais.length === 0) throw new Error("precos_oficiais sem linhas da NV");
  // site da NV fora do ar ou busca vazia: o robo grava "nao achada" em quase tudo. Nesse caso nao
  // aplica nada, para nao subir a loja inteira a preco cheio por causa de uma leitura ruim.
  const achadas = oficiais.filter((o) => o.encontrado).length;
  if (achadas < oficiais.length * 0.5) throw new Error(`leitura da NV suspeita: so ${achadas} de ${oficiais.length} pecas achadas`);
  const oficialPorId = new Map(oficiais.map((o) => [String(o.produto_id), o as unknown as LeituraOficial]));
  const { data: configs, error: erroConfigs } = await supabase
    .from("produtos_site")
    .select("produto_id, preco_especial, outlet, preco_por_cor")
    .in("produto_id", produtos.map((p) => String(p.id)));
  if (erroConfigs) throw new Error(`Falha ao ler produtos_site: ${erroConfigs.code}`);
  const configPorId = new Map(((configs ?? []) as Config[]).map((c) => [String(c.produto_id), c]));

  const gravar: { produto_id: string; preco_por_cor: Record<string, PrecoDaRegra>; preco_especial: null; outlet: boolean; atualizado_em: string }[] = [];
  for (const p of produtos) {
    const id = String(p.id);
    // peca que o robo ainda nao leu fica como esta' (so' entra na regra depois de lida)
    if (PRECO_MANUAL_IDS.has(id)) continue; // preco definido a mao pelo Brunno
    if (!oficialPorId.has(id)) continue;
    const config = configPorId.get(id);
    const cheio = Number(p.preco);
    const atualDaCor = (cor: string) => Number(config?.preco_por_cor?.[cor]?.preco) || Number(config?.preco_especial) || cheio;
    const mapa = precosPelaRegraNv(p, oficialPorId.get(id), atualDaCor);
    if (!mapa) continue;
    const outlet = Object.values(mapa).some((v) => v.regra === "piso" && v.preco < cheio);
    if (igual(config?.preco_por_cor ?? null, mapa) && config?.preco_especial === null && !!config?.outlet === outlet) continue;
    for (const [cor, v] of Object.entries(mapa)) {
      const antes = atualDaCor(cor);
      if (antes !== v.preco || v.anuncio === false) {
        console.log(`${String(p.nome).slice(0, 34).padEnd(34)} ${cor.slice(0, 18).padEnd(18)} ${antes} -> ${v.preco} (${v.regra}${v.anuncio === false ? ", fora do anuncio" : ""})`);
      }
    }
    gravar.push({ produto_id: id, preco_por_cor: mapa, preco_especial: null, outlet, atualizado_em: new Date().toISOString() });
  }
  if (!soConferir && gravar.length) {
    const { error } = await supabase.from("produtos_site").upsert(gravar, { onConflict: "produto_id" });
    if (error) throw new Error(`Falha ao gravar: ${error.code}`);
  }
  console.log(`${soConferir ? "Conferencia" : "Gravado"}: ${gravar.length} pecas NV com preco por cor novo`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.slice(0, 200) : "erro");
  process.exit(1);
});
