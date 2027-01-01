// Tudo o que o site faz quando um pagamento e' APROVADO de verdade: cria o pedido de venda no
// Bling, baixa o estoque, registra cupom e credito, salva em 'pedidos', avisa Analytics/Meta e
// manda o e-mail de confirmacao.
//
// 01/01/2027: criado para o pagamento pela InfinitePay (lib/infinitepay.ts). E' uma COPIA fiel
// dos passos de app/api/mercadopago/webhook/route.ts, feita assim de proposito: o caminho do
// Mercado Pago (Pix e cartao) estava vendendo no meio do Sale de Virada e nao foi tocado. Depois
// do sale, o webhook do Mercado Pago deve passar a chamar esta funcao e a copia de la' sair.
// Se mudar uma regra aqui, mude la' tambem (e vice-versa) ate' isso acontecer.
//
// Todos os passos sao idempotentes: chamar duas vezes para o mesmo numero de pedido nao duplica
// venda no Bling (reserva em controle_pedido_bling), nem pedido, nem e-mail.
import { createClient } from "@supabase/supabase-js";
import { criarPedidoVendaBling, lancarEstoquePedidoBling, type ItemPedidoBling } from "@/lib/bling";
import type { PedidoMetadata } from "@/lib/mercadopago";
import { CUPONS } from "@/lib/cupons";
import { clientePublico } from "@/lib/supabase/publico";
import { SUPABASE_CONFIGURADO } from "@/lib/supabase/config";
import { usarCredito, concederCashback } from "@/lib/creditos";
import { enviarEmailConfirmacaoPedido } from "@/lib/emailPedido";
import { ehEntregaExpressa, ehRetirada } from "@/lib/frete";
import { baixarEstoqueVenda } from "@/lib/estoqueGravacao";
import { enviarCompraGA4 } from "@/lib/ga4";
import { enviarCompraMeta } from "@/lib/metaCapi";

// "criado" e "duplicado" = pedido garantido. "em_andamento" = outra chamada esta' criando agora.
// "erro" = o Bling falhou; quem chamou deve tentar de novo depois (a reserva foi liberada).
export type ResultadoPedidoAprovado = "criado" | "duplicado" | "em_andamento" | "erro";

function clienteServico() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && chave ? createClient(url, chave, { auth: { persistSession: false } }) : null;
}

async function registrarUsoCupomSeNecessario(rotulo: string, codigoCupom: string | undefined, cpf: string): Promise<void> {
  if (!codigoCupom || !SUPABASE_CONFIGURADO) return;
  const cupom = CUPONS.find((c) => c.codigo.toUpperCase() === codigoCupom.toUpperCase());
  if (!cupom?.usoUnicoPorCpf) return;
  try {
    const { error } = await clientePublico().rpc("registrar_uso_cupom", { p_cupom_codigo: cupom.codigo, p_cpf: cpf });
    if (error) throw error;
  } catch (erro) {
    console.error(`${rotulo}: erro ao registrar uso do cupom ${codigoCupom}:`, erro);
  }
}

async function processarCreditoSeNecessario(pedido: PedidoMetadata, numeroPedidoLoja: string): Promise<void> {
  if (pedido.creditoAplicado > 0) {
    await usarCredito(pedido.cpf, pedido.creditoAplicado, numeroPedidoLoja);
  }
  const valorPago = pedido.itens.reduce((soma, item) => soma + item.valor * item.qtd, 0) + pedido.frete;
  await concederCashback(pedido.cpf, valorPago, numeroPedidoLoja);
}

