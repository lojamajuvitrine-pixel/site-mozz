// Pagamento pela InfinitePay (Checkout Integrado) - 01/01/2027.
//
// Por que existe: de 26/12/2026 a 01/01/2027 o cartao digitado no site (Mercado Pago) teve 11
// tentativas e nenhuma aprovada (8 por "alto risco"). O Brunno ja' usa a InfinitePay nas vendas
// por link e pediu outro meio de pagamento no site.
//
// Como funciona (documentacao: infinitepay.io/checkout-documentacao):
//  1. criarLinkInfinitePay valida o pedido do mesmo jeito que o Mercado Pago (preco real, estoque,
//     frete, cupom, credito), guarda o pedido em 'pagamentos_externos' e pede um link a' InfinitePay.
//     A cliente paga na pagina deles (Pix ou cartao) e volta para /checkout/infinitepay.
//  2. Quando o pagamento entra, a InfinitePay chama /api/infinitepay/webhook. O aviso NAO tem
//     assinatura, entao nada nele e' confiado: o pagamento e' conferido em /payment_check, com a
//     conta da loja, e o valor e' comparado com o que foi guardado no passo 1.
//  3. Pagamento confirmado -> processarPedidoAprovado (lib/pedidoAprovado.ts): Bling, estoque,
//     'pedidos', e-mail. A pagina de volta da cliente chama a mesma conferencia
//     (/api/infinitepay/conferir), para o pedido sair mesmo se o aviso atrasar.
//
// Sem chave, so' com a InfiniteTag da conta (identificador publico, sem o "$"), o link ja' funciona
// e a taxa do cartao vai toda para quem compra (teste de 01/01/2027: pedido de R$ 79 pago a R$ 82,47
// no credito a' vista).
//
// 01/01/2027 (Brunno, seguindo a orientacao da InfinitePay): a loja assume a taxa do cartao A' VISTA
// e quem parcela paga a diferenca. Isso e' o campo options.assured_installments = 1, que a
// InfinitePay so' aceita com a chave da conta (cabecalho X-Api-Key). A chave NUNCA fica no codigo:
// o Brunno cadastra a variavel INFINITEPAY_API_KEY na Vercel. Enquanto ela nao existir, o link sai
// sem options, como no teste.
import { createClient } from "@supabase/supabase-js";
import {
  ErroValidacaoPedido,
  prepararPedidoValidado,
  type ClienteCheckout,
  type FreteEscolhido,
  type ItemCarrinho,
  type PedidoMetadata
} from "@/lib/mercadopago";
import { processarPedidoAprovado } from "@/lib/pedidoAprovado";
import { registrarTentativaPagamento } from "@/lib/tentativasPagamento";

const API = "https://api.checkout.infinitepay.io";
// InfiniteTag da Mozz, sem o "$". A variavel de ambiente, se existir, vale no lugar.
const HANDLE_PADRAO = "mozzclothing";

function handle(): string {
  return (process.env.INFINITEPAY_HANDLE || HANDLE_PADRAO).trim().replace(/^\$/, "");
}

function urlSite() {
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

function clienteServico() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && chave ? createClient(url, chave, { auth: { persistSession: false } }) : null;
}

function telefoneInternacional(telefone: string): string | undefined {
  const d = telefone.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) return `+55${d}`;
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return `+${d}`;
  return undefined;
}

