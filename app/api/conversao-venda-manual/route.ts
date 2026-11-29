import { NextRequest, NextResponse } from "next/server";
import { enviarCompraGA4 } from "@/lib/ga4";

// Venda fechada no WhatsApp que comecou no site (29/11/2026) - avisa o Google Analytics (e, por
// ele, o Google Ads) que aquele carrinho virou venda. Sem isso o Google so' via as vendas pagas no
// site pelo Mercado Pago e achava que os cliques dessas clientes nao davam em nada.
//
// Quem chama e' o scripts/venda-manual.ts, logo depois de lancar a venda no Bling, so' com o id da
// linha em vendas_manuais. Nao precisa de senha porque nao da' pra fazer nada alem do que o
// proprio lancamento faria: so' envia se a venda ja' estiver lancada, se tiver vindo de um
// carrinho do site, e uma vez so' (ga_enviado_em marca o envio - chamar de novo nao duplica).
// O valor e os itens vem do pedido MANUAL-... gravado no painel, nunca do corpo da requisicao.

const PRAZO_DIAS = 7;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ erro: "id invalido" }, { status: 400 });

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !chave) return NextResponse.json({ erro: "servidor sem configuracao" }, { status: 500 });
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(url, chave, { auth: { persistSession: false } });

    const { data: venda } = await supabase
      .from("vendas_manuais")
      .select("id, status, checkout_id, resultado, criado_em, ga_enviado_em")
      .eq("id", id)
      .maybeSingle();
    if (!venda) return NextResponse.json({ erro: "venda nao encontrada" }, { status: 404 });
    if (venda.status !== "lancado") return NextResponse.json({ ignorado: "venda ainda nao lancada" });
    if (venda.ga_enviado_em) return NextResponse.json({ ignorado: "ja enviada" });
    if (!venda.checkout_id) return NextResponse.json({ ignorado: "venda nao veio de um carrinho do site" });
    if (Date.now() - new Date(venda.criado_em).getTime() > PRAZO_DIAS * 86_400_000) {
      return NextResponse.json({ ignorado: "venda antiga demais" });
    }

    const numeroPedido = (venda.resultado as { numeroPedidoLoja?: string } | null)?.numeroPedidoLoja;
    if (!numeroPedido) return NextResponse.json({ ignorado: "sem numero do pedido" });
    const { data: pedido } = await supabase
      .from("pedidos")
      .select("valor_total, frete, itens")
      .eq("numero_pedido", numeroPedido)
      .maybeSingle();
    if (!pedido) return NextResponse.json({ ignorado: "pedido nao esta no painel" });

    const { data: checkout } = await supabase
      .from("checkouts")
      .select("ga_client_id, ga_session_id")
      .eq("id", venda.checkout_id)
      .maybeSingle();

    // marca antes de enviar: se duas chamadas chegarem juntas, so' uma passa daqui
    const { data: marcada } = await supabase
      .from("vendas_manuais")
      .update({ ga_enviado_em: new Date().toISOString() })
      .eq("id", id)
      .is("ga_enviado_em", null)
      .select("id");
    if (!marcada || marcada.length === 0) return NextResponse.json({ ignorado: "ja enviada" });

    const itens = Array.isArray(pedido.itens) ? pedido.itens : [];
    await enviarCompraGA4({
      numeroPedido,
      valorTotal: Number(pedido.valor_total) || 0,
      frete: Number(pedido.frete) || 0,
      itens: itens.map((i: { id?: number | string; nome?: string; qtd?: number; valor?: number }) => ({
        id: i.id ?? 0,
        nome: i.nome ?? "",
        qtd: Number(i.qtd) || 1,
        valor: Number(i.valor) || 0
      })),
      gaClientId: checkout?.ga_client_id ?? undefined,
      gaSessionId: checkout?.ga_session_id ?? undefined
    });

    return NextResponse.json({ enviado: true, comVisitante: !!checkout?.ga_client_id });
  } catch (erro) {
    console.error("[conversao-venda-manual] erro:", erro);
    return NextResponse.json({ erro: "falha" }, { status: 500 });
  }
}
