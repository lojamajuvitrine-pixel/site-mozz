import { NextRequest, NextResponse } from "next/server";
import { ErroValidacaoPedido, type ClienteCheckout, type FreteEscolhido, type ItemCarrinho } from "@/lib/mercadopago";
import { criarLinkInfinitePay } from "@/lib/infinitepay";
import { registrarTentativaPagamento } from "@/lib/tentativasPagamento";

export const dynamic = "force-dynamic";

// Cria o link de pagamento da InfinitePay para o pedido da sacola (01/01/2027 - ver
// lib/infinitepay.ts). Mesmo corpo de /api/mercadopago/criar-preferencia; precos, frete, cupom e
// credito sao recalculados no servidor.
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      itens: ItemCarrinho[];
      cupomCodigo?: string;
      cliente: ClienteCheckout;
      frete?: FreteEscolhido;
      creditoSolicitado?: number;
    };

    if (!body.itens || body.itens.length === 0) {
      return NextResponse.json({ erro: "Carrinho vazio" }, { status: 400 });
    }
    if (!body.cliente?.nomeCompleto || !body.cliente?.cpf) {
      return NextResponse.json({ erro: "Nome completo e CPF são obrigatórios" }, { status: 400 });
    }
    if (!body.cliente?.email || !body.cliente?.telefone) {
      return NextResponse.json({ erro: "E-mail e telefone são obrigatórios" }, { status: 400 });
    }

    const numeroPedido = `MOZZ-${Date.now()}`;
    const link = await criarLinkInfinitePay(
      body.itens,
      numeroPedido,
      body.cliente,
      body.frete,
      body.cupomCodigo,
      body.creditoSolicitado
    );

    await registrarTentativaPagamento({
      numeroPedido,
      metodo: "infinitepay",
      resultado: "enviada_a_infinitepay",
      // quem paga a taxa do cartao a' vista neste link (loja = com a chave e assured_installments)
      motivo: `taxa a vista: ${link.taxaAVista}`,
      valor: link.valorTotal
    });

    return NextResponse.json({ url: link.url, numeroPedido });
  } catch (erro) {
    await registrarTentativaPagamento({
      numeroPedido: null,
      metodo: "infinitepay",
      resultado: erro instanceof ErroValidacaoPedido ? "erro_validacao" : "erro_no_servidor",
      motivo: erro instanceof Error ? erro.message : "erro desconhecido"
    });
    if (erro instanceof ErroValidacaoPedido) {
      return NextResponse.json({ erro: erro.message }, { status: 400 });
    }
    console.error("Erro ao criar link da InfinitePay:", erro instanceof Error ? erro.message : erro);
    return NextResponse.json({ erro: "Não foi possível iniciar o pagamento" }, { status: 500 });
  }
}
