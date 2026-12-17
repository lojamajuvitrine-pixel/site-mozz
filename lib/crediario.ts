// Painel de Crediario (17/12/2026, pedido do Brunno): acompanhamento da ficha financeira cliente
// por cliente, para ele e as funcionarias (/admin/crediario).
//
// De onde vem cada dado:
// - SALDO oficial: ficha financeira do Bling (relatorio da tela, nao existe na API). Alguem envia
//   o CSV em /admin/crediario/atualizar; cada envio fica guardado (tabelas crediario_fichas e
//   crediario_saldos), entao da' para ver a evolucao do saldo.
// - PAGAMENTOS: caixa do Bling, que entra sozinho todo dia (bling_caixa_lancamentos). Lancamento
//   com "Ref. ao pedido de venda" e' COMPRA PAGA NA HORA e NUNCA conta como pagamento da ficha
//   (regra do Brunno, 17/12/2026); o resto (pix, dinheiro, debito...) e' pagamento do crediario.
// - COMPRAS: pedidos do Bling (bling_pedidos), quando a sincronizacao estiver ligada.
// - ASAAS e JURIDICO: tabela crediario_asaas e o grupo marcado na cliente.
//
// O saldo "de hoje" e' a ultima ficha menos os pagamentos que entraram depois dela (mais as
// compras a prazo novas, quando ha' pedidos sincronizados). As contas pesadas ficam nas funcoes
// crediario_resumo() e crediario_cliente() do banco; aqui ficam as regras de situacao.
import { clienteServico } from "@/lib/operacao";

export type SituacaoCrediario =
  | "sem_pagamento"
  | "pagando"
  | "compra_recente"
  | "asaas"
  | "juridico"
  | "familia"
  | "nao_cobrar"
  | "conferir"
  | "online"
  | "quitada";

export const SITUACOES: Array<{ id: SituacaoCrediario; rotulo: string; explicacao: string }> = [
  { id: "sem_pagamento", rotulo: "Sem pagamento", explicacao: "Não pagou nada da ficha nos últimos 45 dias." },
  { id: "pagando", rotulo: "Pagando", explicacao: "Pagou alguma parcela da ficha nos últimos 45 dias." },
  { id: "compra_recente", rotulo: "Compra recente", explicacao: "Quase todo o saldo é de compra a prazo feita há pouco tempo." },
  { id: "asaas", rotulo: "Asaas", explicacao: "O saldo está nos boletos do Asaas; a cobrança segue por lá." },
  { id: "juridico", rotulo: "Jurídico", explicacao: "Cliente com acordo ou cobrança pela advogada." },
  { id: "familia", rotulo: "Família/equipe", explicacao: "Tratar pessoalmente." },
  { id: "nao_cobrar", rotulo: "Não cobrar", explicacao: "Marcada para ficar fora da cobrança." },
  { id: "conferir", rotulo: "A conferir", explicacao: "Nome novo na ficha, sem nenhum pagamento: confirmar se é cliente da loja ou venda online." },
  { id: "online", rotulo: "Venda online", explicacao: "SomaPlace ou site: aparece na ficha, mas não é crediário." },
  { id: "quitada", rotulo: "Quitadas", explicacao: "Zerou o saldo desde a ficha anterior." }
];

// Situacoes que somam na carteira do crediario da loja.
export const NA_CARTEIRA: SituacaoCrediario[] = ["sem_pagamento", "pagando", "compra_recente", "asaas", "juridico", "familia", "nao_cobrar"];
// Situacoes em que as meninas cobram no dia a dia.
export const EM_COBRANCA: SituacaoCrediario[] = ["sem_pagamento", "pagando"];

export type GrupoCrediario = "loja" | "familia" | "juridico" | "online" | "nao_cobrar";
export const GRUPOS: Array<{ id: GrupoCrediario | ""; rotulo: string }> = [
  { id: "", rotulo: "Automático (o painel decide)" },
  { id: "loja", rotulo: "Cliente da loja" },
  { id: "familia", rotulo: "Família/equipe" },
  { id: "juridico", rotulo: "Jurídico" },
  { id: "nao_cobrar", rotulo: "Não cobrar" },
  { id: "online", rotulo: "Venda online (não é crediário)" }
];

export type SinalVenda = "pode" | "entrada" | "nao";
export const SINAIS: Record<SinalVenda, { rotulo: string; classe: string }> = {
  pode: { rotulo: "Pode vender", classe: "text-green-700" },
  entrada: { rotulo: "Vender só com entrada", classe: "text-amber-700" },
  nao: { rotulo: "Não vender a prazo", classe: "text-red-700" }
};

