import { NextRequest, NextResponse } from "next/server";
import { clienteServico, INICIO_OPERACAO } from "@/lib/operacao";
import { situacaoDasEtiquetas } from "@/lib/melhorEnvio";
import { enviarEmailRastreioPedido } from "@/lib/emailRastreio";
import { marcarAtendidoBlingPorNumeroLoja } from "@/lib/bling";

// Postagem marcada sozinha (18/12/2026, Brunno: "atualize o site o que ja' foi enviado").
//
// As meninas separam e embalam pelo painel, mas o ultimo passo ("postado") quase nunca era
// registrado: a fila de "Separar e enviar" nao esvaziava, a cliente ficava sem o e-mail de
// rastreio e o Bling sem "Atendido". Esta rota olha, no Melhor Envio, as etiquetas compradas pelo
// site que ainda nao constam como postadas; quando os Correios ja' receberam o pacote, faz
// exatamente o que o painel faz ao ler a etiqueta na postagem (app/api/admin/operacao/route.ts):
// grava postado + codigo de rastreio, manda o e-mail de rastreio (uma vez so') e marca Atendido
// no Bling. Pode ser chamada quantas vezes for: pedido ja' postado nao entra de novo.
//
// So' enxerga etiqueta comprada pelo site (pedidos.melhor_envio_id). Etiqueta feita direto no
// Melhor Envio ou retirada na loja continuam sendo marcadas no painel.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const POSTADO = new Set(["posted", "delivered"]);

// 18/12/2026: pedido que a vendedora marcou como postado na lista "Hoje" antes de os Correios
// lerem o pacote fica sem codigo de rastreio (o Melhor Envio so' devolve depois da postagem).
// Aqui o codigo e' gravado quando aparece e o e-mail de rastreio sai, uma vez so'.
async function completarRastreio(supabase: NonNullable<ReturnType<typeof clienteServico>>): Promise<void> {
  const desde = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("pedidos")
    .select("numero_pedido, melhor_envio_id, email_rastreio_enviado_em")
    .eq("forma_envio", "correios")
    .not("postado_em", "is", null)
    .gte("postado_em", desde)
    .is("codigo_rastreio", null)
    .not("melhor_envio_id", "is", null)
    .limit(25);
  const pedidos = (data ?? []) as Array<{ numero_pedido: string; melhor_envio_id: string; email_rastreio_enviado_em: string | null }>;
  if (pedidos.length === 0) return;
  const situacoes = await situacaoDasEtiquetas(pedidos.map((p) => p.melhor_envio_id)).catch(() => null);
  if (!situacoes) return;
  for (const p of pedidos) {
    const s = situacoes[p.melhor_envio_id];
    if (!s?.codigoRastreio) continue;
    const entregue = Boolean(s.entregueEm) || s.status === "delivered";
    const { error } = await supabase
      .from("pedidos")
      .update({
        codigo_rastreio: s.codigoRastreio,
        link_rastreio: `https://www.melhorrastreio.com.br/rastreio/${s.codigoRastreio}`,
        ...(entregue ? { status_envio: "entregue" } : {}),
        atualizado_em: new Date().toISOString()
      })
      .eq("numero_pedido", p.numero_pedido)
      .is("codigo_rastreio", null);
    if (error) continue;
    if (!p.email_rastreio_enviado_em) await enviarEmailRastreioPedido(p.numero_pedido);
  }
}

async function processar(): Promise<{ ok: boolean }> {
  const supabase = clienteServico();
  if (!supabase) return { ok: false };
  const { data } = await supabase
    .from("pedidos")
    .select("numero_pedido, melhor_envio_id, codigo_rastreio, email_rastreio_enviado_em")
    .eq("forma_envio", "correios")
    .is("postado_em", null)
    .not("melhor_envio_id", "is", null)
    .gte("criado_em", INICIO_OPERACAO)
    .order("criado_em", { ascending: true })
    .limit(25);
  const pedidos = (data ?? []) as Array<{
    numero_pedido: string;
    melhor_envio_id: string;
    codigo_rastreio: string | null;
    email_rastreio_enviado_em: string | null;
  }>;
  await completarRastreio(supabase);
  if (pedidos.length === 0) return { ok: true };

  const situacoes = await situacaoDasEtiquetas(pedidos.map((p) => p.melhor_envio_id));
  for (const p of pedidos) {
    const s = situacoes[p.melhor_envio_id];
    if (!s || !(s.postadoEm || POSTADO.has(String(s.status ?? "")))) continue;
    const entregue = Boolean(s.entregueEm) || s.status === "delivered";
    const rastreio = p.codigo_rastreio ?? s.codigoRastreio;
    const quando = s.postadoEm ? new Date(s.postadoEm.replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(s.postadoEm) ? "" : "-03:00")) : new Date();
    const { error } = await supabase
      .from("pedidos")
      .update({
        postado_em: (isNaN(quando.getTime()) ? new Date() : quando).toISOString(),
        postado_por: "Correios (rastreio conferido pelo site)",
        status_envio: entregue ? "entregue" : "postado",
        ...(rastreio ? { codigo_rastreio: rastreio, link_rastreio: `https://www.melhorrastreio.com.br/rastreio/${rastreio}` } : {}),
        atualizado_em: new Date().toISOString()
      })
      .eq("numero_pedido", p.numero_pedido)
      .is("postado_em", null);
    if (error) continue;
    if (rastreio && !p.email_rastreio_enviado_em) await enviarEmailRastreioPedido(p.numero_pedido);
    try {
      await marcarAtendidoBlingPorNumeroLoja(p.numero_pedido);
    } catch (erro) {
      console.error(`Bling: nao marcou Atendido o pedido ${p.numero_pedido}:`, erro instanceof Error ? erro.message.slice(0, 200) : erro);
    }
  }
  return { ok: true };
}

// Chamada pelo relogio do banco (pg_cron). Nao devolve dado de cliente nem de pedido.
export async function POST(request: NextRequest) {
  if (request.headers.get("x-rotina") !== "mozz") return NextResponse.json({ ok: false }, { status: 404 });
  try {
    const resultado = await processar();
    return NextResponse.json({ ok: resultado.ok });
  } catch (erro) {
    console.error("Rotina de postagens:", erro instanceof Error ? erro.message.slice(0, 200) : erro);
    return NextResponse.json({ ok: false });
  }
}
