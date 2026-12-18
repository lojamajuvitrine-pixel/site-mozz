import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ehAdminComSenha, acessoAdmin } from "@/lib/admin";
import { clienteServico } from "@/lib/operacao";
import { entradaEstoqueBling } from "@/lib/bling";
import {
  ATENDENTES_TROCA,
  FORMAS_DE_VOLTA,
  MOTIVOS_TROCA,
  TIPOS_TROCA,
  ehTroca,
  type ItemTroca,
  type PedidoParaTroca,
  type Troca
} from "@/lib/trocas";

// Trocas e devolucoes (18/12/2026) - ver lib/trocas.ts. Mesma trava do painel de separacao:
// e-mail autorizado na area "operacao" e sessao aberta com senha. A tabela "trocas" nao tem
// politica de leitura: so' este servidor mexe nela.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Corpo = {
  acao?: "buscar-pedidos" | "abrir" | "codigo-enviado" | "receber" | "concluir" | "cancelar";
  busca?: string;
  id?: string;
  numero?: string;
  indices?: number[];
  tipo?: string;
  motivo?: string;
  atendente?: string;
  pecaNova?: string;
  observacoes?: string;
  comoVolta?: string;
  codigoPostagem?: string;
  emCondicao?: boolean;
  conferenciaObs?: string;
  resolucao?: string;
  valorDevolvido?: number | null;
  baixaPecaNova?: boolean;
  motivoCancelamento?: string;
};

const texto = (v: unknown, max = 500) => String(v ?? "").trim().slice(0, max);

function itensDoPedido(itens: unknown): ItemTroca[] {
  if (!Array.isArray(itens)) return [];
  return itens.map((i) => {
    const x = (i ?? {}) as Record<string, unknown>;
    return {
      id: (x.id as number | string | null) ?? null,
      nome: texto(x.nome, 200) || "peça",
      qtd: Number(x.qtd ?? x.quantidade ?? 1) || 1,
      valor: x.valor == null ? null : Number(x.valor)
    };
  });
}

async function autorizado() {
  const supabase = createClient();
  if (!(await ehAdminComSenha(supabase, "operacao"))) return null;
  const {
    data: { user }
  } = await supabase.auth.getUser();
  const acesso = await acessoAdmin(user?.email);
  return { quem: acesso?.nome || "painel" };
}

async function listar() {
  const supabase = clienteServico();
  if (!supabase) return { abertas: [] as Troca[], encerradas: [] as Troca[] };
  const desde = new Date(Date.now() - 30 * 86400000).toISOString();
  const [{ data: abertas }, { data: encerradas }] = await Promise.all([
    supabase.from("trocas").select("*").in("etapa", ["solicitada", "codigo_enviado", "recebida"]).order("criado_em", { ascending: true }).limit(200),
    supabase.from("trocas").select("*").in("etapa", ["concluida", "cancelada"]).gte("atualizado_em", desde).order("atualizado_em", { ascending: false }).limit(60)
  ]);
  return { abertas: (abertas ?? []) as Troca[], encerradas: (encerradas ?? []) as Troca[] };
}

export async function GET() {
  if (!(await autorizado())) return NextResponse.json({ ok: false, mensagem: "Sem permissão." }, { status: 403 });
  return NextResponse.json({ ok: true, ...(await listar()) });
}

