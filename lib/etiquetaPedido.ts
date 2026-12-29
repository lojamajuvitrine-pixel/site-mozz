// Etiqueta gerada na SEPARACAO, nao mais no pagamento (11/12/2026, decisao do Brunno): primeiro
// alguem confirma que a peca existe; so' entao o site compra a etiqueta no Melhor Envio. Assim
// nao se paga etiqueta de pedido sem peca (caso do Anderson, 30/11).
import type { SupabaseClient } from "@supabase/supabase-js";
import { comprarEGerarEtiqueta, saldoMelhorEnvio } from "@/lib/melhorEnvio";
import { alertarFalhaEtiqueta } from "@/lib/alertasLoja";
import { enviarEmailRastreioPedido } from "@/lib/emailRastreio";

// Servicos dos Correios no Melhor Envio, para pedidos antigos sem o id guardado.
const SERVICO_POR_NOME: Record<string, number> = { PAC: 1, SEDEX: 2, "MINI ENVIOS": 17 };

export type ResultadoEtiquetaPedido = { ok: boolean; mensagem: string };

export async function gerarEtiquetaDoPedido(supabase: SupabaseClient, numero: string): Promise<ResultadoEtiquetaPedido> {
  const { data: p } = await supabase
    .from("pedidos")
    .select("numero_pedido, nome, cpf, email, endereco, itens, forma_envio, transportadora, servico, envio_servico_id, telefone, melhor_envio_id, codigo_rastreio, aguarda_cliente_postar")
    .eq("numero_pedido", numero)
    .maybeSingle();
  if (!p) return { ok: false, mensagem: "Pedido não encontrado." };
  if (p.forma_envio !== "correios") return { ok: true, mensagem: "Pedido sem envio pelos Correios." };
  if (p.melhor_envio_id) return { ok: true, mensagem: "A etiqueta já estava gerada." };
  // Etiqueta comprada direto no Melhor Envio e so' o rastreio registrado aqui (29/12/2026).
  if (p.codigo_rastreio) return { ok: true, mensagem: "Este pedido já tem rastreio registrado: não precisa de outra etiqueta." };
  // Pedido de troca (18/12/2026): a peca certa so' viaja depois que a cliente posta a que volta.
  if (p.aguarda_cliente_postar) {
    return { ok: true, mensagem: "Pedido de troca: a etiqueta dos Correios só sai quando a cliente postar a peça que volta. Embale e deixe guardado." };
  }

  const servicoId = Number(p.envio_servico_id) || SERVICO_POR_NOME[String(p.servico ?? "").trim().toUpperCase()] || 0;
  if (!servicoId) {
    return { ok: false, mensagem: "Este pedido não tem PAC ou SEDEX definido. Gere a etiqueta direto no Melhor Envio." };
  }
  let telefone = p.telefone ? String(p.telefone) : "";
  if (!telefone) {
    const { data: c } = await supabase.from("checkouts").select("whatsapp").contains("numeros_pedido", [numero]).limit(1).maybeSingle();
    telefone = c?.whatsapp ? String(c.whatsapp) : "";
  }
  const itens = ((p.itens ?? []) as Array<{ nome?: string; qtd?: number; valor?: number }>).map((i) => ({
    nome: String(i.nome ?? "Peça"),
    quantidade: Number(i.qtd ?? 1),
    valor: Number(i.valor ?? 0)
  }));

  try {
    const r = await comprarEGerarEtiqueta({
      servicoId,
      transportadora: String(p.transportadora ?? "Correios"),
      servico: String(p.servico ?? (servicoId === 2 ? "SEDEX" : "PAC")),
      nomeCliente: String(p.nome ?? ""),
      cpfLimpo: String(p.cpf ?? "").replace(/\D/g, ""),
      telefone,
      endereco: p.endereco,
      itens,
      numeroPedidoLoja: numero
    });
    await supabase
      .from("pedidos")
      .update({
        melhor_envio_id: r.melhorEnvioId,
        transportadora: r.transportadora,
        servico: r.servico,
        codigo_rastreio: r.codigoRastreio,
        link_rastreio: r.linkRastreio,
        status_envio: "etiqueta_gerada",
        atualizado_em: new Date().toISOString()
      })
      .eq("numero_pedido", numero);
    if (r.codigoRastreio) await enviarEmailRastreioPedido(numero);
    return { ok: true, mensagem: "Etiqueta dos Correios gerada." };
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : String(erro);
    await supabase.from("pedidos").update({ status_envio: "falha_etiqueta" }).eq("numero_pedido", numero);
    const saldo = await saldoMelhorEnvio().catch(() => null);
    await alertarFalhaEtiqueta({
      numeroPedido: numero,
      nome: String(p.nome ?? ""),
      cidade: p.endereco?.cidade,
      uf: p.endereco?.uf,
      itens: itens.map((i) => ({ nome: i.nome, qtd: i.quantidade })),
      motivo,
      saldo
    });
    const semSaldo = saldo !== null && saldo < 30;
    return {
      ok: false,
      mensagem: semSaldo
        ? "A etiqueta não foi gerada: falta saldo no Melhor Envio. O Brunno foi avisado. Depois de colocar saldo, toque em \"Gerar etiqueta\"."
        : "A etiqueta não foi gerada no Melhor Envio. O Brunno foi avisado. Tente de novo em \"Gerar etiqueta\"."
    };
  }
}
