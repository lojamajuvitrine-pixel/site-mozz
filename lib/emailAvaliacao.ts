// E-mail "Como foi sua compra na Mozz?" (30/12/2026, textos aprovados pelo Brunno).
// Sai dois dias depois da ENTREGA confirmada (pedidos.entregue_em, gravada pela rotina que cruza
// com o Melhor Envio - app/api/rotina/postagens - ou pelo painel na retirada na loja).
// Nunca manda duas vezes (pedidos.avaliacao_email_enviado_em), nao manda para pedido de troca
// nem para quem ja' avaliou, e nunca derruba quem chamou.
//
// ENVIO AUTOMATICO: vale para entregas a partir de AVALIACAO_AUTOMATICA_DESDE (null = desligado).
// Quem esta' com troca ou devolucao em andamento espera o caso terminar; devolucao concluida nao
// recebe este e-mail (o texto fala da peca que chegou) ate' o Brunno decidir o que perguntar a
// quem devolveu. A mesma pessoa nao recebe dois pedidos de avaliacao em 30 dias.
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "@/lib/site";
import { primeiroNomeDe } from "@/lib/avaliacoes";

// 30/12/2026 11h28 (Brunno: "pode"): ligado, valendo tambem para os pedidos ja' entregues.
export const AVALIACAO_AUTOMATICA_DESDE: string | null = "2026-11-01T00:00:00-03:00";
export const DIAS_DEPOIS_DA_ENTREGA = 2;
const MAX_POR_RODADA = 15;
const REMETENTE = "Loja Mozz <loja@notificacoes.lojamozz.com.br>";
export const ASSUNTO_AVALIACAO = "Como foi sua compra na Mozz?";

function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function htmlEmailAvaliacao(params: { nome: string; pecas: string[]; link: string }): string {
  const nome = escapar(primeiroNomeDe(params.nome) || "tudo bem");
  const chegou =
    params.pecas.length === 1 ? `Sua peça (${escapar(params.pecas[0])}) já deve ter chegado.` : "Suas peças já devem ter chegado.";
  return `
    <div style="font-family:sans-serif;color:#1a1a1a;max-width:480px;font-size:15px;line-height:1.5;">
      <p>Oi, ${nome}!</p>
      <p>${chegou} Conta para a gente como foi?</p>
      <p>Leva menos de um minuto e ajuda quem ainda não conhece a Mozz a comprar com segurança.</p>
      <p style="margin:24px 0;">
        <a href="${params.link}" style="display:inline-block;background:#1a1a1a;color:#fff;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:999px;">Avaliar minha compra</a>
      </p>
      <p>— Equipe Mozz · <a href="https://lojamozz.com.br">lojamozz.com.br</a></p>
    </div>
  `;
}

export async function enviarEmailAvaliacaoPedido(supabase: SupabaseClient, numeroPedido: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;
  try {
    const { data: pedido } = await supabase
      .from("pedidos")
      .select("numero_pedido, nome, email, itens, avaliacao_token, avaliacao_email_enviado_em, status_envio, entregue_em, troca_de")
      .eq("numero_pedido", numeroPedido)
      .maybeSingle();
    if (!pedido || pedido.avaliacao_email_enviado_em || pedido.troca_de) return false;
    if (pedido.status_envio !== "entregue" || !pedido.entregue_em || !pedido.avaliacao_token) return false;
    const email = String(pedido.email ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return false;
    const { data: feita } = await supabase.from("avaliacoes").select("id").eq("numero_pedido", numeroPedido).maybeSingle();
    if (feita) return false;

    // troca ou devolucao: em andamento espera; devolucao concluida fica de fora por enquanto
    const { data: casos } = await supabase
      .from("trocas")
      .select("tipo, concluida_em, cancelada_em")
      .eq("numero_pedido", numeroPedido);
    for (const caso of (casos ?? []) as Array<{ tipo: string | null; concluida_em: string | null; cancelada_em: string | null }>) {
      if (caso.cancelada_em) continue;
      if (!caso.concluida_em) return false;
      if (String(caso.tipo ?? "").startsWith("devolucao")) return false;
    }

    // a mesma pessoa nao recebe dois pedidos de avaliacao em 30 dias: o segundo pedido fica
    // marcado com a data do primeiro e nao gera e-mail
    const haTrintaDias = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data: recente } = await supabase
      .from("pedidos")
      .select("avaliacao_email_enviado_em")
      .ilike("email", email)
      .gte("avaliacao_email_enviado_em", haTrintaDias)
      .order("avaliacao_email_enviado_em", { ascending: false })
      .limit(1);
    if (recente && recente.length > 0) {
      await supabase
        .from("pedidos")
        .update({ avaliacao_email_enviado_em: recente[0].avaliacao_email_enviado_em })
        .eq("numero_pedido", numeroPedido)
        .is("avaliacao_email_enviado_em", null);
      return false;
    }

    // marca antes de mandar (so' um consegue marcar); se o envio falhar, desmarca
    const { data: marcado } = await supabase
      .from("pedidos")
      .update({ avaliacao_email_enviado_em: new Date().toISOString() })
      .eq("numero_pedido", numeroPedido)
      .is("avaliacao_email_enviado_em", null)
      .select("numero_pedido");
    if (!marcado || marcado.length === 0) return false;

    const pecas = Array.isArray(pedido.itens)
      ? (pedido.itens as Array<{ nome?: string }>).map((i) => String(i?.nome ?? "").trim()).filter(Boolean)
      : [];
    const resposta = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: REMETENTE,
        to: [email],
        subject: ASSUNTO_AVALIACAO,
        html: htmlEmailAvaliacao({ nome: String(pedido.nome ?? ""), pecas, link: `${SITE_URL}/avaliar/${pedido.avaliacao_token}` })
      })
    });
    if (!resposta.ok) {
      await supabase.from("pedidos").update({ avaliacao_email_enviado_em: null }).eq("numero_pedido", numeroPedido);
      console.error(`E-mail de avaliacao: o envio falhou (${resposta.status})`);
      return false;
    }
    return true;
  } catch (erro) {
    console.error("E-mail de avaliacao: erro:", erro instanceof Error ? erro.message.slice(0, 200) : "erro");
    return false;
  }
}

// Chamada pela rotina (app/api/rotina/postagens). Devolve quantos pedidos de avaliacao sairam.
export async function enviarPedidosDeAvaliacao(supabase: SupabaseClient): Promise<number> {
  if (!AVALIACAO_AUTOMATICA_DESDE) return 0;
  const ate = new Date(Date.now() - DIAS_DEPOIS_DA_ENTREGA * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("pedidos")
    .select("numero_pedido")
    .eq("status_envio", "entregue")
    .is("avaliacao_email_enviado_em", null)
    .is("troca_de", null)
    .not("email", "is", null)
    .gte("entregue_em", new Date(AVALIACAO_AUTOMATICA_DESDE).toISOString())
    .lte("entregue_em", ate)
    .order("entregue_em", { ascending: true })
    .limit(MAX_POR_RODADA * 4);
  let enviados = 0;
  for (const p of (data ?? []) as Array<{ numero_pedido: string }>) {
    if (enviados >= MAX_POR_RODADA) break;
    if (await enviarEmailAvaliacaoPedido(supabase, p.numero_pedido)) enviados++;
  }
  return enviados;
}
