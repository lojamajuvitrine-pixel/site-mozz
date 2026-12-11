// Alertas por e-mail para o Brunno agir rapido (pedido dele em 06/12/2026):
// - etiqueta que falhou no Melhor Envio (app/api/mercadopago/webhook);
// - cartao recusado no checkout (app/api/mercadopago/pagar);
// - checkout parado ha' 30 min sem pagar (scripts/alertas-checkout.mjs, a cada 10 min).
// Os dois ultimos trazem um botao de WhatsApp com a mensagem pronta para a cliente.
//
// O e-mail de destino fica no Supabase (config_privada.email_alertas, so' service role), fora
// do codigo porque o repositorio e' publico. Nunca derruba quem chamou: erro vira so' log.
import { createClient } from "@supabase/supabase-js";

const REMETENTE = "MOZZ Alertas <alertas@notificacoes.lojamozz.com.br>";
const PAINEL_PEDIDOS = "https://lojamozz.com.br/admin/pedidos";

function clienteServico() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return null;
  return createClient(url, chave);
}

async function emailDosAlertas(): Promise<string | null> {
  const supabase = clienteServico();
  if (!supabase) return null;
  const { data } = await supabase.from("config_privada").select("valor").eq("chave", "email_alertas").maybeSingle();
  return (data?.valor as string | undefined) ?? null;
}