async function salvarPedido(
  rotulo: string,
  pedido: PedidoMetadata,
  numeroPedidoLoja: string,
  cupomCodigo: string | undefined
): Promise<void> {
  if (!SUPABASE_CONFIGURADO) return;

  const subtotal = pedido.itens.reduce((soma, item) => soma + item.valor * item.qtd, 0);
  const valorTotal = Math.round((subtotal + pedido.frete) * 100) / 100;
  const formaEnvio: "correios" | "retirada" | "entrega_local" = !pedido.envio
    ? "retirada"
    : ehRetirada(pedido.envio)
      ? "retirada"
      : ehEntregaExpressa(pedido.envio)
        ? "entrega_local"
        : "correios";

  let inseriuAgora = false;
  try {
    const { data, error } = await clientePublico().rpc("salvar_pedido", {
      p_numero_pedido: numeroPedidoLoja,
      p_cpf: pedido.cpf,
      p_nome: pedido.nome,
      p_itens: pedido.itens,
      p_subtotal: subtotal,
      p_frete: pedido.frete,
      p_credito_aplicado: pedido.creditoAplicado,
      p_cupom_codigo: cupomCodigo ?? null,
      p_valor_total: valorTotal,
      p_forma_envio: formaEnvio,
      p_endereco: pedido.endereco,
      p_email: pedido.email
    });
    if (error) throw error;
    inseriuAgora = data === true;
    if (inseriuAgora && pedido.o) {
      const servico = clienteServico();
      if (servico) {
        const { error: erroOrigem } = await servico.from("pedidos").update({ origem: pedido.o }).eq("numero_pedido", numeroPedidoLoja);
        if (erroOrigem) console.error(`${rotulo}: erro ao gravar origem do pedido ${numeroPedidoLoja}:`, erroOrigem.message);
      }
    }
  } catch (erro) {
    console.error(`${rotulo}: erro ao salvar pedido ${numeroPedidoLoja} em 'pedidos':`, erro);
    return;
  }

  // Daqui para baixo, so' na PRIMEIRA vez que o pedido e' salvo (nunca num reenvio do aviso).
  if (!inseriuAgora) return;

  await baixarEstoqueVenda(pedido.itens.filter((item) => item.id > 0).map((item) => ({ id: item.id, qtd: item.qtd })));

  await enviarCompraGA4({
    numeroPedido: numeroPedidoLoja,
    valorTotal,
    frete: pedido.frete,
    itens: pedido.itens,
    gaClientId: pedido.ga?.c,
    gaSessionId: pedido.ga?.s
  });

  await enviarCompraMeta({
    numeroPedido: numeroPedidoLoja,
    valorTotal,
    itens: pedido.itens,
    email: pedido.email,
    telefone: pedido.telefone,
    cpf: pedido.cpf,
    endereco: pedido.endereco
  });

  await enviarEmailConfirmacaoPedido({
    emailCliente: pedido.email,
    nomeCliente: pedido.nome,
    numeroPedido: numeroPedidoLoja,
    itens: pedido.itens,
    subtotal,
    frete: pedido.frete,
    valorTotal,
    creditoAplicado: pedido.creditoAplicado,
    cupomCodigo,
    formaEnvio,
    endereco: pedido.endereco
  });

  // A etiqueta sai na separacao (lib/etiquetaPedido.ts); aqui so' guarda o servico e o telefone.
  if (formaEnvio !== "correios") return;
  try {
    const servico = clienteServico();
    if (servico) {
      await servico
        .from("pedidos")
        .update({ envio_servico_id: pedido.envio?.servicoId ?? null, telefone: pedido.telefone ?? null })
        .eq("numero_pedido", numeroPedidoLoja);
    }
  } catch (erro) {
    console.error(`${rotulo}: erro ao guardar o frete do pedido ${numeroPedidoLoja}:`, erro);
  }
}

type ReservaBling = "reservado" | "ja_criado" | "em_andamento";

async function reservarCriacaoBling(rotulo: string, numeroPedidoLoja: string): Promise<ReservaBling> {
  if (!SUPABASE_CONFIGURADO) return "reservado";
  try {
    const { data, error } = await clientePublico().rpc("reservar_criacao_bling", { p_numero_pedido: numeroPedidoLoja });
    if (error) throw error;
    if (data === "ja_criado" || data === "em_andamento") return data;
    return "reservado";
  } catch (erro) {
    console.error(`${rotulo}: erro ao reservar criacao no Bling do pedido ${numeroPedidoLoja}:`, erro);
    return "reservado";
  }
}

