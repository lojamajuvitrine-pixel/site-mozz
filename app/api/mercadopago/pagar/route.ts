import { NextRequest, NextResponse } from "next/server";
import {
  criarPagamentoCartao,
  criarPagamentoPix,
  ErroValidacaoPedido,
  mensagemRecusaCartao,
  type ClienteCheckout,
  type DadosCartao,
  type FreteEscolhido,
  type ItemCarrinho
} from "@/lib/mercadopago";
import { alertarPagamentoRecusado } from "@/lib/alertasLoja";
import { registrarTentativaPagamento } from "@/lib/tentativasPagamento";

// Pagamento DENTRO do site (16/10/2026) - Pix (devolve o QR Code pra mostrar na pagina) ou
// cartao (o token do cartao vem do Card Payment Brick do Mercado Pago; o numero do cartao
// nunca passa por aqui). Mesmas validacoes do criar-preferencia (ver lib/mercadopago.ts ->
// prepararPedido) e o mesmo webhook confirma o pedido depois (Bling, e-mail, etiqueta...).
export async function POST(request: NextRequest) {
  // guardados fora do try pra o registro da tentativa tambem sair quando der erro (26/12/2026)
  let metodoTentativa: "pix" | "cartao" | null = null;
  let numeroTentativa: string | null = null;
  let valorTentativa: number | null = null;
  try {
    const body = (await request.json()) as {
      metodo: "pix" | "cartao";
      itens: ItemCarrinho[];
      cupomCodigo?: string;
      cliente: ClienteCheckout;
      frete?: FreteEscolhido;
      creditoSolicitado?: number;
      valorEsperado?: number;
      cartao?: DadosCartao;
      sessaoDispositivo?: string;
    };

    if (body.metodo !== "pix" && body.metodo !== "cartao") {
      return NextResponse.json({ erro: "Forma de pagamento inválida" }, { status: 400 });
    }
    if (!body.itens || body.itens.length === 0) {
      return NextResponse.json({ erro: "Carrinho vazio" }, { status: 400 });
    }
    if (!body.cliente?.nomeCompleto || !body.cliente?.cpf || !body.cliente?.email || !body.cliente?.telefone) {
      return NextResponse.json({ erro: "Preencha seus dados antes de pagar" }, { status: 400 });
    }

    const numeroPedido = `MOZZ-${Date.now()}`;
    metodoTentativa = body.metodo;
    numeroTentativa = numeroPedido;
    valorTentativa =
      typeof body.valorEsperado === "number"
        ? body.valorEsperado
        : body.itens.reduce((soma, item) => soma + item.produto.preco * item.quantidade, 0);

    if (body.metodo === "pix") {
      const pix = await criarPagamentoPix(
        body.itens,
        numeroPedido,
        body.cliente,
        body.frete,
        body.cupomCodigo,
        body.creditoSolicitado,
        body.valorEsperado
      );
      await registrarTentativaPagamento({ numeroPedido, metodo: "pix", resultado: "pix_gerado", valor: valorTentativa });
      return NextResponse.json({ numeroPedido, ...pix });
    }

    const cartao = await criarPagamentoCartao(
      body.itens,
      numeroPedido,
      body.cliente,
      body.cartao as DadosCartao,
      body.frete,
      body.cupomCodigo,
      body.creditoSolicitado,
      body.valorEsperado,
      typeof body.sessaoDispositivo === "string" ? body.sessaoDispositivo.slice(0, 200) : undefined
    );
    // Acompanhamento da aprovacao (sem dado pessoal): motivo da recusa e se o Device ID chegou.
    console.log("[pagamento-cartao]", JSON.stringify({ status: cartao.status, detalhe: cartao.statusDetalhe, deviceId: typeof body.sessaoDispositivo === "string" && body.sessaoDispositivo.length > 0 }));
    await registrarTentativaPagamento({
      numeroPedido,
      metodo: "cartao",
      resultado: cartao.desafio3ds ? "banco_pediu_confirmacao" : String(cartao.status ?? "sem_status"),
      motivo: cartao.statusDetalhe ?? null,
      valor: valorTentativa,
      parcelas: (body.cartao as DadosCartao | undefined)?.parcelas ?? null,
      temDeviceId: typeof body.sessaoDispositivo === "string" && body.sessaoDispositivo.length > 0
    });
    // Cartao recusado: alerta na hora para o Brunno chamar a cliente no WhatsApp (06/12/2026).
    if (cartao.status === "rejected") {
      await alertarPagamentoRecusado({
        nome: body.cliente.nomeCompleto,
        email: body.cliente.email,
        telefone: body.cliente.telefone,
        valor:
          typeof body.valorEsperado === "number"
            ? body.valorEsperado
            : body.itens.reduce((soma, item) => soma + item.produto.preco * item.quantidade, 0),
        itens: body.itens.map((item) => ({ nome: item.produto.nome, cor: item.cor, tamanho: item.tamanho, quantidade: item.quantidade })),
        motivo: mensagemRecusaCartao(cartao.statusDetalhe)
      });
    }
    return NextResponse.json({
      numeroPedido,
      pagamentoId: cartao.pagamentoId,
      status: cartao.status,
      mensagem: cartao.status === "rejected" ? mensagemRecusaCartao(cartao.statusDetalhe) : null,
      // banco pediu confirmacao (3DS): a tela mostra a janela do banco em vez de ir pro resultado
      desafio3ds: cartao.desafio3ds
    });
  } catch (erro) {
    if (metodoTentativa) {
      await registrarTentativaPagamento({
        numeroPedido: numeroTentativa,
        metodo: metodoTentativa,
        resultado: erro instanceof ErroValidacaoPedido ? "erro_validacao" : "erro_no_servidor",
        motivo: erro instanceof Error ? erro.message : "erro desconhecido",
        valor: valorTentativa
      });
    }
    if (erro instanceof ErroValidacaoPedido) {
      return NextResponse.json({ erro: erro.message }, { status: 400 });
    }
    console.error("Erro ao criar pagamento Mercado Pago:", erro);
    return NextResponse.json(
      { erro: "Não foi possível processar o pagamento agora. Tente de novo em instantes." },
      { status: 500 }
    );
  }
}
