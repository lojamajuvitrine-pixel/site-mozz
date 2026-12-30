import { NextRequest, NextResponse } from "next/server";
import { clienteServico, INICIO_OPERACAO } from "@/lib/operacao";
import { dataDoMelhorEnvio, etiquetaPeloRastreio, situacaoDasEtiquetas, type SituacaoEtiqueta } from "@/lib/melhorEnvio";
import { enviarPedidosDeAvaliacao } from "@/lib/emailAvaliacao";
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
// A postagem so' enxerga etiqueta comprada pelo site (pedidos.melhor_envio_id). Etiqueta feita
// direto no Melhor Envio ou retirada na loja continuam sendo marcadas no painel.
// 30/12/2026: a mesma rota confere a ENTREGA dos postados (conferirEntregas) e pede a avaliacao
// de quem recebeu (lib/emailAvaliacao.ts).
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
        ...(entregue ? { status_envio: "entregue", entregue_em: (dataDoMelhorEnvio(s.entregueEm) ?? new Date()).toISOString() } : {}),
        atualizado_em: new Date().toISOString()
      })
      .eq("numero_pedido", p.numero_pedido)
      .is("codigo_rastreio", null);
    if (error) continue;
    // 30/12/2026: pacote ja' entregue nao recebe "seu pedido foi enviado" atrasado
    if (!p.email_rastreio_enviado_em && !entregue) await enviarEmailRastreioPedido(p.numero_pedido);
  }
}

async function marcarPostados(supabase: NonNullable<ReturnType<typeof clienteServico>>): Promise<void> {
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
  if (pedidos.length === 0) return;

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
        ...(entregue ? { entregue_em: (dataDoMelhorEnvio(s.entregueEm) ?? new Date()).toISOString() } : {}),
        ...(rastreio ? { codigo_rastreio: rastreio, link_rastreio: `https://www.melhorrastreio.com.br/rastreio/${rastreio}` } : {}),
        atualizado_em: new Date().toISOString()
      })
      .eq("numero_pedido", p.numero_pedido)
      .is("postado_em", null);
    if (error) continue;
    if (rastreio && !p.email_rastreio_enviado_em && !entregue) await enviarEmailRastreioPedido(p.numero_pedido);
    try {
      await marcarAtendidoBlingPorNumeroLoja(p.numero_pedido);
    } catch (erro) {
      console.error(`Bling: nao marcou Atendido o pedido ${p.numero_pedido}:`, erro instanceof Error ? erro.message.slice(0, 200) : erro);
    }
  }
}

// Entrega conferida no Melhor Envio (30/12/2026, Brunno: "temos que cruzar com o melhor envio
// para ver quem recebeu"). Olha os pedidos que constam como postados e ainda sem entrega:
// - etiqueta comprada pelo site: pergunta a situacao pelo id da etiqueta;
// - so' com codigo de rastreio (etiqueta feita fora do site): procura a etiqueta pelo codigo.
// Entregue = grava status "entregue" e a data da entrega. O que o Melhor Envio nao conhece (Mini
// Envios feito no aplicativo dos Correios) fica como esta', para ser marcado no painel.
// Cada pedido e' conferido no maximo uma vez a cada 6 horas. "soContar" nao grava nada.
export type ResumoEntregas = {
  olhados: number;
  comEtiquetaDoSite: number;
  soComCodigo: number;
  achadosPeloCodigo: number;
  entregues: number;
  semResposta: number;
};

const HORAS_ENTRE_CONFERENCIAS = 6;
const MAX_ETIQUETAS_POR_RODADA = 40;
const MAX_BUSCAS_POR_CODIGO = 12;