async function marcarControleBling(
  rotulo: string,
  funcao: "confirmar_criacao_bling" | "liberar_criacao_bling",
  numeroPedidoLoja: string
) {
  if (!SUPABASE_CONFIGURADO) return;
  try {
    const { error } = await clientePublico().rpc(funcao, { p_numero_pedido: numeroPedidoLoja });
    if (error) throw error;
  } catch (erro) {
    console.error(`${rotulo}: erro em ${funcao} do pedido ${numeroPedidoLoja}:`, erro);
  }
}

async function passosDepoisDoBling(rotulo: string, pedido: PedidoMetadata, numeroPedidoLoja: string, cupom: string | undefined) {
  await registrarUsoCupomSeNecessario(rotulo, cupom, pedido.cpf);
  await processarCreditoSeNecessario(pedido, numeroPedidoLoja);
  await salvarPedido(rotulo, pedido, numeroPedidoLoja, cupom);
}

// rotulo = nome do meio de pagamento, so' para o log (ex.: "InfinitePay").
export async function processarPedidoAprovado(
  pedido: PedidoMetadata,
  numeroPedidoLoja: string,
  codigoCupomUsado: string | undefined,
  rotulo: string
): Promise<ResultadoPedidoAprovado> {
  const itensBling: ItemPedidoBling[] = pedido.itens
    .filter((item) => item.id > 0) // id 0 = item "frete" (nao e' produto no Bling)
    .map((item) => ({ produtoId: item.id, quantidade: item.qtd, valor: item.valor }));

  const reserva = await reservarCriacaoBling(rotulo, numeroPedidoLoja);
  if (reserva === "em_andamento") {
    console.log(`${rotulo}: pedido ${numeroPedidoLoja} ja esta sendo criado por outra chamada`);
    return "em_andamento";
  }
  if (reserva === "ja_criado") {
    console.log(`${rotulo}: pedido ${numeroPedidoLoja} ja existe no Bling - nao cria de novo`);
    await passosDepoisDoBling(rotulo, pedido, numeroPedidoLoja, codigoCupomUsado);
    return "duplicado";
  }

  try {
    const resultado = await criarPedidoVendaBling({
      numeroPedidoLoja,
      cliente: { nome: pedido.nome, cpf: pedido.cpf, email: pedido.email, telefone: pedido.telefone },
      endereco: pedido.endereco,
      itens: itensBling,
      totalFrete: pedido.frete
    });
    console.log(`${rotulo}: pedido de venda ${numeroPedidoLoja} criado no Bling`, resultado);

    const idPedidoBling = (resultado as { data?: { id?: number } })?.data?.id;
    if (idPedidoBling) {
      try {
        const r = await lancarEstoquePedidoBling(idPedidoBling);
        console.log(`${rotulo}: estoque do pedido ${numeroPedidoLoja} ${r === "lancado" ? "lancado" : "ja estava lancado"} no Bling`);
      } catch (erroEstoque) {
        console.error(
          `${rotulo}: nao consegui lancar o estoque do pedido ${numeroPedidoLoja} no Bling:`,
          erroEstoque instanceof Error ? erroEstoque.message : erroEstoque
        );
      }
    }
    await marcarControleBling(rotulo, "confirmar_criacao_bling", numeroPedidoLoja);
    await passosDepoisDoBling(rotulo, pedido, numeroPedidoLoja, codigoCupomUsado);
    return "criado";
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : String(erro);
    // Bling dizendo que o pedido ja existe - trata como sucesso em vez de erro.
    if (/numeroLoja|duplicad|id(?:ê|\\u00ea|e)nticas/i.test(mensagem)) {
      console.warn(`${rotulo}: pedido ${numeroPedidoLoja} parece ja existir no Bling`);
      await marcarControleBling(rotulo, "confirmar_criacao_bling", numeroPedidoLoja);
      await passosDepoisDoBling(rotulo, pedido, numeroPedidoLoja, codigoCupomUsado);
      return "duplicado";
    }
    console.error(`${rotulo}: erro ao criar o pedido ${numeroPedidoLoja} no Bling:`, mensagem);
    await marcarControleBling(rotulo, "liberar_criacao_bling", numeroPedidoLoja);
    return "erro";
  }
}