type LinhaBanco = {
  chave: string;
  nome: string;
  debito: number;
  credito: number;
  debito_ant: number | null;
  credito_ant: number | null;
  ultimo_dia: string | null;
  ultimo_valor: number | null;
  pago_depois: number;
  pago_90d: number;
  pago_45d: number;
  pago_mes: number;
  meses_pagou_6m: number;
  avista_periodo: number;
  avista_depois: number;
  tem_online: boolean;
  tem_loja: boolean;
  pedidos_depois: number;
  ultima_compra: string | null;
  grupo: GrupoCrediario | null;
  parcela_combinada: number | null;
  observacoes: string | null;
  asaas_pendente: number | null;
  asaas_vencido: number | null;
  asaas_recebido: number | null;
  asaas_proximo: string | null;
  asaas_atraso: number | null;
};

type FichaBanco = { id: number; data_ref: string; pagamentos_ate: string; enviado_em: string; enviado_por: string | null; clientes: number | null; saldo_total: number | null };

type ResumoBanco = {
  ficha: FichaBanco | null;
  ficha_anterior: FichaBanco | null;
  hoje: string;
  caixa_de: string | null;
  caixa_ate: string | null;
  pedidos_ate: string | null;
  asaas_de: string | null;
  clientes: LinhaBanco[];
};

export type ClienteCrediario = {
  chave: string;
  slug: string;
  nome: string;
  situacao: SituacaoCrediario;
  saldoFicha: number;
  saldoHoje: number;
  estimado: boolean;
  pagoDepoisDaFicha: number;
  comprasDepoisDaFicha: number;
  comprasPrazoRecentes: number;
  ultimoPagamentoDia: string | null;
  ultimoPagamentoValor: number | null;
  diasSemPagar: number | null;
  mediaMensal: number;
  mesesParaQuitar: number | null;
  previsaoQuitacao: string | null;
  mesesPagou6m: number;
  pagoMes: number;
  sinal: SinalVenda | null;
  sinalMotivo: string;
  grupo: GrupoCrediario | null;
  parcelaCombinada: number | null;
  observacoes: string | null;
  ultimaCompra: string | null;
  debito: number;
  credito: number;
  asaas: { pendente: number; vencido: number; recebido: number; proximo: string | null; atraso: number | null } | null;
};

export type PainelCrediario = {
  hoje: string;
  ficha: { dataRef: string; pagamentosAte: string; enviadoEm: string; enviadoPor: string | null; dias: number } | null;
  fichaAnterior: { dataRef: string } | null;
  fontes: { caixaDe: string | null; caixaAte: string | null; pedidosAte: string | null; asaasDe: string | null };
  clientes: ClienteCrediario[];
  resumo: {
    carteira: number;
    nCarteira: number;
    emCobranca: number;
    nEmCobranca: number;
    semPagar30: number;
    nSemPagar30: number;
    recebidoMes: number;
  };
};

// Nomes que aparecem na ficha financeira mas nao sao cliente (venda de balcao sem nome,
// fornecedor, os donos). Ficam fora do painel.
const NAO_CLIENTES = new Set([
  "CONSUMIDOR FINAL",
  "CIDADE MARAVILHOSA INDUSTRIA E COMERCIO DE ROUPAS SA",
  "BRUNNO RIBAS BORATTO",
  "BRUNNO BORATTO",
  "IZABELLA"
]);

const DIA = 24 * 3600 * 1000;
const n = (v: unknown) => Number(v ?? 0) || 0;

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / DIA);
}

// O nome normalizado (so' letras maiusculas e espacos) vira o endereco da cliente trocando
// espaco por hifen: "THAIS BERGER" -> /admin/crediario/THAIS-BERGER.
export function slugDaChave(chave: string): string {
  return chave.replace(/ /g, "-");
}
export function chaveDoSlug(slug: string): string {
  return decodeURIComponent(slug).replace(/-/g, " ").toUpperCase().trim();
}

export function dataBr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

function mesAno(hoje: string, mesesAFrente: number): string {
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + mesesAFrente);
  return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
}

