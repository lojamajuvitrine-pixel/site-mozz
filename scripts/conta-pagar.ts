// Lanca no Bling as contas a pagar (guias da contabilidade, folha etc.) - pedido do Brunno em
// 11/12/2026. O assistente le a guia no e-mail, grava na tabela contas_pagar do Supabase e
// dispara o workflow venda-manual.yml (modo conta-pagar-conferir ou conta-pagar-lancar) so' com
// o id da linha. O log publico mostra so' o status; o detalhe volta pra propria linha.
//
// Uso: tsx scripts/conta-pagar.ts <id> <conferir|lancar>
//   conferir: acha fornecedor e categoria no Bling e monta o lancamento, sem criar nada.
//             Grava na linha a lista de categorias de despesa e um exemplo de conta ja' lancada.
//   lancar:   cria a conta a pagar no Bling (so' uma vez por linha - nunca duplica)
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { createClient } from "@supabase/supabase-js";
import {
  buscarContatosBling,
  criarContaPagarBling,
  exemploContaPagarBling,
  listarCategoriasFinanceirasBling,
  listarContasFinanceirasBling,
  listarFormasPagamentoBling,
} from "../lib/bling";

type Linha = {
  id: string;
  tipo: string;
  descricao: string;
  fornecedor: string;
  categoria: string | null;
  valor: number | string;
  vencimento: string;
  competencia: string | null;
  numero_documento: string | null;
  codigo_pagamento: string | null;
  forma_pagamento: string | null; // padrao "Sicredi Maju"
  status: string;
  bling_id: string | null;
};

const pausa = () => new Promise((r) => setTimeout(r, 500)); // Bling: no maximo 3 requisicoes/s