function escapar(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function brl(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function primeiroNome(nome: string): string {
  const primeiro = nome.trim().split(/\s+/)[0] ?? "";
  return primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase();
}

export function linkWhatsapp(telefone: string, mensagem: string): string | null {
  let numero = telefone.replace(/\D/g, "");
  if (numero.length === 10 || numero.length === 11) numero = `55${numero}`;
  if (numero.length < 12) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}

export function mensagemPagamentoRecusado(nome: string, peca: string): string {
  return `Oi, ${primeiroNome(nome)}! Aqui é da Mozz. Vi que você tentou finalizar a compra da ${peca} e o pagamento não passou. Posso te ajudar a concluir? No Pix você ainda ganha 10% off, ou te mando um link de cartão.`;
}

function botao(texto: string, link: string): string {
  return `<p style="margin:20px 0"><a href="${escapar(link)}" style="background:#1a1a1a;color:#fff;padding:12px 20px;text-decoration:none;display:inline-block">${escapar(texto)}</a></p>`;
}

function montarHtml(linhas: string[], botoes: string[]): string {
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">${linhas
    .map((l) => `<p style="margin:0 0 8px">${l}</p>`)
    .join("")}${botoes.join("")}</div>`;
}

async function enviar(assunto: string, html: string): Promise<boolean> {
  try {
    const chave = process.env.RESEND_API_KEY;
    const destino = await emailDosAlertas();
    if (!chave || !destino) {
      console.error("[alerta-loja] sem RESEND_API_KEY ou e-mail de alertas configurado");
      return false;
    }
    const resposta = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: REMETENTE, to: [destino], subject: assunto, html })
    });
    if (!resposta.ok) console.error("[alerta-loja] Resend respondeu", resposta.status);
    return resposta.ok;
  } catch (erro) {
    console.error("[alerta-loja] erro ao enviar", erro);
    return false;
  }
}

export async function alertarFalhaEtiqueta(params: {
  numeroPedido: string;
  nome: string;
  cidade?: string;
  uf?: string;
  itens: Array<{ nome: string; qtd?: number }>;
  motivo: string;
  saldo: number | null;
}): Promise<void> {
  const local = [params.cidade, params.uf].filter(Boolean).join("/");
  const pecas = params.itens.map((i) => `${i.nome}${i.qtd && i.qtd > 1 ? ` (${i.qtd})` : ""}`).join("; ");
  const linhas = [
    `A etiqueta do pedido <b>${escapar(params.numeroPedido)}</b> não foi gerada no Melhor Envio.`,
    `Cliente: ${escapar(params.nome)}${local ? `, ${escapar(local)}` : ""}`,
    `Peças: ${escapar(pecas)}`,
    `Motivo: ${escapar(params.motivo.slice(0, 300))}`
  ];
  if (params.saldo !== null) linhas.push(`Saldo atual no Melhor Envio: ${brl(params.saldo)}`);
  await enviar(`Etiqueta não gerada – pedido ${params.numeroPedido}`, montarHtml(linhas, [botao("Abrir o pedido no painel", PAINEL_PEDIDOS)]));
}

// Peca nao encontrada na separacao (11/12/2026): o pedido para, sem etiqueta, ate' o Brunno
// resolver com a cliente (troca, outra peca ou estorno).
export async function alertarPecaNaoEncontrada(params: {
  numeroPedido: string;
  nome: string;
  itens: Array<{ nome: string; qtd?: number }>;
  observacao: string;
  operador: string | null;
}): Promise<void> {
  const pecas = params.itens.map((i) => `${i.nome}${i.qtd && i.qtd > 1 ? ` (${i.qtd})` : ""}`).join("; ");
  const linhas = [
    `Na separação do pedido <b>${escapar(params.numeroPedido)}</b> a peça não foi encontrada. Nenhuma etiqueta foi gerada.`,
    `Cliente: ${escapar(params.nome)}`,
    `Peças do pedido: ${escapar(pecas)}`
  ];
  if (params.observacao) linhas.push(`<b>Problema:</b> ${escapar(params.observacao.slice(0, 800))}`);
  if (params.operador) linhas.push(`Quem separou: ${escapar(params.operador)}`);
  await enviar(`Peça não encontrada – pedido ${params.numeroPedido}`, montarHtml(linhas, [botao("Abrir o pedido no painel", PAINEL_PEDIDOS)]));
}

// Cartao recusado: no maximo um alerta a cada 30 min pela mesma cliente (ela costuma tentar de
// novo na hora). Marca checkouts.alerta_enviado_em para o aviso de "checkout parado" nao repetir.
export async function alertarPagamentoRecusado(params: {
  nome: string;
  email: string;
  telefone: string;
  valor: number;
  itens: Array<{ nome: string; cor?: string; tamanho?: string; quantidade?: number }>;
  motivo: string;
}): Promise<void> {
  try {
    const supabase = clienteServico();
    if (supabase) {
      const { data: checkout } = await supabase
        .from("checkouts")
        .select("id, alerta_enviado_em")
        .ilike("email", params.email.trim())
        .order("atualizado_em", { ascending: false })
        .limit(1)
        .maybeSingle();
      const ultimo = checkout?.alerta_enviado_em ? new Date(checkout.alerta_enviado_em as string).getTime() : 0;
      if (Date.now() - ultimo < 30 * 60 * 1000) return;
      if (checkout?.id) await supabase.from("checkouts").update({ alerta_enviado_em: new Date().toISOString() }).eq("id", checkout.id);
    }
    const pecas = params.itens
      .map((i) => [i.nome, i.cor, i.tamanho].filter(Boolean).join(", ") + (i.quantidade && i.quantidade > 1 ? ` (${i.quantidade})` : ""))
      .join("; ");
    const hora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
    const whatsapp = linkWhatsapp(params.telefone, mensagemPagamentoRecusado(params.nome, params.itens[0]?.nome ?? "peça"));
    const linhas = [
      `<b>${escapar(params.nome)}</b> tentou pagar ${brl(params.valor)} no cartão às ${hora} e foi recusado (${escapar(params.motivo)}).`,
      `Peças: ${escapar(pecas)}`,
      `WhatsApp: ${escapar(params.telefone)} · E-mail: ${escapar(params.email)}`,
      `Se ela tentar de novo e pagar, chega a confirmação do pedido normalmente.`
    ];
    await enviar(
      `Pagamento recusado – ${params.nome}, ${brl(params.valor)}`,
      montarHtml(linhas, whatsapp ? [botao("Chamar no WhatsApp", whatsapp)] : [])
    );
  } catch (erro) {
    console.error("[alerta-loja] erro no alerta de pagamento recusado", erro);
  }
}