function montarCliente(l: LinhaBanco, r: ResumoBanco): ClienteCrediario {
  const hoje = r.hoje;
  const saldoFicha = n(l.debito) - n(l.credito);
  const pagoDepois = n(l.pago_depois);
  // Compras a prazo depois da ficha: pedidos da loja menos o que foi pago na hora (caixa).
  const comprasDepois = Math.max(0, n(l.pedidos_depois) - n(l.avista_depois));
  const saldoHoje = Math.max(0, saldoFicha - pagoDepois + comprasDepois);

  // Compras a prazo entre a ficha anterior e a ultima: aumento do debito menos as compras pagas
  // na hora nesse periodo. Sem ficha anterior nao da' para saber.
  let comprasPrazoRecentes = comprasDepois;
  if (r.ficha_anterior) {
    const aumento = l.debito_ant === null ? n(l.debito) : n(l.debito) - n(l.debito_ant);
    comprasPrazoRecentes += Math.max(0, aumento - n(l.avista_periodo));
  }

  const diasSemPagar = l.ultimo_dia ? Math.max(0, diasEntre(l.ultimo_dia, hoje)) : null;

  // Media paga por mes: ultimos 90 dias (ou o que houver de caixa sincronizado, se for menos).
  const diasDeCaixa = r.caixa_de ? diasEntre(r.caixa_de, hoje) : 0;
  const janela = Math.min(90, diasDeCaixa);
  const mediaMensal = janela >= 15 ? n(l.pago_90d) / (janela / 30) : 0;
  const mesesParaQuitar = mediaMensal > 0 && saldoHoje > 1 ? Math.ceil(saldoHoje / mediaMensal) : null;
  const previsaoQuitacao = mesesParaQuitar !== null && mesesParaQuitar <= 240 ? mesAno(hoje, mesesParaQuitar) : null;

  const asaasTotal = n(l.asaas_pendente) + n(l.asaas_vencido);
  const asaas =
    l.asaas_pendente === null && l.asaas_vencido === null && l.asaas_recebido === null
      ? null
      : { pendente: n(l.asaas_pendente), vencido: n(l.asaas_vencido), recebido: n(l.asaas_recebido), proximo: l.asaas_proximo, atraso: l.asaas_atraso };

  let situacao: SituacaoCrediario;
  const novaNaFicha = !!r.ficha_anterior && l.debito_ant === null;
  // Parcelamento ativo no Asaas sem nada vencido. Os recebimentos do Asaas nem sempre sao lancados
  // na ficha do Bling, entao a ficha pode ficar bem maior que a divida real (caso Luana Leniar,
  // 17/12/2026): quem esta' em dia la' e tem ao menos 30% do saldo no Asaas fica em "Asaas", e nao
  // em "Sem pagamento".
  const asaasEmDia = n(l.asaas_pendente) > 0 && n(l.asaas_vencido) === 0;
  if (l.grupo === "familia") situacao = "familia";
  else if (l.grupo === "juridico") situacao = "juridico";
  else if (l.grupo === "nao_cobrar") situacao = "nao_cobrar";
  else if (l.grupo === "online") situacao = "online";
  else if (l.grupo !== "loja" && l.tem_online && !l.tem_loja) situacao = "online";
  else if (saldoHoje <= 1) situacao = "quitada";
  else if (l.grupo !== "loja" && novaNaFicha && n(l.credito) === 0 && !l.ultimo_dia && !l.tem_loja) situacao = "conferir";
  else if (asaasTotal >= 0.8 * saldoHoje || (asaasEmDia && asaasTotal >= 0.3 * saldoHoje)) situacao = "asaas";
  else if (comprasPrazoRecentes >= 0.8 * saldoHoje && n(l.pago_45d) === 0) situacao = "compra_recente";
  else if (n(l.pago_45d) > 0) situacao = "pagando";
  else situacao = "sem_pagamento";

  let sinal: SinalVenda | null = null;
  let sinalMotivo = "";
  if (situacao === "quitada") {
    sinal = "pode";
    sinalMotivo = "Ficha quitada.";
  } else if (situacao === "juridico") {
    sinal = "nao";
    sinalMotivo = "Cliente no jurídico.";
  } else if (NA_CARTEIRA.includes(situacao)) {
    if (asaas && asaas.vencido > 0) {
      sinal = "nao";
      sinalMotivo = "Tem boleto vencido no Asaas.";
    } else if (situacao === "sem_pagamento" && (diasSemPagar === null || diasSemPagar >= 60)) {
      sinal = "nao";
      sinalMotivo = diasSemPagar === null ? "Sem nenhum pagamento registrado." : `Está há ${diasSemPagar} dias sem pagar.`;
    } else if (situacao === "sem_pagamento") {
      sinal = "entrada";
      sinalMotivo = `Está há ${diasSemPagar} dias sem pagar.`;
    } else if (mesesParaQuitar !== null && mesesParaQuitar > 12) {
      sinal = "entrada";
      sinalMotivo = "No ritmo atual leva mais de um ano para quitar.";
    } else {
      sinal = "pode";
      sinalMotivo =
        situacao === "compra_recente"
          ? "Compra recente, ainda dentro do prazo."
          : situacao === "asaas"
            ? "Parcelas do Asaas em dia."
            : "Pagamentos em dia nos últimos 45 dias.";
    }
  }

  return {
    chave: l.chave,
    slug: slugDaChave(l.chave),
    nome: l.nome,
    situacao,
    saldoFicha,
    saldoHoje,
    estimado: pagoDepois > 0 || comprasDepois > 0,
    pagoDepoisDaFicha: pagoDepois,
    comprasDepoisDaFicha: comprasDepois,
    comprasPrazoRecentes,
    ultimoPagamentoDia: l.ultimo_dia,
    ultimoPagamentoValor: l.ultimo_valor === null ? null : n(l.ultimo_valor),
    diasSemPagar,
    mediaMensal,
    mesesParaQuitar,
    previsaoQuitacao,
    mesesPagou6m: n(l.meses_pagou_6m),
    pagoMes: n(l.pago_mes),
    sinal,
    sinalMotivo,
    grupo: l.grupo,
    parcelaCombinada: l.parcela_combinada === null ? null : n(l.parcela_combinada),
    observacoes: l.observacoes,
    ultimaCompra: l.ultima_compra,
    debito: n(l.debito),
    credito: n(l.credito),
    asaas
  };
}