export async function criarLinkInfinitePay(
  itens: ItemCarrinho[],
  numeroPedido: string,
  cliente: ClienteCheckout,
  frete?: FreteEscolhido,
  cupomCodigo?: string,
  creditoSolicitado?: number
): Promise<{ url: string; valorTotal: number; taxaAVista: "loja" | "cliente" }> {
  const conta = handle();
  const banco = clienteServico();
  if (!conta || !banco) throw new Error("InfinitePay: conta ou banco de dados nao configurados");

  const pedido = await prepararPedidoValidado(itens, cliente, frete, cupomCodigo, creditoSolicitado);
  const totalCentavos = Math.round(pedido.valorTotal * 100);
  if (totalCentavos < 100) throw new ErroValidacaoPedido("O valor do pedido é baixo demais para pagar com cartão");

  // Uma linha por peca (e o frete), em centavos. Se a soma das linhas nao fechar com o total por
  // causa de arredondamento, manda uma linha so' com o total - o valor cobrado nunca pode divergir.
  let linhas = pedido.itensPreferencia.map((item) => ({
    description: String(item.title).slice(0, 120),
    quantity: item.quantity,
    price: Math.round(item.unit_price * 100)
  }));
  const somaLinhas = linhas.reduce((soma, l) => soma + l.price * l.quantity, 0);
  if (somaLinhas !== totalCentavos || linhas.some((l) => l.price < 1)) {
    linhas = [{ description: `Pedido ${numeroPedido} - Mozz`, quantity: 1, price: totalCentavos }];
  }

  const { error: erroGravar } = await banco.from("pagamentos_externos").insert({
    numero_pedido: numeroPedido,
    provedor: "infinitepay",
    pedido_json: pedido.pedidoMetadata,
    cupom_codigo: pedido.codigoCupomAplicado ?? null,
    valor_centavos: totalCentavos
  });
  if (erroGravar) throw new Error(`InfinitePay: nao gravou o pedido a espera de pagamento (${erroGravar.message})`);

  const end = pedido.pedidoMetadata.endereco;
  const corpo = {
    handle: conta,
    order_nsu: numeroPedido,
    redirect_url: `${urlSite()}/checkout/infinitepay`,
    webhook_url: `${urlSite()}/api/infinitepay/webhook`,
    items: linhas,
    customer: {
      name: pedido.pedidoMetadata.nome,
      email: pedido.pedidoMetadata.email,
      phone_number: telefoneInternacional(pedido.pedidoMetadata.telefone)
    },
    address: {
      cep: end.cep,
      street: end.rua,
      number: end.numero,
      neighborhood: end.bairro,
      city: end.cidade,
      state: end.uf,
      complement: end.complemento
    }
  };

  async function pedirLink(chave: string | null): Promise<{ url: string | null; status: number; texto: string }> {
    const resposta = await fetch(`${API}/links`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(chave ? { "X-Api-Key": chave } : {}) },
      body: JSON.stringify(
        chave
          ? // com a chave: a loja assume a taxa ate' 1x; do parcelado em diante, quem compra paga
            { ...corpo, options: { assured_installments: 1, payment_methods_enabled: ["credit_card", "pix"] } }
          : corpo
      )
    });
    const texto = await resposta.text();
    let dados: Record<string, unknown> = {};
    try {
      dados = texto ? JSON.parse(texto) : {};
    } catch {
      dados = {};
    }
    const achada = [dados.url, dados.link, dados.checkout_url].find((v): v is string => typeof v === "string" && /^https:\/\//.test(v));
    return { url: resposta.ok && achada ? achada : null, status: resposta.status, texto };
  }

  const chaveApi = (process.env.INFINITEPAY_API_KEY ?? "").trim();
  let taxaAVista: "loja" | "cliente" = "cliente";
  let tentativa = await pedirLink(chaveApi || null);
  if (tentativa.url && chaveApi) taxaAVista = "loja";
  if (!tentativa.url && chaveApi) {
    // Chave recusada, vencida ou de outra conta: a venda nao pode parar por isso. Tenta de novo sem
    // a chave (link normal, com a taxa do cartao por conta de quem compra) e deixa o motivo no log.
    console.error(`InfinitePay: link com a chave foi recusado (${tentativa.status}) ${tentativa.texto.slice(0, 160)} - tentando sem a chave`);
    tentativa = await pedirLink(null);
  }
  if (!tentativa.url) {
    // so' o codigo e o comeco da resposta - nunca dado de cliente no log
    throw new Error(`InfinitePay: nao criou o link (${tentativa.status}) ${tentativa.texto.slice(0, 160)}`);
  }
  const url = tentativa.url;
  return { url, valorTotal: pedido.valorTotal, taxaAVista };
}

type ConferenciaInfinitePay = {
  success?: boolean;
  paid?: boolean;
  amount?: number;
  paid_amount?: number;
  installments?: number;
  capture_method?: string;
};

// "pago" = pedido garantido (criado agora ou ja' existia). "nao_pago" = a InfinitePay nao confirma
// esse pagamento. "desconhecido" = numero de pedido que o site nao gerou. "em_andamento" = outra
// chamada esta' criando o pedido. "erro" = falhou no meio; pode (e deve) ser chamado de novo.
export type ResultadoConfirmacao = "pago" | "nao_pago" | "desconhecido" | "em_andamento" | "erro";

const FORMATO_PEDIDO = /^MOZZ-\d{10,16}$/;
const FORMATO_CODIGO = /^[A-Za-z0-9_-]{4,80}$/;

