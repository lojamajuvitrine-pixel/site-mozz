import { NextRequest, NextResponse } from "next/server";
import {
  criarPreferenciaPagamento,
  ErroValidacaoPedido,
  type ClienteCheckout,
  type FreteEscolhido,
  type ItemCarrinho
} from "@/lib/mercadopago";
import { registrarTentativaPagamento } from "@/lib/tentativasPagamento";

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
    // E-mail e telefone obrigatorios desde 31/08/2026 - ver comentario em ClienteCheckout
    // (lib/mercadopago.ts). Revalidado com mais rigor (formato/CPF) la' dentro de
    // criarPreferenciaPagamento - essa checagem aqui e' so' a primeira barreira.
    if (!body.cliente?.email || !body.cliente?.telefone) {
      return NextResponse.json({ erro: "E-mail e telefone são obrigatórios" }, { status: 400 });
    }

    const numeroPedido = `MOZZ-${Date.now()}`;
    const preferencia = await criarPreferenciaPagamento(
      body.itens,
      numeroPedido,
      body.cliente,
      body.frete,
      body.cupomCodigo,
      body.creditoSolicitado
    );

    // 28/12/2026: este caminho (cliente levada pra pagina do Mercado Pago) nao era gravado -
    // uma sacola de R$ 411 parou aqui sem deixar rastro em pagamento_tentativas.
    await registrarTentativaPagamento({
      numeroPedido,
      metodo: "mercado_pago",
      resultado: "enviada_ao_mercado_pago",
      valor: body.itens.reduce((soma, item) => soma + item.produto.preco * item.quantidade, 0)
    });

    return NextResponse.json({
      initPoint: preferencia.init_point,
      numeroPedido
    });
  } catch (erro) {
    // ErroValidacaoPedido = o pedido nao pode seguir por um motivo que a cliente precisa
    // saber (endereco incompleto, tamanho sem estoque, produto que saiu do catalogo) - mostra
    // a mensagem real. Qualquer outro erro (Mercado Pago fora do ar, bug) continua generico,
    // pra nao vazar detalhe tecnico pro cliente.
    await registrarTentativaPagamento({
      numeroPedido: null,
      metodo: "mercado_pago",
      resultado: erro instanceof ErroValidacaoPedido ? "erro_validacao" : "erro_no_servidor",
      motivo: erro instanceof Error ? erro.message : "erro desconhecido"
    });
    if (erro instanceof ErroValidacaoPedido) {
      return NextResponse.json({ erro: erro.message }, { status: 400 });
    }
    console.error("Erro ao criar preferencia Mercado Pago:", erro);
    return NextResponse.json({ erro: "Nao foi possivel iniciar o pagamento" }, { status: 500 });
  }
}
