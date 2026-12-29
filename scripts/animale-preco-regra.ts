// Animale: preco por cor pela regra aprovada pelo Brunno em 29/12/2026 - ver
// lib/regraPrecoAnimale.ts. Roda depois do robo de precos (workflow precos-oficiais.yml).
// Grava so' em produtos_site.preco_por_cor, e so' as cores que a regra decide. Diferente da NV:
// - NAO tira preco especial nem outlet: peca com preco definido a mao (saldao, outlet, testes)
//   fica fora da regra, e as cores "animale-*" que ela tivesse saem;
// - cor com preco "manual" no preco por cor e' preservada.
// Nunca mexe no preco do Bling. Uso: npx tsx scripts/animale-preco-regra.ts [conferir]
import { PRECO_MANUAL_IDS } from "../lib/precoManual";
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { precosPelaRegraAnimale, type LeituraAnimale } from "../lib/regraPrecoAnimale";
import type { ProdutoDoCatalogo } from "../lib/regraPrecoMarca";
import { UNIFICACOES } from "../lib/unificacoes";

const soConferir = process.argv[2] === "conferir";
const DA_REGRA = new Set(["animale-10", "animale-nao-tem", "piso"]);

type Entrada = { preco: number; regra?: string; anuncio?: boolean; outlet?: boolean };
type Config = { produto_id: string; preco_especial: number | null; outlet: boolean | null; preco_por_cor: Record<string, Entrada> | null };

function igual(a: Record<string, Entrada>, b: Record<string, Entrada>): boolean {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
  return kb.every((k) => Number(a[k]?.preco) === Number(b[k].preco) && a[k]?.regra === b[k].regra && (a[k]?.anuncio === false) === (b[k].anuncio === false));
}

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const absorvidos = new Set(UNIFICACOES.flatMap((u) => u.absorver.map((a) => a.id)));
  const produtos = (JSON.parse(readFileSync("data/produtos.json", "utf8")) as (ProdutoDoCatalogo & { marca: string; imagem?: string | null; temEstoque?: boolean })[]).filter(
    (p) => p.marca === "Animale" && p.imagem && p.temEstoque && !absorvidos.has(String(p.id))
  );
  const { data: oficiais, error: erroOficiais } = await supabase.from("precos_oficiais").select("produto_id, encontrado, por_cor").eq("marca", "Animale");
  if (erroOficiais) throw new Error(`Falha ao ler precos_oficiais: ${erroOficiais.code}`);
  // sem leitura do robo nao aplica nada: "nao achei" tiraria o preco da regra de todas as pecas
  if (!oficiais || oficiais.length === 0) throw new Error("precos_oficiais sem linhas da Animale");
  // site da Animale fora do ar ou mapa do site vazio: o robo grava "nao achada" em quase tudo
  const achadas = oficiais.filter((o) => o.encontrado).length;
  if (achadas < oficiais.length * 0.5) throw new Error(`leitura da Animale suspeita: so ${achadas} de ${oficiais.length} pecas achadas`);
  const oficialPorId = new Map(oficiais.map((o) => [String(o.produto_id), o as unknown as LeituraAnimale]));
  const { data: configs, error: erroConfigs } = await supabase
    .from("produtos_site")
    .select("produto_id, preco_especial, outlet, preco_por_cor")
    .in("produto_id", produtos.map((p) => String(p.id)));
  if (erroConfigs) throw new Error(`Falha ao ler produtos_site: ${erroConfigs.code}`);
  const configPorId = new Map(((configs ?? []) as Config[]).map((c) => [String(c.produto_id), c]));

  const gravar: { produto_id: string; preco_por_cor: Record<string, Entrada> | null; atualizado_em: string }[] = [];
  let decididas = 0;
  let semTamanhoLa = 0;
  for (const p of produtos) {
    const id = String(p.id);
    if (PRECO_MANUAL_IDS.has(id)) continue; // preco definido a mao pelo Brunno
    if (!oficialPorId.has(id)) continue; // peca que o robo ainda nao leu fica como esta'
    const config = configPorId.get(id);
    const atual = config?.preco_por_cor ?? {};
    const cheio = Number(p.preco);
    const precoAMao = (config?.preco_especial ?? null) !== null || !!config?.outlet;
    const atualDaCor = (cor: string) => Number(atual[cor]?.preco) || cheio;
    const novo: Record<string, Entrada> = {};
    for (const [cor, v] of Object.entries(atual)) {
      if (!DA_REGRA.has(String(v?.regra))) novo[cor] = v; // preco "manual" por cor fica
    }
    if (!precoAMao) {
      const daRegra = precosPelaRegraAnimale(p, oficialPorId.get(id), atualDaCor);
      decididas += Object.keys(daRegra).length;
      semTamanhoLa += Object.values(daRegra).filter((v) => v.regra === "animale-nao-tem").length;
      Object.assign(novo, daRegra);
    }
    if (igual(atual, novo)) continue;
    for (const cor of new Set([...Object.keys(atual), ...Object.keys(novo)])) {
      const antes = atualDaCor(cor);
      const depois = Number(novo[cor]?.preco) || cheio;
      if (antes !== depois || novo[cor]?.anuncio === false) {
        console.log(`${String(p.nome).slice(0, 34).padEnd(34)} ${cor.slice(0, 18).padEnd(18)} ${antes} -> ${depois} (${novo[cor]?.regra ?? "fora da regra"}${novo[cor]?.anuncio === false ? ", fora do anuncio" : ""})`);
      }
    }
    gravar.push({ produto_id: id, preco_por_cor: Object.keys(novo).length > 0 ? novo : null, atualizado_em: new Date().toISOString() });
  }
  // leitura de tamanhos suspeita: a Animale "sem o nosso tamanho" em quase tudo de uma vez so'
  // acontece se a leitura da pagina quebrou. Nesse caso nao grava, para nao subir tudo a preco cheio.
  if (decididas >= 20 && semTamanhoLa > decididas * 0.7) throw new Error(`leitura de tamanhos suspeita: ${semTamanhoLa} de ${decididas} cores sem o nosso tamanho na Animale`);
  if (!soConferir && gravar.length) {
    const { error } = await supabase.from("produtos_site").upsert(gravar, { onConflict: "produto_id" });
    if (error) throw new Error(`Falha ao gravar: ${error.code}`);
  }
  console.log(`${soConferir ? "Conferencia" : "Gravado"}: ${gravar.length} pecas Animale com preco por cor novo`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.slice(0, 200) : "erro");
  process.exit(1);
});