export async function confirmarPagamentoInfinitePay(entrada: {
  orderNsu: unknown;
  transactionNsu: unknown;
  slug: unknown;
  reciboUrl?: unknown;
}): Promise<ResultadoConfirmacao> {
  const orderNsu = typeof entrada.orderNsu === "string" ? entrada.orderNsu : "";
  const transactionNsu = typeof entrada.transactionNsu === "string" ? entrada.transactionNsu : "";
  const slug = typeof entrada.slug === "string" ? entrada.slug : "";
  if (!FORMATO_PEDIDO.test(orderNsu) || !FORMATO_CODIGO.test(transactionNsu) || !FORMATO_CODIGO.test(slug)) {
    return "desconhecido";
  }

  const conta = handle();
  const banco = clienteServico();
  if (!conta || !banco) return "erro";

  const { data: linha, error: erroLer } = await banco
    .from("pagamentos_externos")
    .select("numero_pedido, pedido_json, cupom_codigo, valor_centavos, status")
    .eq("numero_pedido", orderNsu)
    .maybeSingle();
  if (erroLer) {
    console.error(`InfinitePay: erro ao ler o pedido ${orderNsu}:`, erroLer.message);
    return "erro";
  }
  if (!linha) return "desconhecido";
  // Ja' confirmado e com o pedido criado: nao refaz nada. Sem isto, reabrir a pagina de volta (ou um
  // aviso repetido) recriava no painel um pedido que a loja tivesse cancelado depois.
  if (linha.status === "pago") return "pago";

  let conferencia: ConferenciaInfinitePay;
  try {
    const resposta = await fetch(`${API}/payment_check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle: conta, order_nsu: orderNsu, transaction_nsu: transactionNsu, slug })
    });
    if (!resposta.ok) {
      console.error(`InfinitePay: conferencia do pedido ${orderNsu} respondeu ${resposta.status}`);
      return "erro";
    }
    conferencia = (await resposta.json()) as ConferenciaInfinitePay;
  } catch (erro) {
    console.error(`InfinitePay: erro ao conferir o pedido ${orderNsu}:`, erro instanceof Error ? erro.message : erro);
    return "erro";
  }

  if (!conferencia.success || !conferencia.paid) {
    console.log(`InfinitePay: pedido ${orderNsu} ainda nao consta como pago`);
    return "nao_pago";
  }
  // amount = valor original da cobranca (paid_amount pode ser maior, com as taxas do parcelamento
  // por conta de quem compra). Tem que bater com o que o site guardou ao criar o link.
  if (typeof conferencia.amount !== "number" || Math.abs(conferencia.amount - linha.valor_centavos) > 1) {
    console.error(
      `InfinitePay: pedido ${orderNsu} pago com valor diferente do esperado (veio ${conferencia.amount}, esperado ${linha.valor_centavos}) - NAO criado, conferir a mao`
    );
    await registrarTentativaPagamento({
      numeroPedido: orderNsu,
      metodo: "infinitepay",
      resultado: "valor_diferente",
      motivo: `pago ${conferencia.amount} centavos, esperado ${linha.valor_centavos}`
    });
    return "erro";
  }

  const resultado = await processarPedidoAprovado(
    linha.pedido_json as PedidoMetadata,
    orderNsu,
    typeof linha.cupom_codigo === "string" ? linha.cupom_codigo : undefined,
    "InfinitePay"
  );
  if (resultado === "em_andamento") return "em_andamento";
  if (resultado === "erro") return "erro";

  if (linha.status !== "pago") {
    const recibo = typeof entrada.reciboUrl === "string" && /^https:\/\//.test(entrada.reciboUrl) ? entrada.reciboUrl.slice(0, 300) : null;
    const { error: erroMarcar } = await banco
      .from("pagamentos_externos")
      .update({
        status: "pago",
        slug,
        transaction_nsu: transactionNsu,
        valor_pago_centavos: typeof conferencia.paid_amount === "number" ? conferencia.paid_amount : null,
        parcelas: typeof conferencia.installments === "number" ? conferencia.installments : null,
        meio: typeof conferencia.capture_method === "string" ? conferencia.capture_method.slice(0, 40) : null,
        recibo_url: recibo,
        pago_em: new Date().toISOString()
      })
      .eq("numero_pedido", orderNsu)
      .eq("status", "aguardando");
    if (erroMarcar) console.error(`InfinitePay: pedido ${orderNsu} criado, mas nao marcou como pago:`, erroMarcar.message);
    await registrarTentativaPagamento({
      numeroPedido: orderNsu,
      metodo: "infinitepay",
      resultado: "aprovado",
      motivo: typeof conferencia.capture_method === "string" ? conferencia.capture_method.slice(0, 40) : null,
      valor: linha.valor_centavos / 100,
      parcelas: typeof conferencia.installments === "number" ? conferencia.installments : null
    });
  }
  return "pago";
}
