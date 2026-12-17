// Lanca no Bling uma venda fechada FORA do site (WhatsApp, link da maquina) - pedido do Brunno
// em 28/11/2026. So' pras excecoes que ele pede pelo chat ao assistente.
//
// Como o repositorio e' publico, NADA de dado pessoal passa pelo GitHub: o assistente grava a
// venda na tabela vendas_manuais do Supabase e dispara o workflow so' com o id da linha. O log
// mostra so' primeiro nome, pecas e valores; o resultado completo volta pra propria linha.
//
// Uso: tsx scripts/venda-manual.ts <id> <conferir|lancar>
//   conferir: monta o pedido e confere forma de pagamento/vendedora, sem criar nada no Bling
//   lancar:   cria o pedido no Bling (so' uma vez por linha - nunca duplica)
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { criarPedidoVendaBling, lancarEstoquePedidoBling, listarFormasPagamentoBling, listarVendedoresBling } from "../lib/bling";

type ItemManual = {
  produtoId?: number; // id da variacao no Bling, se ja souber
  produtoSite?: string; // id do produto no site (com cor + tamanho, resolve a variacao)
  cor?: string;
  tamanho?: string;
  nome?: string;
  quantidade: number;
  valor: number;
};

function dormir(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function semAcento(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

function acharPorNome<T>(lista: T[], nomeDe: (x: T) => string, procurado: string | null): T | null {
  if (!procurado) return null;
  const alvo = semAcento(procurado);
  return (
    lista.find((x) => semAcento(nomeDe(x)) === alvo) ??
    (lista.filter((x) => semAcento(nomeDe(x)).includes(alvo)).length === 1
      ? lista.find((x) => semAcento(nomeDe(x)).includes(alvo))!
      : null)
  );
}

// A venda tambem entra no painel /admin/pedidos do site (28/11/2026, pedido do Brunno), com o
// numero MANUAL-..., pra seguir o mesmo fluxo das vendas do site (etiqueta, rastreio, e-mail).
// Se ja existir (rodou de novo), nao duplica.
async function registrarNoPainel(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  v: {
    numeroPedidoLoja: string;
    cliente: { nome: string; cpf: string; email?: string };
    endereco: unknown;
    itens: Array<{ produtoId: number; quantidade: number; valor: number; nome?: string }>;
    frete: number;
    origem: string;
    // 17/12/2026 (Brunno): PAC ou SEDEX escolhido no carrinho de origem + WhatsApp da cliente - sem
    // isso o painel nao conseguia gerar a etiqueta da venda manual ("nao tem PAC ou SEDEX definido").
    servico: "PAC" | "SEDEX" | null;
    telefone: string | null;
  }
) {
  const subtotal = Math.round(v.itens.reduce((s, i) => s + i.quantidade * i.valor, 0) * 100) / 100;
  const { error } = await supabase.from("pedidos").upsert(
    {
      numero_pedido: v.numeroPedidoLoja,
      cpf: v.cliente.cpf,
      nome: v.cliente.nome,
      email: v.cliente.email || null,
      itens: v.itens.map((i) => ({ id: i.produtoId, qtd: i.quantidade, nome: i.nome ?? "", valor: i.valor })),
      subtotal,
      frete: v.frete,
      valor_total: Math.round((subtotal + v.frete) * 100) / 100,
      forma_envio: "correios",
      transportadora: v.servico ? "Correios" : null,
      servico: v.servico,
      envio_servico_id: v.servico === "SEDEX" ? 2 : v.servico === "PAC" ? 1 : null,
      telefone: v.telefone,
      endereco: v.endereco,
      status_envio: "aguardando_etiqueta",
      origem: v.origem
    } as never,
    { onConflict: "numero_pedido", ignoreDuplicates: true }
  );
  if (error) console.error("Nao consegui registrar no painel do site:", error.message);
}

async function main() {
  const [id, modo] = process.argv.slice(2);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id) || (modo !== "conferir" && modo !== "lancar")) {
    throw new Error("Uso: venda-manual.ts <id> <conferir|lancar>");
  }

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const salvar = (campos: Record<string, unknown>) =>
    supabase.from("vendas_manuais").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", id);

  const { data: venda, error } = await supabase.from("vendas_manuais").select("*").eq("id", id).single();
  if (error || !venda) throw new Error("Venda manual nao encontrada");
  if (venda.status === "lancado" || venda.bling_pedido_id) {
    console.log(`Venda ${id} ja foi lancada no Bling (pedido ${venda.bling_pedido_id}) - nada a fazer.`);
    return;
  }

  // Dados da cliente: da propria linha ou, se veio de um carrinho do site, do carrinho
  let cliente = venda.cliente as { nome: string; cpf: string; email?: string; telefone?: string } | null;
  let endereco = venda.endereco;
  let itens = (venda.itens ?? null) as ItemManual[] | null;
  let frete = venda.frete as number | null;
  let origemDaVenda = "whatsapp";
  let servicoEnvio: "PAC" | "SEDEX" | null = null;
  if (venda.checkout_id) {
    const { data: c } = await supabase.from("checkouts").select("*").eq("id", venda.checkout_id).single();
    if (!c) throw new Error("Carrinho de origem nao encontrado");
    origemDaVenda = c.origem ? `whatsapp (veio de ${c.origem})` : "whatsapp";
    cliente = cliente ?? { nome: c.nome, cpf: c.cpf, email: c.email ?? "", telefone: c.whatsapp ?? "" };
    endereco = endereco ?? c.endereco;
    frete = frete ?? Number(c.frete?.preco ?? 0);
    const servicoDoCarrinho = String(c.frete?.servico ?? "").trim().toUpperCase();
    servicoEnvio = servicoDoCarrinho === "SEDEX" || servicoDoCarrinho === "PAC" ? servicoDoCarrinho : null;
    itens =
      itens ??
      (c.itens as Array<{ id: string; cor: string; tamanho: string; nome: string; quantidade: number; preco: number }>).map(
        (i) => ({
          produtoSite: String(i.id).split("--")[0],
          cor: i.cor,
          tamanho: i.tamanho,
          nome: i.nome,
          quantidade: i.quantidade,
          valor: Number(i.preco)
        })
      );
  }
  const problemas: string[] = [];
  if (!cliente?.nome || !cliente?.cpf) problemas.push("falta nome ou CPF da cliente");
  if (!endereco?.cep || !endereco?.rua) problemas.push("falta endereco");
  if (!itens || itens.length === 0) problemas.push("sem pecas");

  // Resolve cada peca na variacao certa do Bling: pela tabela de estoque (nome do SKU termina
  // em " - <tamanho>" e tem a cor), com o catalogo do site como segunda opcao. Nao importa
  // lib/produtos.ts porque ele depende do React (so' roda dentro do Next).
  type ProdutoJson = {
    id: string;
    gruposBlingPorCorTamanho?: Record<string, Record<string, string[]>>;
    gruposBlingPorTamanho?: Record<string, string[]>;
  };
  const catalogo = JSON.parse(readFileSync("data/produtos.json", "utf8")) as ProdutoJson[];
  const itensBling: Array<{ produtoId: number; quantidade: number; valor: number; nome?: string }> = [];
  for (const item of itens ?? []) {
    let produtoId = item.produtoId ?? 0;
    if (!produtoId && item.produtoSite && item.tamanho) {
      const { data: skus } = await supabase
        .from("estoque_bling")
        .select("id, nome")
        .or(`id.eq.${Number(item.produtoSite)},id_pai.eq.${Number(item.produtoSite)}`);
      const doTamanho = (skus ?? []).filter((k) =>
        semAcento(String(k.nome)).endsWith(` - ${semAcento(item.tamanho!)}`)
      );
      const daCor = item.cor ? doTamanho.filter((k) => semAcento(String(k.nome)).includes(semAcento(item.cor!))) : [];
      const escolhido = daCor.length === 1 ? daCor[0] : doTamanho.length === 1 ? doTamanho[0] : null;
      if (escolhido) produtoId = Number(escolhido.id);
      if (!produtoId) {
        const p = catalogo.find((x) => x.id === item.produtoSite);
        const ids = (item.cor && p?.gruposBlingPorCorTamanho?.[item.cor]?.[item.tamanho]) || p?.gruposBlingPorTamanho?.[item.tamanho];
        if (ids && ids.length === 1) produtoId = Number(ids[0]);
      }
    }
    if (!produtoId) problemas.push(`nao achei a peca "${item.nome ?? item.produtoSite}" no Bling`);
    itensBling.push({ produtoId, quantidade: item.quantidade, valor: item.valor, nome: item.nome });
  }

  // Bling aceita so' 3 chamadas por segundo - tudo em sequencia, com pausa
  const formas = await listarFormasPagamentoBling();
  await dormir(1200);
  const vendedores = await listarVendedoresBling();
  const forma = acharPorNome(formas, (f) => f.descricao, venda.forma_pagamento);
  const vendedor = acharPorNome(vendedores, (v) => v.contato?.nome ?? "", venda.vendedor);
  if (!forma) problemas.push(`forma de pagamento "${venda.forma_pagamento ?? ""}" nao encontrada no Bling`);
  if (!vendedor) problemas.push(`vendedora "${venda.vendedor ?? ""}" nao encontrada no Bling`);

  const totalItens = itensBling.reduce((s, i) => s + i.quantidade * i.valor, 0);
  const resumo = {
    cliente: cliente?.nome ?? null,
    cidade: endereco ? `${endereco.cidade}/${endereco.uf}` : null,
    itens: itensBling.map((i) => ({ nome: i.nome, produtoId: i.produtoId, quantidade: i.quantidade, valor: i.valor })),
    frete: frete ?? 0,
    total: Math.round((totalItens + (frete ?? 0)) * 100) / 100,
    formaPagamento: forma ? forma.descricao : null,
    vendedora: vendedor ? vendedor.contato?.nome : null
  };
  console.log(
    `Resumo: ${String(cliente?.nome ?? "?").split(" ")[0]} | ${itensBling.length} peca(s) | total R$ ${resumo.total.toFixed(2)} | ${problemas.length} problema(s)`
  );

  if (modo === "conferir" || problemas.length > 0) {
    await salvar({
      status: problemas.length > 0 ? "com_problema" : "conferido",
      resultado: {
        resumo,
        problemas,
        formasDisponiveis: formas.map((f) => f.descricao),
        vendedorasDisponiveis: vendedores.map((v) => v.contato?.nome).filter(Boolean)
      }
    });
    if (modo === "lancar") throw new Error(`Nao lancado: ${problemas.length} problema(s) - ver a linha no Supabase`);
    return;
  }

  const numeroPedidoLoja = `MANUAL-${id.slice(0, 8).toUpperCase()}`;
  let resposta: { data?: { id?: number } } = {};
  await dormir(1500);
  try {
    for (let tentativa = 0; ; tentativa++) {
      try {
    resposta = await criarPedidoVendaBling({
    numeroPedidoLoja,
    cliente: { nome: cliente!.nome, cpf: cliente!.cpf, email: cliente!.email ?? "", telefone: cliente!.telefone },
    endereco,
    itens: itensBling.map(({ produtoId, quantidade, valor }) => ({ produtoId, quantidade, valor })),
    totalFrete: frete ?? 0,
    formaPagamentoId: forma!.id,
    vendedorId: vendedor!.id,
    observacoes: "Venda fechada fora do site (WhatsApp) - lancada pelo assistente",
    semLojaSite: false // 28/11/2026 (Brunno): vendas do WhatsApp sairam do site - mesma loja do site
    }) as { data?: { id?: number } };
        break;
      } catch (erro) {
        // limite por segundo do Bling: espera e tenta de novo (o pedido nao foi criado)
        if (tentativa < 3 && /erro 429/.test(erro instanceof Error ? erro.message : "")) {
          await dormir(2500);
          continue;
        }
        throw erro;
      }
    }
  } catch (erro) {
    // a mensagem do Bling pode citar dados da cliente - vai so' pra linha, nao pro log publico
    await salvar({ status: "erro", resultado: { resumo, erro: erro instanceof Error ? erro.message : String(erro) } });
    throw new Error("Bling recusou o pedido - detalhe gravado na linha do Supabase");
  }
  const blingId = resposta?.data?.id ? String(resposta.data.id) : null;
  // baixa o estoque na hora (29/11/2026) - o pedido entra "Em andamento", que nao baixa sozinho
  if (resposta?.data?.id) {
    await dormir(1200);
    try {
      const r = await lancarEstoquePedidoBling(resposta.data.id);
      console.log(`Estoque: ${r === "lancado" ? "lancado" : "ja estava lancado"}`);
    } catch (erro) {
      console.error("Estoque: nao consegui lancar - lancar a mao no Bling", erro instanceof Error ? erro.message.slice(0, 200) : erro);
    }
  }
  await salvar({ status: "lancado", bling_pedido_id: blingId, resultado: { resumo, numeroPedidoLoja } });
  await registrarNoPainel(supabase, {
    numeroPedidoLoja,
    cliente: cliente!,
    endereco,
    itens: itensBling,
    frete: frete ?? 0,
    origem: origemDaVenda,
    servico: servicoEnvio,
    telefone: cliente?.telefone ? String(cliente.telefone) : null
  });
  console.log(`Lancado no Bling: pedido ${blingId} (${numeroPedidoLoja})`);
  await avisarGoogle(id);
}

// Avisa o Google que o carrinho do site virou venda (29/11/2026) - ver
// app/api/conversao-venda-manual. Se falhar, a venda continua lancada; so' nao conta no Google.
async function avisarGoogle(idVenda: string) {
  try {
    const resposta = await fetch("https://www.lojamozz.com.br/api/conversao-venda-manual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: idVenda })
    });
    const corpo = await resposta.json().catch(() => ({}));
    console.log(`Google: ${corpo.enviado ? (corpo.comVisitante ? "venda enviada, ligada ao anuncio" : "venda enviada, sem ligar a anuncio") : corpo.ignorado || corpo.erro || resposta.status}`);
  } catch (erro) {
    console.error("Google: nao consegui avisar a venda", erro instanceof Error ? erro.message : erro);
  }
}

main().catch(async (erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
