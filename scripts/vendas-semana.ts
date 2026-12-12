// Vendas da LOJA FISICA por vendedora num periodo (so' leitura do Bling) - base das comissoes
// semanais das vendedoras (pedido do Brunno em 11/12/2026). O assistente grava o periodo na tabela
// vendas_semana do Supabase e dispara o workflow venda-manual.yml (modo vendas-semana) so' com o
// id. O resultado (totais por vendedora, por loja e por situacao) volta pra propria linha; o log
// publico nao mostra nomes nem valores.
//
// Loja fisica = as lojas do Bling listadas na coluna lojas_fisicas da linha (o resto - site
// 206369243, Soma Place, Mercado Livre - aparece so' no detalhe por loja). Cancelados ficam de fora.
//
// Uso: tsx scripts/vendas-semana.ts <id>
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { createClient } from "@supabase/supabase-js";
import { buscarPedidoVendaBling, listarPedidosVendaPeriodoBling, listarVendedoresBling } from "../lib/bling";

const pausa = () => new Promise((r) => setTimeout(r, 380)); // Bling: no maximo 3 requisicoes/s

type Soma = { pedidos: number; total: number; totalProdutos: number };
const nova = (): Soma => ({ pedidos: 0, total: 0, totalProdutos: 0 });
const arred = (n: number) => Math.round(n * 100) / 100;

async function main() {
  const [id] = process.argv.slice(2);
  if (!id) throw new Error("Uso: tsx scripts/vendas-semana.ts <id>");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Supabase nao configurado");
  const supabase = createClient(url, chave);

  const { data: linha, error } = await supabase.from("vendas_semana").select("*").eq("id", id).single();
  if (error || !linha) throw new Error("Periodo nao encontrado");

  // nomes dos vendedores pelo id
  const vendedores = await listarVendedoresBling();
  const nomeVendedor = new Map<number, string>(vendedores.map((v) => [v.id, v.contato?.nome ?? String(v.id)]));

  // lista os pedidos do periodo
  const lista: Array<{ id: number; loja?: { id?: number }; situacao?: { id?: number; valor?: number } }> = [];
  for (let pagina = 1; pagina <= 20; pagina++) {
    await pausa();
    const lote = await listarPedidosVendaPeriodoBling({ pagina, dataInicial: String(linha.de), dataFinal: String(linha.ate) });
    lista.push(...lote);
    if (lote.length < 100) break;
  }

  // lojas que contam como loja fisica: coluna lojas_fisicas da linha (ids das lojas no Bling);
  // sem ela, so' pedido sem loja vinculada
  const lojasFisicas = new Set<string>(((linha.lojas_fisicas as number[] | null) ?? [0]).map(String));
  const porVendedora: Record<string, Soma> = {};
  const porLojaVendedora: Record<string, Record<string, Soma>> = {};
  const porSituacao: Record<string, number> = {};
  const pedidosPorVendedora: Record<string, Array<Record<string, unknown>>> = {};

  for (const resumo of lista) {
    await pausa();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p: any = await buscarPedidoVendaBling(resumo.id);
    const loja = String(p.loja?.id ?? 0);
    const situacao = `${p.situacao?.id ?? "?"}/${p.situacao?.valor ?? "?"}`;
    porSituacao[situacao] = (porSituacao[situacao] ?? 0) + 1;
    if (p.situacao?.valor === 2) continue; // cancelado
    const vendedora = p.vendedor?.id ? nomeVendedor.get(p.vendedor.id) ?? String(p.vendedor.id) : "(sem vendedor)";
    const somar = (s: Soma) => {
      s.pedidos++;
      s.total += Number(p.total ?? 0);
      s.totalProdutos += Number(p.totalProdutos ?? 0);
    };
    porLojaVendedora[loja] ??= {};
    porLojaVendedora[loja][vendedora] ??= nova();
    somar(porLojaVendedora[loja][vendedora]);
    if (lojasFisicas.has(loja)) {
      porVendedora[vendedora] ??= nova();
      somar(porVendedora[vendedora]);
      pedidosPorVendedora[vendedora] ??= [];
      pedidosPorVendedora[vendedora].push({
        numero: p.numero,
        data: p.data,
        total: Number(p.total ?? 0),
        cliente: String(p.contato?.nome ?? "").split(" ")[0],
        situacao,
      });
    }
  }

  const arredondar = (s: Soma) => {
    s.total = arred(s.total);
    s.totalProdutos = arred(s.totalProdutos);
  };
  Object.values(porVendedora).forEach(arredondar);
  Object.values(porLojaVendedora).forEach((m) => Object.values(m).forEach(arredondar));

  await supabase.from("vendas_semana").update({
    resultado: { pedidosNoPeriodo: lista.length, lojasFisicas: [...lojasFisicas], porVendedora, pedidosPorVendedora, porLojaVendedora, porSituacao },
  }).eq("id", id);
  console.log(`Vendas da semana: ${lista.length} pedido(s) lidos - ver linha no Supabase`);
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
