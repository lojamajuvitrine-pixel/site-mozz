// Vendas da LOJA FISICA por vendedora pra fechar a comissao semanal (so' leitura do Bling) -
// pedido do Brunno em 11/12/2026. O assistente grava a semana na tabela vendas_semana do Supabase e
// dispara o workflow venda-manual.yml (modo vendas-semana) so' com o id. O resultado volta pra
// propria linha; o log publico nao mostra nomes nem valores.
//
// Regras (Brunno, 11/12/2026):
// - so' conta pedido "Atendido" (situacao valor 1) das lojas fisicas (coluna lojas_fisicas);
// - pedido que estava "Em aberto" e foi atendido depois entra na semana em que foi atendido:
//   por isso olha desde janela_de (algumas semanas pra tras) e ignora os pedidos que ja estao na
//   tabela comissao_pedidos (ja comissionados). Quem grava em comissao_pedidos e' o assistente,
//   depois que o Brunno aprova o fechamento.
//
// Uso: tsx scripts/vendas-semana.ts <id>
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { createClient } from "@supabase/supabase-js";
import { buscarPedidoVendaBling, listarPedidosVendaPeriodoBling, listarVendedoresBling } from "../lib/bling";

const pausa = () => new Promise((r) => setTimeout(r, 380)); // Bling: no maximo 3 requisicoes/s
const arred = (n: number) => Math.round(n * 100) / 100;

type ResumoPedido = {
  id: number;
  numero?: number | string;
  data?: string;
  total?: number;
  loja?: { id?: number };
  situacao?: { id?: number; valor?: number };
};

async function main() {
  const [id] = process.argv.slice(2);
  if (!id) throw new Error("Uso: tsx scripts/vendas-semana.ts <id>");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Supabase nao configurado");
  const supabase = createClient(url, chave);

  const { data: linha, error } = await supabase.from("vendas_semana").select("*").eq("id", id).single();
  if (error || !linha) throw new Error("Semana nao encontrada");

  const lojasFisicas = new Set<string>(((linha.lojas_fisicas as number[] | null) ?? [0]).map(String));
  const janelaDe = String(linha.janela_de ?? linha.de);

  // pedidos ja comissionados (nao entram de novo)
  const { data: jaPagos } = await supabase.from("comissao_pedidos").select("numero");
  const comissionados = new Set<string>((jaPagos ?? []).map((x: { numero: string }) => String(x.numero)));

  const vendedores = await listarVendedoresBling();
  const nomeVendedor = new Map<number, string>(vendedores.map((v) => [v.id, v.contato?.nome ?? String(v.id)]));

  // lista os pedidos da janela e ja' filtra: loja fisica + atendido + ainda nao comissionado
  const candidatos: ResumoPedido[] = [];
  const emAberto: Array<Record<string, unknown>> = [];
  for (let pagina = 1; pagina <= 40; pagina++) {
    await pausa();
    const lote = (await listarPedidosVendaPeriodoBling({
      pagina,
      dataInicial: janelaDe,
      dataFinal: String(linha.ate),
    })) as ResumoPedido[];
    for (const p of lote) {
      if (!lojasFisicas.has(String(p.loja?.id ?? 0))) continue;
      if (comissionados.has(String(p.numero))) continue;
      if (p.situacao?.valor === 1) candidatos.push(p);
      else if (p.situacao?.valor !== 2)
        emAberto.push({ numero: String(p.numero), data: p.data, total: p.total, situacao: p.situacao?.id });
    }
    if (lote.length < 100) break;
  }

  // detalhe so' dos candidatos (pra saber a vendedora)
  const porVendedora: Record<string, { pedidos: number; total: number; lista: Array<Record<string, unknown>> }> = {};
  for (const resumo of candidatos) {
    await pausa();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p: any = await buscarPedidoVendaBling(resumo.id);
    const vendedora = p.vendedor?.id ? nomeVendedor.get(p.vendedor.id) ?? String(p.vendedor.id) : "(sem vendedor)";
    porVendedora[vendedora] ??= { pedidos: 0, total: 0, lista: [] };
    porVendedora[vendedora].pedidos++;
    porVendedora[vendedora].total += Number(p.total ?? 0);
    porVendedora[vendedora].lista.push({
      numero: String(p.numero),
      data: p.data,
      total: Number(p.total ?? 0),
      cliente: String(p.contato?.nome ?? "").split(" ")[0],
      daSemana: String(p.data) >= String(linha.de), // false = pedido antigo atendido so' agora
    });
  }
  Object.values(porVendedora).forEach((v) => (v.total = arred(v.total)));

  await supabase
    .from("vendas_semana")
    .update({
      resultado: { janela: [janelaDe, linha.ate], lojasFisicas: [...lojasFisicas], porVendedora, emAbertoNaJanela: emAberto },
    })
    .eq("id", id);
  console.log(`Vendas da semana: ${candidatos.length} pedido(s) atendidos a comissionar - ver linha no Supabase`);
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