function semAcento(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

// igual exato (sem acento/maiuscula) ou, se so' um contem o nome procurado, esse
function acharPorNome<T>(lista: T[], nomeDe: (x: T) => string, procurado: string | null): T | null {
  if (!procurado) return null;
  const alvo = semAcento(procurado);
  const exato = lista.find((x) => semAcento(nomeDe(x)) === alvo);
  if (exato) return exato;
  const parecidos = lista.filter((x) => semAcento(nomeDe(x)).includes(alvo));
  return parecidos.length === 1 ? parecidos[0] : null;
}

async function main() {
  const [id, modo] = process.argv.slice(2);
  if (!id || (modo !== "conferir" && modo !== "lancar")) {
    throw new Error("Uso: tsx scripts/conta-pagar.ts <id> <conferir|lancar>");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Supabase nao configurado");
  const supabase = createClient(url, chave);

  const salvar = (campos: Record<string, unknown>) =>
    supabase.from("contas_pagar").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", id);

  const { data, error } = await supabase.from("contas_pagar").select("*").eq("id", id).single();
  if (error || !data) throw new Error("Conta a pagar nao encontrada");
  const conta = data as Linha;

  if (conta.status === "lancado" || conta.bling_id) {
    console.log(`Conta ${id} ja foi lancada no Bling (${conta.bling_id}) - nada a fazer.`);
    return;
  }

  // fornecedor e categoria pelo NOME, sem id fixo no codigo
  const candidatosFornecedor = await buscarContatosBling(conta.fornecedor);
  const fornecedor = acharPorNome(candidatosFornecedor, (c) => c.nome, conta.fornecedor);

  await pausa();
  const categorias = await listarCategoriasFinanceirasBling();
  const categoria = acharPorNome(categorias, (c) => c.descricao, conta.categoria);

  // forma de pagamento (11/12/2026: Brunno quer sempre "Sicredi Maju"). Procura primeiro nas
  // formas de pagamento; se nao achar, nas contas financeiras (portador) do Bling.
  await pausa();
  const formas = await listarFormasPagamentoBling();
  const forma = acharPorNome(formas, (f) => f.descricao, conta.forma_pagamento);
  let contasFinanceiras: Array<{ id: number; descricao: string }> = [];
  let portador: { id: number; descricao: string } | null = null;
  if (conta.forma_pagamento && !forma) {
    await pausa();
    try {
      contasFinanceiras = await listarContasFinanceirasBling();
      portador = acharPorNome(contasFinanceiras, (c) => c.descricao, conta.forma_pagamento);
    } catch {
      contasFinanceiras = [];
    }
  }

  const pendencias: string[] = [];
  if (!fornecedor) pendencias.push(`fornecedor "${conta.fornecedor}" nao encontrado no Bling`);
  if (!conta.categoria) pendencias.push("categoria nao definida na linha");
  else if (!categoria) pendencias.push(`categoria "${conta.categoria}" nao encontrada no Bling`);
  if (conta.forma_pagamento && !forma && !portador)
    pendencias.push(`forma de pagamento "${conta.forma_pagamento}" nao encontrada no Bling`);

  const historico = [conta.descricao, conta.codigo_pagamento ? `Pagamento: ${conta.codigo_pagamento}` : null]
    .filter(Boolean)
    .join(" | ");

  const corpo: Record<string, unknown> = {
    vencimento: conta.vencimento,
    valor: Number(conta.valor),
    contato: fornecedor ? { id: fornecedor.id } : null,
    categoria: categoria ? { id: categoria.id } : null,
    formaPagamento: forma ? { id: forma.id } : undefined,
    portador: portador ? { id: portador.id } : undefined,
    dataEmissao: new Date().toISOString().slice(0, 10),
    competencia: conta.competencia ?? conta.vencimento,
    numeroDocumento: conta.numero_documento ?? undefined,
    historico: historico.slice(0, 1000),
    ocorrencia: { tipo: 1 }, // unica (nao recorrente)
  };

  const resumo = {
    modo,
    fornecedorEncontrado: fornecedor ? { id: fornecedor.id, nome: fornecedor.nome } : null,
    fornecedoresParecidos: fornecedor ? undefined : candidatosFornecedor.slice(0, 15).map((c) => c.nome),
    categoriaEncontrada: categoria ? { id: categoria.id, descricao: categoria.descricao } : null,
    formaPagamentoEncontrada: forma ? { id: forma.id, descricao: forma.descricao } : null,
    portadorEncontrado: portador,
    pendencias,
    corpo,
  };

  if (modo === "conferir") {
    let exemplo: unknown = null;
    await new Promise((r) => setTimeout(r, 1200)); // Bling: no maximo 3 requisicoes por segundo
    try {
      exemplo = await exemploContaPagarBling();
    } catch (erro) {
      exemplo = { erro: erro instanceof Error ? erro.message.slice(0, 500) : String(erro) };
    }
    await salvar({
      status: pendencias.length ? "pendente" : "conferido",
      resultado: {
        ...resumo,
        categoriasDoBling: categorias.map((c) => ({ id: c.id, descricao: c.descricao, tipo: c.tipo })),
        formasPagamentoDoBling: formas.map((f) => f.descricao),
        contasFinanceirasDoBling: contasFinanceiras.map((c) => c.descricao),
        exemploContaJaLancada: exemplo,
      },
    });
    console.log(pendencias.length ? `Conferido com ${pendencias.length} pendencia(s) - ver linha no Supabase` : "Conferido: pronto para lancar");
    return;
  }

  // lancar
  if (pendencias.length) {
    await salvar({ status: "pendente", resultado: resumo });
    throw new Error(`Nao lancado: ${pendencias.length} pendencia(s) - ver linha no Supabase`);
  }

  let resposta: { data?: { id?: number } };
  try {
    resposta = await criarContaPagarBling(corpo);
  } catch (erro) {
    await salvar({ status: "erro", resultado: { ...resumo, erro: erro instanceof Error ? erro.message : String(erro) } });
    throw new Error("Bling recusou a conta a pagar - detalhe gravado na linha do Supabase");
  }

  const blingId = resposta?.data?.id ? String(resposta.data.id) : null;
  await salvar({ status: "lancado", bling_id: blingId, resultado: resumo });
  console.log(`Lancado no Bling: conta a pagar ${blingId}`);
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