export async function carregarCrediario(): Promise<PainelCrediario | { erro: string }> {
  const supabase = clienteServico();
  if (!supabase) return { erro: "Banco de dados não configurado." };
  const { data, error } = await supabase.rpc("crediario_resumo");
  if (error) return { erro: error.message };
  const r = data as ResumoBanco;
  const clientes = (r.clientes ?? []).filter((l) => !NAO_CLIENTES.has(l.chave)).map((l) => montarCliente(l, r));

  const naCarteira = clientes.filter((c) => NA_CARTEIRA.includes(c.situacao));
  const emCobranca = clientes.filter((c) => EM_COBRANCA.includes(c.situacao));
  const semPagar30 = emCobranca.filter((c) => c.diasSemPagar === null || c.diasSemPagar >= 30);
  const soma = (lista: ClienteCrediario[]) => lista.reduce((t, c) => t + c.saldoHoje, 0);

  return {
    hoje: r.hoje,
    ficha: r.ficha
      ? {
          dataRef: r.ficha.data_ref,
          pagamentosAte: r.ficha.pagamentos_ate,
          enviadoEm: r.ficha.enviado_em,
          enviadoPor: r.ficha.enviado_por,
          dias: diasEntre(r.ficha.data_ref, r.hoje)
        }
      : null,
    fichaAnterior: r.ficha_anterior ? { dataRef: r.ficha_anterior.data_ref } : null,
    fontes: { caixaDe: r.caixa_de, caixaAte: r.caixa_ate, pedidosAte: r.pedidos_ate, asaasDe: r.asaas_de },
    clientes,
    resumo: {
      carteira: soma(naCarteira),
      nCarteira: naCarteira.length,
      emCobranca: soma(emCobranca),
      nEmCobranca: emCobranca.length,
      semPagar30: soma(semPagar30),
      nSemPagar30: semPagar30.length,
      recebidoMes: naCarteira.reduce((t, c) => t + c.pagoMes, 0)
    }
  };
}

export type DetalheCrediario = {
  saldos: Array<{ data: string; nome: string; debito: number; credito: number }>;
  pagamentos: Array<{ data: string; valor: number; forma: string | null; conta: string | null }>;
  avista: Array<{ data: string; valor: number; texto: string | null; conta: string | null }>;
  pedidos: Array<{ numero: number | null; data: string; total: number; loja: number | null; situacao: number | null }>;
};

export async function carregarDetalheCrediario(chave: string): Promise<DetalheCrediario | null> {
  const supabase = clienteServico();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("crediario_cliente", { p_chave: chave });
  if (error || !data) return null;
  return data as DetalheCrediario;
}

// Lojas do Bling que aparecem nos pedidos (para mostrar de onde veio a compra).
export function nomeDaLoja(id: number | null): string {
  if (!id || id === 205273985) return "Loja";
  if (id === 206369243) return "Site";
  if (id === 205496467) return "SomaPlace";
  return "Online";
}

// Situacao do pedido no Bling: so' Atendido (9) e Em andamento (15) contam como venda.
export function situacaoDoPedido(id: number | null): string {
  if (id === 9) return "Atendido";
  if (id === 15) return "Em andamento";
  if (id === 6) return "Em aberto";
  if (id === 12) return "Cancelado";
  return "—";
}
