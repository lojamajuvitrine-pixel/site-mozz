import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin, ehAdminComSenha } from "@/lib/admin";
import {
  clienteServico,
  COLUNAS_PEDIDO,
  montarPedido,
  normalizarLeitura,
  numeroDoQr,
  pecaDoCodigo,
  type Conferencia,
  type LinhaPedido,
  type PedidoOperacao
} from "@/lib/operacao";
import { MOTIVOS_PROBLEMA } from "@/lib/operacao";
import { gerarEtiquetaDoPedido } from "@/lib/etiquetaPedido";
import { NOME_SERVICO, SERVICO_MINI_ENVIOS } from "@/lib/frete";
import { alertarPecaNaoEncontrada } from "@/lib/alertasLoja";
import { marcarAtendidoBlingPorNumeroLoja } from "@/lib/bling";

// Postado/entregue -> Atendido no Bling. Falha no Bling nao trava o painel.
async function atendidoNoBling(numero: string) {
  try {
    await marcarAtendidoBlingPorNumeroLoja(numero);
  } catch (erro) {
    console.error(`Bling: nao marcou Atendido o pedido ${numero}:`, erro instanceof Error ? erro.message.slice(0, 200) : erro);
  }
}

import { linkImpressaoEtiquetas, rastreioDaEtiqueta } from "@/lib/melhorEnvio";
import { enviarEmailRastreioPedido } from "@/lib/emailRastreio";

// Painel de separacao (06/12/2026) - ver lib/operacao.ts.
// acoes: "ler" (codigo lido pela camera ou digitado), "entregue-retirada", "enviado-antigo"
// (tira da lista um pedido que ja tinha sido enviado antes do painel) e "imprimir-correios".
type Corpo = {
  acao?: "ler" | "entregue-retirada" | "enviado-antigo" | "imprimir-correios" | "nao-encontrei" | "gerar-etiqueta" | "postado-na-caixa";
  observacao?: string;
  itensProblema?: number[];
  motivo?: string;
  numero?: string;
  numeros?: string[];
  codigo?: string;
  operador?: string;
  envio?: "mini" | "pac";
};

type Resultado = { ok: boolean; mensagem: string; pedido?: PedidoOperacao; url?: string };

async function autorizado() {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  return (await ehAdmin(user?.email, "operacao")) && (await ehAdminComSenha(supabase, "operacao"));
}

function resposta(r: Resultado, status = 200) {
  return NextResponse.json(r, { status });
}