async function conferirEntregas(supabase: NonNullable<ReturnType<typeof clienteServico>>, soContar: boolean): Promise<ResumoEntregas> {
  const resumo: ResumoEntregas = { olhados: 0, comEtiquetaDoSite: 0, soComCodigo: 0, achadosPeloCodigo: 0, entregues: 0, semResposta: 0 };
  const desde = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("pedidos")
    .select("numero_pedido, melhor_envio_id, codigo_rastreio, entrega_conferida_em")
    .eq("forma_envio", "correios")
    .eq("status_envio", "postado")
    .is("entregue_em", null)
    .gte("criado_em", desde)
    .order("entrega_conferida_em", { ascending: true, nullsFirst: true })
    .limit(120);
  type Linha = { numero_pedido: string; melhor_envio_id: string | null; codigo_rastreio: string | null; entrega_conferida_em: string | null };
  const corte = Date.now() - HORAS_ENTRE_CONFERENCIAS * 60 * 60 * 1000;
  const pedidos = ((data ?? []) as Linha[]).filter(
    (p) => soContar || !p.entrega_conferida_em || new Date(p.entrega_conferida_em).getTime() < corte
  );
  resumo.olhados = pedidos.length;
  const agora = new Date().toISOString();

  const anotar = async (numero: string, s: SituacaoEtiqueta | null) => {
    const entregue = !!s && (Boolean(s.entregueEm) || s.status === "delivered");
    if (entregue) resumo.entregues++;
    if (soContar) return;
    await supabase
      .from("pedidos")
      .update({
        entrega_conferida_em: agora,
        ...(entregue
          ? { status_envio: "entregue", entregue_em: (dataDoMelhorEnvio(s?.entregueEm) ?? new Date()).toISOString(), atualizado_em: agora }
          : {})
      })
      .eq("numero_pedido", numero)
      .eq("status_envio", "postado");
  };

  const doSite = pedidos.filter((p) => p.melhor_envio_id).slice(0, MAX_ETIQUETAS_POR_RODADA);
  resumo.comEtiquetaDoSite = doSite.length;
  if (doSite.length > 0) {
    const situacoes = await situacaoDasEtiquetas(doSite.map((p) => String(p.melhor_envio_id))).catch(() => null);
    for (const p of doSite) {
      const s = situacoes?.[String(p.melhor_envio_id)] ?? null;
      if (!s) resumo.semResposta++;
      await anotar(p.numero_pedido, s);
    }
  }

  const soCodigo = pedidos.filter((p) => !p.melhor_envio_id && p.codigo_rastreio);
  resumo.soComCodigo = soCodigo.length;
  for (const p of soCodigo.slice(0, soContar ? 30 : MAX_BUSCAS_POR_CODIGO)) {
    let s: SituacaoEtiqueta | null = null;
    try {
      s = await etiquetaPeloRastreio(String(p.codigo_rastreio));
    } catch {
      resumo.semResposta++;
      continue;
    }
    if (s) resumo.achadosPeloCodigo++;
    await anotar(p.numero_pedido, s);
  }
  return resumo;
}

// 30/12/2026 (Brunno): codigo de rastreio registrado FORA do painel (pelo assistente, direto no
// banco) tambem gera o e-mail "seu pedido foi enviado" - antes so' o botao do painel mandava.
// So' pedidos postados nos ultimos 3 dias e ainda nao entregues; a funcao do e-mail nunca manda
// duas vezes.
async function emailsDeRastreioQueFaltam(supabase: NonNullable<ReturnType<typeof clienteServico>>): Promise<number> {
  const desde = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("pedidos")
    .select("numero_pedido")
    .eq("forma_envio", "correios")
    .eq("status_envio", "postado")
    .not("codigo_rastreio", "is", null)
    .not("email", "is", null)
    .is("email_rastreio_enviado_em", null)
    .gte("postado_em", desde)
    .limit(10);
  let enviados = 0;
  for (const p of (data ?? []) as Array<{ numero_pedido: string }>) {
    const r = await enviarEmailRastreioPedido(p.numero_pedido);
    if (r.ok) enviados++;
  }
  return enviados;
}

async function processar(
  soContar: boolean
): Promise<{ ok: boolean; entregas?: ResumoEntregas; avaliacoesPedidas?: number; rastreiosEnviados?: number }> {
  const supabase = clienteServico();
  if (!supabase) return { ok: false };
  if (soContar) return { ok: true, entregas: await conferirEntregas(supabase, true) };
  await marcarPostados(supabase);
  const entregas = await conferirEntregas(supabase, false);
  const rastreiosEnviados = await emailsDeRastreioQueFaltam(supabase);
  const avaliacoesPedidas = await enviarPedidosDeAvaliacao(supabase);
  return { ok: true, entregas, avaliacoesPedidas, rastreiosEnviados };
}

// Chamada pelo relogio do banco (pg_cron, job "postagens-e-entregas"). Devolve so' contagens,
// nunca dado de cliente ou de pedido. Corpo {"conferir": true} = so' conta, nao grava nem envia.
export async function POST(request: NextRequest) {
  if (request.headers.get("x-rotina") !== "mozz") return NextResponse.json({ ok: false }, { status: 404 });
  try {
    const corpo = (await request.json().catch(() => ({}))) as { conferir?: boolean };
    const resultado = await processar(corpo?.conferir === true);
    return NextResponse.json(resultado);
  } catch (erro) {
    console.error("Rotina de postagens:", erro instanceof Error ? erro.message.slice(0, 200) : erro);
    return NextResponse.json({ ok: false });
  }
}
