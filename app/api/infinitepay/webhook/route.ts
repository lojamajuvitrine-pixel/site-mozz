import { NextRequest, NextResponse } from "next/server";
import { confirmarPagamentoInfinitePay } from "@/lib/infinitepay";

export const dynamic = "force-dynamic";

// A InfinitePay chama esta rota quando um link de pagamento e' pago (01/01/2027 - ver
// lib/infinitepay.ts). O aviso nao tem assinatura: nada do corpo e' confiado. So' os tres
// identificadores sao usados, para conferir o pagamento direto na InfinitePay.
//
// Resposta: 200 quando nao ha' mais nada a fazer (pago, ainda nao pago, pedido desconhecido ou
// ja' em criacao). 500 so' quando a criacao do pedido falhou no meio - ai' a InfinitePay tenta de
// novo, e a conferencia e' segura para repetir.
export async function POST(request: NextRequest) {
  let corpo: Record<string, unknown> = {};
  try {
    corpo = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ recebido: true });
  }

  const resultado = await confirmarPagamentoInfinitePay({
    orderNsu: corpo.order_nsu,
    transactionNsu: corpo.transaction_nsu,
    slug: corpo.invoice_slug ?? corpo.slug,
    reciboUrl: corpo.receipt_url
  });
  console.log(`Webhook InfinitePay: pedido ${typeof corpo.order_nsu === "string" ? corpo.order_nsu.slice(0, 30) : "?"} -> ${resultado}`);

  if (resultado === "erro") return NextResponse.json({ erro: "tentar de novo" }, { status: 500 });
  return NextResponse.json({ recebido: true });
}