export async function POST(request: NextRequest) {
  if (!(await autorizado())) return resposta({ ok: false, mensagem: "Não autorizado" }, 401);
  const supabase = clienteServico();
  if (!supabase) return resposta({ ok: false, mensagem: "Supabase não configurado" }, 500);

  const corpo = (await request.json()) as Corpo;
  const operador = (corpo.operador ?? "").trim().slice(0, 40) || null;
  const agora = new Date().toISOString();

  if (corpo.acao === "imprimir-correios") {
    const numeros = (corpo.numeros ?? []).slice(0, 50);
    const { data } = await supabase.from("pedidos").select("melhor_envio_id").in("numero_pedido", numeros);
    const ids = (data ?? []).map((l) => l.melhor_envio_id).filter(Boolean).map(String);
    if (ids.length === 0) return resposta({ ok: false, mensagem: "Nenhum desses pedidos tem etiqueta dos Correios gerada." });
    try {
      return resposta({ ok: true, mensagem: `${ids.length} etiqueta(s)`, url: await linkImpressaoEtiquetas(ids) });
    } catch (erro) {
      return resposta({ ok: false, mensagem: erro instanceof Error ? erro.message : "Erro ao gerar o PDF" });
    }
  }

  const numero = (corpo.numero ?? "").trim();
  const { data: linhaBruta } = await supabase.from("pedidos").select(COLUNAS_PEDIDO).eq("numero_pedido", numero).maybeSingle();
  if (!linhaBruta) return resposta({ ok: false, mensagem: "Pedido não encontrado" }, 404);
  const linha = linhaBruta as unknown as LinhaPedido;

  async function atualizar(campos: Record<string, unknown>, mensagem: string, ok = true): Promise<NextResponse> {
    if (Object.keys(campos).length > 0) await supabase!.from("pedidos").update(campos).eq("numero_pedido", numero);
    const { data: nova } = await supabase!.from("pedidos").select(COLUNAS_PEDIDO).eq("numero_pedido", numero).maybeSingle();
    return resposta({ ok, mensagem, pedido: await montarPedido(supabase!, nova as unknown as LinhaPedido, { buscarCodigos: false }) });
  }

  if (corpo.acao === "enviado-antigo") {
    await atendidoNoBling(numero);
    return atualizar({ postado_em: agora, postado_por: `${operador ?? "painel"} (já enviado antes)` }, "Pedido marcado como já enviado.");
  }

  const pedido = await montarPedido(supabase, linha, { buscarCodigos: true });

  // 18/12/2026: check na lista "Hoje" - a vendedora marca que o pacote ja' esta' nos Correios, sem
  // precisar ler a etiqueta. So' vale para pedido ja' embalado e com etiqueta. O codigo de rastreio
  // que o Melhor Envio ainda nao devolveu e' completado depois pela rotina de postagens.
  if (corpo.acao === "postado-na-caixa") {
    if (pedido.etapa !== "postar") return resposta({ ok: false, mensagem: "Este pedido ainda não está na etapa de postar.", pedido });
    if (!pedido.melhorEnvioId) return resposta({ ok: false, mensagem: "Este pedido ainda não tem etiqueta dos Correios.", pedido });
    const campos: Record<string, unknown> = {};
    let rastreio = pedido.codigoRastreio;
    if (!rastreio) {
      const r = await rastreioDaEtiqueta(pedido.melhorEnvioId).catch(() => null);
      if (r?.codigoRastreio) {
        rastreio = r.codigoRastreio;
        campos.codigo_rastreio = r.codigoRastreio;
        campos.link_rastreio = r.linkRastreio;
      }
    }
    const resultado = await atualizar(
      { ...campos, postado_em: agora, postado_por: `${operador ?? "painel"} (marcou na lista)`, status_envio: "postado" },
      "Pedido marcado como postado."
    );
    if (rastreio && !linha.email_rastreio_enviado_em) await enviarEmailRastreioPedido(numero);
    await atendidoNoBling(numero);
    return resultado;
  }

  // 11/12/2026: peca nao encontrada -> pedido para, sem etiqueta, e o Brunno e' avisado.
  if (corpo.acao === "nao-encontrei") {
    const observacao = (corpo.observacao ?? "").trim().slice(0, 500);
    const motivo = MOTIVOS_PROBLEMA.find((m) => m === corpo.motivo);
    const escolhidos = pedido.itens.filter((i) => (corpo.itensProblema ?? []).includes(i.indice));
    if (escolhidos.length === 0) return resposta({ ok: false, mensagem: "Marque qual peça deu problema.", pedido });
    if (!motivo) return resposta({ ok: false, mensagem: "Escolha o que aconteceu com a peça.", pedido });
    if (motivo === "Outro" && !observacao) return resposta({ ok: false, mensagem: "Em \"Outro\", escreva o que aconteceu.", pedido });
    const pecas = escolhidos.map((i) => [i.nome, i.cor, i.tamanho && `tam. ${i.tamanho}`].filter(Boolean).join(" ")).join("; ");
    const problema = `${pecas} – ${motivo}${observacao ? `. Obs.: ${observacao}` : ""}`;
    await alertarPecaNaoEncontrada({
      numeroPedido: numero,
      nome: pedido.nome,
      itens: pedido.itens.map((i) => ({ nome: [i.nome, i.cor, i.tamanho && `tam. ${i.tamanho}`].filter(Boolean).join(" "), qtd: i.quantidade })),
      observacao: problema,
      operador
    });
    return atualizar(
      { status_envio: "problema", problema, problema_em: agora },
      "Pedido marcado com problema. O Brunno foi avisado e vai falar com a cliente."
    );
  }

  // Gera (ou tenta de novo) a etiqueta de um pedido ja' separado.
  if (corpo.acao === "gerar-etiqueta") {
    if (!linha.separado_em) return resposta({ ok: false, mensagem: "Primeiro separe as peças.", pedido });
    // 29/12/2026: PAC ou Mini Envios e' escolhido aqui, com a peca na mao.
    if (pedido.escolheEnvio) {
      if (corpo.envio !== "mini" && corpo.envio !== "pac") {
        return resposta({ ok: false, mensagem: "Escolha se o pacote vai por Mini Envios ou PAC.", pedido });
      }
      const servicoId = corpo.envio === "mini" ? SERVICO_MINI_ENVIOS : 1;
      const { error } = await supabase
        .from("pedidos")
        .update({ envio_servico_id: servicoId, servico: NOME_SERVICO[servicoId], transportadora: "Correios" })
        .eq("numero_pedido", numero);
      if (error) return resposta({ ok: false, mensagem: "Não consegui gravar o tipo de envio. Tente de novo.", pedido });
    }
    const r = await gerarEtiquetaDoPedido(supabase, numero);
    return atualizar({}, r.mensagem, r.ok);
  }

  if (corpo.acao === "entregue-retirada") {
    if (pedido.etapa !== "entregar") return resposta({ ok: false, mensagem: "Primeiro separe e embale o pedido.", pedido });
    await atendidoNoBling(numero);
    return atualizar({ postado_em: agora, postado_por: operador, status_envio: "entregue", entregue_em: agora }, "Entregue na loja.");
  }

  if (corpo.acao !== "ler" || !corpo.codigo) return resposta({ ok: false, mensagem: "Leitura vazia", pedido }, 400);
  const lido = normalizarLeitura(corpo.codigo);
  const conferencia: Conferencia = { ...((linha.conferencia ?? {}) as Conferencia) };

  // Separar e embalar: a peca lida tem que ser uma das que faltam.
  if (pedido.etapa === "separar" || pedido.etapa === "embalar") {
    const qrDoPedido = numeroDoQr(lido);
    if (qrDoPedido) {
      if (qrDoPedido !== pedido.numero.toUpperCase()) {
        return resposta({ ok: false, mensagem: `Esta etiqueta interna é do pedido ${qrDoPedido}, não deste.`, pedido });
      }
      if (pedido.etapa === "separar") return resposta({ ok: false, mensagem: "Primeiro separe as peças; o QR é lido na embalagem.", pedido });
      conferencia.qr = true;
      const completo = pedido.itens.every((i) => i.embaladas >= i.quantidade);
      return atualizar(
        completo ? { conferencia, embalado_em: agora, embalado_por: operador } : { conferencia },
        completo ? "Etiqueta interna certa. Pedido embalado." : "Etiqueta interna certa. Agora leia as peças no pacote."
      );
    }
    if (pedido.etapa === "embalar" && !conferencia.qr) {
      return resposta({ ok: false, mensagem: "Leia primeiro o QR da etiqueta interna Mozz.", pedido });
    }
    const campo = pedido.etapa === "separar" ? "separar" : "embalar";
    const contagem = { ...(conferencia[campo] ?? {}) };
    const alvo = pedido.itens.find((i) => i.codigo && normalizarLeitura(i.codigo) === lido && Number(contagem[i.indice] ?? 0) < i.quantidade);
    if (!alvo) {
      const jaConferida = pedido.itens.find((i) => i.codigo && normalizarLeitura(i.codigo) === lido);
      if (jaConferida) return resposta({ ok: false, mensagem: `${jaConferida.nome} já foi conferida.`, pedido });
      const semCodigo = pedido.itens.filter((i) => !i.codigo);
      const outra = await pecaDoCodigo(supabase, lido);
      const pede = pedido.itens.map((i) => [i.nome, i.cor, i.tamanho && `tam. ${i.tamanho}`].filter(Boolean).join(" ")).join("; ");
      const extra = semCodigo.length > 0 ? " (alguma peça do pedido está sem código no Bling)" : "";
      return resposta({
        ok: false,
        mensagem: `Peça errada: você leu ${outra ?? `o código ${lido}`}. O pedido pede: ${pede}${extra}.`,
        pedido
      });
    }
    contagem[alvo.indice] = Number(contagem[alvo.indice] ?? 0) + 1;
    conferencia[campo] = contagem;
    const completo = pedido.itens.every((i) => Number(contagem[i.indice] ?? 0) >= i.quantidade);
    const peca = [alvo.nome, alvo.cor, alvo.tamanho && `tam. ${alvo.tamanho}`].filter(Boolean).join(" · ");
    if (campo === "separar") {
      if (!completo) return atualizar({ conferencia }, `Peça certa: ${peca}.`);
      // Separacao completa: so' agora a etiqueta dos Correios e' comprada (11/12/2026).
      await supabase.from("pedidos").update({ conferencia, separado_em: agora, separado_por: operador, problema: null }).eq("numero_pedido", numero);
      if (pedido.formaEnvio !== "correios") return atualizar({}, `Peça certa: ${peca}. Separação completa.`);
      if (pedido.escolheEnvio) return atualizar({}, `Peça certa: ${peca}. Separação completa. Agora escolha o envio.`);
      const etiqueta = await gerarEtiquetaDoPedido(supabase, numero);
      return atualizar({}, `Peça certa: ${peca}. Separação completa. ${etiqueta.mensagem}`, etiqueta.ok);
    }
    const pronto = completo && conferencia.qr;
    return atualizar(
      pronto ? { conferencia, embalado_em: agora, embalado_por: operador } : { conferencia },
      pronto ? `Peça certa: ${peca}. Pedido embalado.` : `Peça certa: ${peca}.`
    );
  }

  // Postar: a etiqueta dos Correios lida tem que ser deste pedido.
  if (pedido.etapa === "postar") {
    let rastreio = pedido.codigoRastreio ? normalizarLeitura(pedido.codigoRastreio) : null;
    const campos: Record<string, unknown> = {};
    if (!rastreio && pedido.melhorEnvioId) {
      const r = await rastreioDaEtiqueta(pedido.melhorEnvioId).catch(() => null);
      if (r?.codigoRastreio) {
        rastreio = normalizarLeitura(r.codigoRastreio);
        campos.codigo_rastreio = r.codigoRastreio;
        campos.link_rastreio = r.linkRastreio;
      }
    }
    if (rastreio && lido !== rastreio) {
      const { data: dono } = await supabase.from("pedidos").select("numero_pedido").eq("codigo_rastreio", lido).maybeSingle();
      return resposta({
        ok: false,
        mensagem: dono ? `Esta etiqueta dos Correios é do pedido ${dono.numero_pedido}. Não cole neste pacote.` : "Esta etiqueta dos Correios não é deste pedido.",
        pedido
      });
    }
    if (!rastreio) {
      if (!/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(lido)) return resposta({ ok: false, mensagem: "Leia o código de rastreio da etiqueta dos Correios (ex.: AB123456789BR).", pedido });
      const { data: dono } = await supabase.from("pedidos").select("numero_pedido").eq("codigo_rastreio", lido).maybeSingle();
      if (dono && dono.numero_pedido !== numero) return resposta({ ok: false, mensagem: `Esta etiqueta dos Correios é do pedido ${dono.numero_pedido}.`, pedido });
      campos.codigo_rastreio = lido;
      campos.link_rastreio = `https://www.melhorrastreio.com.br/rastreio/${lido}`;
    }
    const resultado = await atualizar(
      { ...campos, postado_em: agora, postado_por: operador, status_envio: "postado" },
      "Etiqueta certa. Pedido postado."
    );
    if (!linha.email_rastreio_enviado_em) await enviarEmailRastreioPedido(numero);
    await atendidoNoBling(numero);
    return resultado;
  }

  return resposta({ ok: false, mensagem: "Este pedido já foi concluído.", pedido });
}
