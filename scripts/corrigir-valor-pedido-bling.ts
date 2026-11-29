// Corrige no Bling o valor dos itens de uma venda manual ja' lancada (29/11/2026, pedido do
// Brunno): ao trocar a loja do pedido a mao, o Bling voltou o preco cheio e a NF acusou
// divergencia. Usa o valor gravado em vendas_manuais.resultado.resumo.itens. Nada de dado
// pessoal no log (repositorio publico).
// Uso: tsx scripts/corrigir-valor-pedido-bling.ts <id1,id2,...>   (ids de vendas_manuais)
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });
import { createClient } from "@supabase/supabase-js";
import { corrigirValoresItensPedidoBling } from "../lib/bling";

async function main() {
  const ids = (process.argv[2] ?? "").split(",").filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (ids.length === 0) throw new Error("Uso: corrigir-valor-pedido-bling.ts <ids>");
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  let falhas = 0;
  for (const id of ids) {
    const { data: v } = await supabase.from("vendas_manuais").select("*").eq("id", id).single();
    if (!v?.bling_pedido_id) {
      console.log(`${id.slice(0, 8)}: sem pedido no Bling, pulando`);
      continue;
    }
    const valores: Record<string, number> = {};
    for (const i of v.resultado?.resumo?.itens ?? []) valores[String(i.produtoId)] = Number(i.valor);
    try {
      const r = await corrigirValoresItensPedidoBling(Number(v.bling_pedido_id), valores);
      const esperadoTotal = Math.round((r.totalDesejadoItens + Number(v.resultado?.resumo?.frete ?? 0)) * 100) / 100;
      const ok = Math.abs(r.total - esperadoTotal) < 0.01;
      console.log(`${id.slice(0, 8)}: itens ${JSON.stringify(r.depois.map((d) => d.valor))} desconto ${r.descontoAplicado} total ${r.total} esperado ${esperadoTotal} ${ok ? "OK" : "DIVERGENTE"}`);
      if (!ok) falhas++;
      await supabase.from("vendas_manuais").update({ resultado: { ...v.resultado, correcaoValor: { em: new Date().toISOString(), ...r, ok } } }).eq("id", id);
    } catch (erro) {
      falhas++;
      await supabase.from("vendas_manuais").update({ resultado: { ...v.resultado, correcaoValor: { erro: erro instanceof Error ? erro.message : String(erro) } } }).eq("id", id);
      console.log(`${id.slice(0, 8)}: erro - detalhe gravado na linha`);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  if (falhas) process.exit(1);
}
main();