export async function POST(request: NextRequest) {
  const sessao = await autorizado();
  if (!sessao) return NextResponse.json({ ok: false, mensagem: "Sem permissão." }, { status: 403 });
  const supabase = clienteServico();
  if (!supabase) return NextResponse.json({ ok: false, mensagem: "Banco não configurado." }, { status: 500 });
  const corpo = (await request.json().catch(() => ({}))) as Corpo;
  const agora = new Date().toISOString();
  const responder = async (ok: boolean, mensagem: string, extra: Record<string, unknown> = {}) =>
    NextResponse.json({ ok, mensagem, ...(await listar()), ...extra });

  if (corpo.acao === "buscar-pedidos") {
    const busca = texto(corpo.busca, 60).replace(/[%,()]/g, " ").trim();
    if (busca.length < 3) return responder(false, "Digite pelo menos 3 letras do nome ou o número do pedido.", { pedidos: [] });
    const desde = new Date(Date.now() - 180 * 86400000).toISOString();
    const { data } = await supabase
      .from("pedidos")
      .select("numero_pedido, nome, criado_em, valor_total, itens")
      .or(`nome.ilike.%${busca}%,numero_pedido.ilike.%${busca}%`)
      .gte("criado_em", desde)
      .order("criado_em", { ascending: false })
      .limit(12);
    const numeros = (data ?? []).map((p) => String(p.numero_pedido));
    const { data: emAberto } = numeros.length
      ? await supabase.from("trocas").select("numero_pedido").in("numero_pedido", numeros).in("etapa", ["solicitada", "codigo_enviado", "recebida"])
      : { data: [] as Array<{ numero_pedido: string }> };
    const comTroca = new Set((emAberto ?? []).map((t) => String(t.numero_pedido)));
    const pedidos: PedidoParaTroca[] = (data ?? []).map((p) => ({
      numero: String(p.numero_pedido),
      nome: String(p.nome ?? ""),
      criadoEm: String(p.criado_em),
      total: Number(p.valor_total ?? 0),
      itens: itensDoPedido(p.itens),
      trocaAberta: comTroca.has(String(p.numero_pedido))
    }));
    return responder(true, pedidos.length ? "" : "Nenhum pedido encontrado com esse nome ou número.", { pedidos });
  }

  if (corpo.acao === "abrir") {
    const tipo = TIPOS_TROCA.find((t) => t.valor === corpo.tipo)?.valor;
    const motivo = MOTIVOS_TROCA.find((m) => m === corpo.motivo);
    const atendente = ATENDENTES_TROCA.find((a) => a === corpo.atendente);
    if (!tipo) return responder(false, "Escolha o tipo: troca ou devolução.");
    if (!motivo) return responder(false, "Escolha o motivo.");
    if (!atendente) return responder(false, "Escolha quem está atendendo.");
    const observacoes = texto(corpo.observacoes);
    if (motivo === "Outro" && !observacoes) return responder(false, "Em \"Outro\", escreva o motivo nas observações.");
    const pecaNova = texto(corpo.pecaNova, 300);
    if (ehTroca(tipo) && !pecaNova) return responder(false, "Escreva o que a cliente quer no lugar (peça, cor e tamanho).");
    const { data: pedido } = await supabase
      .from("pedidos")
      .select("numero_pedido, nome, email, telefone, criado_em, postado_em, itens")
      .eq("numero_pedido", texto(corpo.numero, 40))
      .maybeSingle();
    if (!pedido) return responder(false, "Pedido não encontrado.");
    const todos = itensDoPedido(pedido.itens);
    const escolhidos = todos.filter((_, i) => (corpo.indices ?? []).includes(i));
    if (escolhidos.length === 0) return responder(false, "Marque qual peça vai voltar.");
    const { error } = await supabase.from("trocas").insert({
      numero_pedido: pedido.numero_pedido,
      cliente_nome: pedido.nome,
      cliente_telefone: pedido.telefone,
      cliente_email: pedido.email,
      pedido_em: pedido.postado_em ?? pedido.criado_em,
      tipo,
      motivo,
      atendente,
      itens: escolhidos,
      peca_nova: pecaNova || null,
      observacoes: observacoes || null
    });
    if (error) return responder(false, "Não foi possível abrir o caso. Tente de novo.");
    return responder(true, "Caso aberto.");
  }

  const id = texto(corpo.id, 40);
  const { data: linha } = id ? await supabase.from("trocas").select("*").eq("id", id).maybeSingle() : { data: null };
  const troca = linha as Troca | null;
  if (!troca) return responder(false, "Caso não encontrado.");

  if (corpo.acao === "codigo-enviado") {
    if (troca.etapa !== "solicitada") return responder(false, "Este caso já passou desta etapa.");
    const comoVolta = FORMAS_DE_VOLTA.find((f) => f === corpo.comoVolta);
    if (!comoVolta) return responder(false, "Escolha como a peça vai voltar.");
    const codigo = texto(corpo.codigoPostagem, 80);
    if (comoVolta.startsWith("Correios") && !codigo) return responder(false, "Digite o código de postagem enviado para a cliente.");
    await supabase
      .from("trocas")
      .update({ etapa: "codigo_enviado", como_volta: comoVolta, codigo_postagem: codigo || null, codigo_enviado_em: agora, atualizado_em: agora })
      .eq("id", id)
      .eq("etapa", "solicitada");
    return responder(true, comoVolta.startsWith("Correios") ? "Código de postagem registrado." : "Registrado: a cliente traz a peça na loja.");
  }

  if (corpo.acao === "receber") {
    if (troca.etapa !== "codigo_enviado") return responder(false, "Este caso não está aguardando a peça.");
    if (typeof corpo.emCondicao !== "boolean") return responder(false, "Marque se a peça está em condição de voltar à venda.");
    const obs = texto(corpo.conferenciaObs);
    if (!corpo.emCondicao && !obs) return responder(false, "Escreva o que a peça tem (defeito, uso, sem etiqueta...).");
    // "pega" o caso antes de falar com o Bling: dois cliques seguidos nao lancam o estoque duas vezes
    const { data: pego } = await supabase
      .from("trocas")
      .update({ etapa: "recebida", recebida_em: agora, recebida_por: sessao.quem, peca_em_condicao: corpo.emCondicao, conferencia_obs: obs || null, atualizado_em: agora })
      .eq("id", id)
      .eq("etapa", "codigo_enviado")
      .select("id");
    if (!pego || pego.length === 0) return responder(false, "Este caso já foi recebido por outra pessoa.");
    if (!corpo.emCondicao) return responder(true, "Peça recebida. Ela NÃO voltou ao estoque, porque foi marcada com problema.");
    const falhas: string[] = [];
    for (const item of troca.itens ?? []) {
      const idBling = Number(item.id);
      if (!idBling) {
        falhas.push(item.nome);
        continue;
      }
      try {
        await entradaEstoqueBling(idBling, item.qtd || 1, `Troca/devolucao do pedido ${troca.numero_pedido} (painel do site)`);
      } catch (erro) {
        console.error(`Trocas: estoque nao voltou (${troca.numero_pedido}):`, erro instanceof Error ? erro.message.slice(0, 200) : erro);
        falhas.push(item.nome);
      }
    }
    if (falhas.length > 0) {
      return responder(false, `Peça recebida, mas o estoque NÃO voltou no Bling para: ${falhas.join("; ")}. Dê a entrada à mão no Bling e avise o Brunno.`);
    }
    await supabase.from("trocas").update({ estoque_devolvido_em: new Date().toISOString() }).eq("id", id);
    return responder(true, "Peça recebida e de volta ao estoque do Bling. Em alguns minutos ela aparece à venda no site.");
  }

  if (corpo.acao === "concluir") {
    if (troca.etapa !== "recebida") return responder(false, "Primeiro confirme o recebimento da peça.");
    const resolucao = texto(corpo.resolucao);
    if (!resolucao) return responder(false, ehTroca(troca.tipo) ? "Escreva como a peça nova foi enviada (rastreio ou retirada)." : "Escreva como o valor foi devolvido.");
    if (ehTroca(troca.tipo) && !corpo.baixaPecaNova) return responder(false, "Confirme que a peça nova saiu do estoque no Bling.");
    const valor = corpo.valorDevolvido == null || Number.isNaN(Number(corpo.valorDevolvido)) ? null : Number(corpo.valorDevolvido);
    if (!ehTroca(troca.tipo) && (valor == null || valor <= 0)) return responder(false, "Digite o valor devolvido.");
    await supabase
      .from("trocas")
      .update({ etapa: "concluida", resolucao, valor_devolvido: valor, concluida_em: agora, concluida_por: sessao.quem, atualizado_em: agora })
      .eq("id", id)
      .eq("etapa", "recebida");
    return responder(true, "Caso concluído.");
  }

  if (corpo.acao === "cancelar") {
    if (troca.etapa === "concluida" || troca.etapa === "cancelada") return responder(false, "Este caso já está encerrado.");
    if (troca.etapa === "recebida") return responder(false, "A peça já foi recebida: conclua o caso em vez de cancelar.");
    const motivo = texto(corpo.motivoCancelamento);
    if (!motivo) return responder(false, "Escreva por que o caso foi cancelado.");
    await supabase.from("trocas").update({ etapa: "cancelada", cancelada_em: agora, cancelada_motivo: motivo, atualizado_em: agora }).eq("id", id);
    return responder(true, "Caso cancelado.");
  }

  return responder(false, "Ação desconhecida.");
}
