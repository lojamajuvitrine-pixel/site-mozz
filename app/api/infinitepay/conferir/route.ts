import { NextRequest, NextResponse } from "next/server";
import { confirmarPagamentoInfinitePay } from "@/lib/infinitepay";

export const dynamic = "force-dynamic";

// A pagina para onde a cliente volta depois de pagar na InfinitePay (/checkout/infinitepay) chama
// esta rota com os identificadores que vieram na URL. Faz a MESMA conferencia do aviso automatico
// (lib/infinitepay.ts), para o pedido sair mesmo se o aviso atrasar. Devolve so' a situacao.
export async function POST(request: NextRequest) {
  let corpo: Record<string, unknown> = {};
  try {
    corpo = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ situacao: "desconhecido" }, { status: 400 });
  }
  const situacao = await confirmarPagamentoInfinitePay({
    orderNsu: corpo.orderNsu,
    transactionNsu: corpo.transactionNsu,
    slug: corpo.slug,
    reciboUrl: corpo.reciboUrl
  });
  return NextResponse.json({ situacao });
}
