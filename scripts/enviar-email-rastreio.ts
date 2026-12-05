// Dispara o e-mail "seu pedido foi enviado" de um pedido que ja' tem codigo de rastreio
// (05/12/2026) - o mesmo do botao "Enviar e-mail de rastreio" do /admin/pedidos, para quando o
// Brunno pede pelo chat. Uso: npx tsx scripts/enviar-email-rastreio.ts MANUAL-XXXXXXXX
// Nunca manda duas vezes (lib/emailRastreio.ts confere pedidos.email_rastreio_enviado_em).
import { enviarEmailRastreioPedido } from "../lib/emailRastreio";

async function main() {
  const numeroPedido = (process.argv[2] ?? "").trim();
  if (!/^(MOZZ|MANUAL)-[A-Z0-9]+$/.test(numeroPedido)) throw new Error("numero de pedido invalido");
  const resultado = await enviarEmailRastreioPedido(numeroPedido);
  console.log(resultado.ok ? `E-mail de rastreio: enviado (${numeroPedido})` : `E-mail de rastreio: nao enviado - ${resultado.motivo}`);
  if (!resultado.ok) process.exit(1);
}

main().catch((erro) => {
  console.error("Erro:", erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
