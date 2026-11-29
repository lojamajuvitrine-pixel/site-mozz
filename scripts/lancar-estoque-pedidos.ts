// Lanca no Bling o estoque dos pedidos do site que ficaram "Em andamento" sem baixar estoque
// (29/11/2026). Uso: tsx scripts/lancar-estoque-pedidos.ts <conferir|lancar> [dataInicial AAAA-MM-DD]
// Repositorio publico: o log mostra so' o numero do pedido, nada da cliente.
import { config } from "dotenv";
config({ path: ".env.local" });
import { lancarEstoquePedidoBling, listarPedidosSiteEmAndamentoBling } from "../lib/bling";

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  // "AAAA-MM-DD" ou "AAAA-MM-DD:N" (lanca so' os N primeiros - pra testar com 1 pedido)
  const [modo, arg = "2026-11-01"] = process.argv.slice(2);
  const [dataInicial, limiteTexto] = arg.split(":");
  const limite = limiteTexto ? Math.max(1, Number(limiteTexto) || 1) : Infinity;
  if ((modo !== "conferir" && modo !== "lancar") || !/^\d{4}-\d{2}-\d{2}$/.test(dataInicial)) {
    throw new Error("Uso: lancar-estoque-pedidos.ts <conferir|lancar> [AAAA-MM-DD]");
  }
  const pedidos = (await listarPedidosSiteEmAndamentoBling(dataInicial)).slice(0, limite);
  console.log(`${pedidos.length} pedido(s) do site "Em andamento" desde ${dataInicial}`);
  let lancados = 0, jaEstavam = 0, falhas = 0;
  for (const p of pedidos) {
    const rotulo = `${p.numero} (${p.numeroLoja ?? "-"})`;
    if (modo === "conferir") { console.log(`- ${rotulo}`); continue; }
    await dormir(800);
    try {
      const r = await lancarEstoquePedidoBling(p.id);
      if (r === "lancado") lancados++; else jaEstavam++;
      console.log(`- ${rotulo}: ${r === "lancado" ? "estoque lancado" : "ja estava lancado"}`);
    } catch (erro) {
      falhas++;
      const msg = erro instanceof Error ? erro.message : String(erro);
      console.log(`- ${rotulo}: FALHOU (${msg.replace(/\d{11}/g, "***").slice(0, 200)})`);
    }
  }
  if (modo === "lancar") console.log(`Resumo: ${lancados} lancado(s), ${jaEstavam} ja estavam, ${falhas} falha(s)`);
}

main().catch((erro) => { console.error(erro instanceof Error ? erro.message : erro); process.exit(1); });
