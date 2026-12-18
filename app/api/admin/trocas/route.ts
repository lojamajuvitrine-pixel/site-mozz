import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ehAdminComSenha, acessoAdmin } from "@/lib/admin";
import { clienteServico } from "@/lib/operacao";
import { entradaEstoqueBling, saidaEstoqueBling } from "@/lib/bling";
import { gerarEtiquetaDoPedido } from "@/lib/etiquetaPedido";
import {
  ATENDENTES_TROCA,
  FORMAS_DE_VOLTA,
  MOTIVOS_TROCA,
  TIPOS_TROCA,
  ehTroca,
  type ItemTroca,
  type OpcaoPeca,
  type PedidoParaTroca,
  type Troca
} from "@/lib/trocas";

// Trocas e devolucoes (18/12/2026) - ver lib/trocas.ts. Mesma trava do painel de separacao:
// e-mail autorizado na area "operacao" e sessao aberta com senha. A tabela "trocas" nao tem
// politica de leitura: so' este servidor mexe nela.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Corpo = {
  acao?: "buscar-pedidos" | "opcoes-peca" | "buscar-peca" | "abrir" | "codigo-enviado" | "cliente-postou" | "receber" | "concluir" | "cancelar";
  idPeca?: number | string | null;
  pecaNovaId?: number | string | null;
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
      .is("troca_de", null)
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

  // Tamanhos do mesmo modelo da peca que volta (o nome no Bling e' "Modelo - cor - tamanho").
  if (corpo.acao === "opcoes-peca") {
    const { data: peca } = await supabase.from("estoque_bling").select("nome").eq("id", Number(corpo.idPeca) || 0).maybeSingle();
    const nome = String(peca?.nome ?? "");
    const corte = nome.lastIndexOf(" - ");
    if (!nome || corte < 0) return responder(true, "", { opcoes: [] });
    const base = nome.slice(0, corte).replace(/[%_\\]/g, "\\$&");
    const { data } = await supabase.from("estoque_bling").select("id, nome, saldo").like("nome", `${base} - %`).order("nome").limit(20);
    const opcoes: OpcaoPeca[] = (data ?? []).map((o) => ({ id: Number(o.id), nome: String(o.nome), saldo: Number(o.saldo ?? 0) }));
    return responder(true, "", { opcoes });
  }

  if (corpo.acao === "buscar-peca") {
    const busca = texto(corpo.busca, 60).replace(/[%,()_\\]/g, " ").trim();
    if (busca.length < 3) return responder(false, "Digite pelo menos 3 letras do nome da peça.", { opcoes: [] });
    const { data } = await supabase.from("estoque_bling").select("id, nome, saldo").ilike("nome", `%${busca.split(/\s+/).join("%")}%`).gt("saldo", 0).order("nome").limit(20);
    const opcoes: OpcaoPeca[] = (data ?? []).map((o) => ({ id: Number(o.id), nome: String(o.nome), saldo: Number(o.saldo ?? 0) }));
    return responder(true, opcoes.length ? "" : "Nenhuma peça com estoque com esse nome.", { opcoes });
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
    let pecaNova = texto(corpo.pecaNova, 300);
    let pecaNovaId: number | null = null;
    if (ehTroca(tipo)) {
      const { data: nova } = await supabase.from("estoque_bling").select("id, nome, saldo").eq("id", Number(corpo.pecaNovaId) || 0).maybeSingle();
      if (!nova) return responder(false, "Escolha na lista a peça que vai no lugar.");
      if (Number(nova.saldo ?? 0) <= 0) return responder(false, "Essa peça está sem estoque. Escolha outra ou confira o estoque no Bling.");
      pecaNovaId = Number(nova.id);
      pecaNova = String(nova.nome);
    }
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
      peca_nova_id: pecaNovaId,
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
    if (!comoVolta.startsWith("Correios")) return responder(true, "Registrado: a cliente traz a peça na loja.");
    if (!ehTroca(troca.tipo)) return responder(true, "Código de postagem registrado.");
    if (troca.pedido_troca) return responder(true, `Código de postagem registrado. O pedido de troca ${troca.pedido_troca} já está em Separar e enviar.`);
    if (!troca.peca_nova_id) return responder(true, "Código de postagem registrado. Este caso não tem a peça nova escolhida pela lista, então o pedido de troca não foi criado: avise o Brunno.");

    // Pedido de troca: a peca certa entra na fila de Separar e enviar, com o endereco do pedido
    // original. Pode separar e embalar; a etiqueta so' sai quando marcarem "Cliente postou".
    const { data: original } = await supabase
      .from("pedidos")
      .select("cpf, nome, email, telefone, endereco, itens, transportadora, servico, envio_servico_id")
      .eq("numero_pedido", troca.numero_pedido)
      .maybeSingle();
    if (!original?.endereco) return responder(false, "Código registrado, mas o pedido original não tem endereço: o pedido de troca não foi criado. Avise o Brunno.");
    const numeroTroca = `TROCA-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
    const valorPeca = Number((troca.itens ?? [])[0]?.valor ?? 0) || 0;
    const { error: erroPedido } = await supabase.from("pedidos").insert({
      numero_pedido: numeroTroca,
      cpf: original.cpf,
      nome: original.nome,
      email: original.email,
      telefone: original.telefone,
      itens: [{ id: troca.peca_nova_id, qtd: 1, nome: troca.peca_nova ?? "Peça da troca", valor: valorPeca }],
      subtotal: 0,
      frete: 0,
      valor_total: 0,
      forma_envio: "correios",
      endereco: original.endereco,
      status_envio: "aguardando_etiqueta",
      transportadora: "Correios",
      servico: original.servico ?? "PAC",
      envio_servico_id: original.envio_servico_id ?? (String(original.servico ?? "").toUpperCase() === "SEDEX" ? 2 : 1),
      origem: `troca do pedido ${troca.numero_pedido}`,
      troca_de: troca.numero_pedido,
      aguarda_cliente_postar: true
    });
    if (erroPedido) return responder(false, "Código registrado, mas o pedido de troca não foi criado. Tente de novo ou avise o Brunno.");
    await supabase.from("trocas").update({ pedido_troca: numeroTroca }).eq("id", id);
    let avisoEstoque = "";
    if (!troca.peca_reservada_em) {
      try {
        await saidaEstoqueBling(Number(troca.peca_nova_id), 1, `Reservada para troca do pedido ${troca.numero_pedido} (painel do site)`);
        await supabase.from("trocas").update({ peca_reservada_em: new Date().toISOString() }).eq("id", id);
      } catch (erro) {
        console.error(`Trocas: nao reservou a peca nova (${troca.numero_pedido}):`, erro instanceof Error ? erro.message.slice(0, 200) : erro);
        avisoEstoque = " ATENÇÃO: a peça nova NÃO saiu do estoque no Bling; dê a saída à mão.";
      }
    }
    return responder(!avisoEstoque, `Código registrado. Pedido de troca ${numeroTroca} criado em Separar e enviar: separe e embale a peça nova, sem postar.${avisoEstoque}`);
  }

  // A cliente postou a peca que volta: libera a etiqueta do pedido de troca.
  if (corpo.acao === "cliente-postou") {
    if (!troca.pedido_troca) return responder(false, "Este caso não tem pedido de troca.");
    if (troca.cliente_postou_em) return responder(false, "Já estava marcado que a cliente postou.");
    if (troca.etapa !== "codigo_enviado" && troca.etapa !== "recebida") return responder(false, "Este caso não está aguardando a postagem da cliente.");
    await supabase.from("trocas").update({ cliente_postou_em: agora, atualizado_em: agora }).eq("id", id);
    const { data: pedidoTroca } = await supabase
      .from("pedidos")
      .update({ aguarda_cliente_postar: false, atualizado_em: agora })
      .eq("numero_pedido", troca.pedido_troca)
      .select("separado_em, melhor_envio_id")
      .maybeSingle();
    if (pedidoTroca?.separado_em && !pedidoTroca.melhor_envio_id) {
      const etiqueta = await gerarEtiquetaDoPedido(supabase, troca.pedido_troca);
      return responder(etiqueta.ok, `Liberado. ${etiqueta.mensagem}`);
    }
    return responder(true, `Liberado: o pedido ${troca.pedido_troca} já pode seguir em Separar e enviar; a etiqueta sai na separação.`);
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
    if (ehTroca(troca.tipo) && !corpo.baixaPecaNova && !troca.peca_reservada_em) return responder(false, "Confirme que a peça nova saiu do estoque no Bling.");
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
    // desfaz o pedido de troca (se ainda nao tem etiqueta) e devolve a peca reservada ao estoque
    let extra = "";
    if (troca.pedido_troca) {
      const { data: pt } = await supabase.from("pedidos").select("melhor_envio_id, postado_em").eq("numero_pedido", troca.pedido_troca).maybeSingle();
      if (pt?.melhor_envio_id || pt?.postado_em) return responder(false, `O pedido de troca ${troca.pedido_troca} já tem etiqueta ou já foi postado. Fale com o Brunno antes de cancelar.`);
      if (pt) await supabase.from("pedidos").delete().eq("numero_pedido", troca.pedido_troca).is("melhor_envio_id", null).is("postado_em", null);
      extra = ` O pedido ${troca.pedido_troca} saiu da fila.`;
    }
    if (troca.peca_reservada_em && troca.peca_nova_id) {
      try {
        await entradaEstoqueBling(Number(troca.peca_nova_id), 1, `Troca cancelada do pedido ${troca.numero_pedido}: peca reservada volta ao estoque`);
        extra += " A peça reservada voltou ao estoque.";
      } catch {
        extra += " ATENÇÃO: a peça reservada NÃO voltou ao estoque no Bling; dê a entrada à mão.";
      }
    }
    await supabase.from("trocas").update({ etapa: "cancelada", cancelada_em: agora, cancelada_motivo: motivo, atualizado_em: agora, peca_reservada_em: null }).eq("id", id);
    return responder(true, `Caso cancelado.${extra}`);
  }

  return responder(false, "Ação desconhecida.");
}
