// Trocas e devolucoes (18/12/2026, pedido do Brunno). O caso nasce pela vendedora no painel
// (/admin/trocas); a peca que chega e' conferida e, estando boa, volta ao estoque do Bling.
// Textos e listas ficam aqui para a tela e a API usarem os mesmos.

export const TIPOS_TROCA = [
  { valor: "troca_tamanho", rotulo: "Troca de tamanho" },
  { valor: "troca_peca", rotulo: "Troca por outra peça" },
  { valor: "devolucao_reembolso", rotulo: "Devolução com reembolso" },
  { valor: "devolucao_credito", rotulo: "Devolução com crédito na loja" }
] as const;
export type TipoTroca = (typeof TIPOS_TROCA)[number]["valor"];

export const MOTIVOS_TROCA = ["Não serviu", "Defeito", "Não gostou", "Peça errada", "Outro"] as const;
export const ATENDENTES_TROCA = ["Brunno", "Eloísa", "Fernanda", "Izabella"] as const;
export const FORMAS_DE_VOLTA = ["Correios (código de postagem)", "Cliente traz na loja"] as const;

export type EtapaTroca = "solicitada" | "codigo_enviado" | "recebida" | "concluida" | "cancelada";
export const ETAPAS_TROCA: Array<{ etapa: EtapaTroca; rotulo: string }> = [
  { etapa: "solicitada", rotulo: "Solicitada" },
  { etapa: "codigo_enviado", rotulo: "Código enviado" },
  { etapa: "recebida", rotulo: "Peça recebida e conferida" },
  { etapa: "concluida", rotulo: "Concluída" }
];

export const PRAZO_TROCA_DIAS = 30;

export type ItemTroca = { id: number | string | null; nome: string; qtd: number; valor: number | null };

export type Troca = {
  id: string;
  criado_em: string;
  atualizado_em: string;
  numero_pedido: string;
  cliente_nome: string | null;
  cliente_telefone: string | null;
  cliente_email: string | null;
  pedido_em: string | null;
  tipo: TipoTroca;
  motivo: string;
  atendente: string | null;
  itens: ItemTroca[];
  peca_nova: string | null;
  peca_nova_id: number | null;
  peca_reservada_em: string | null;
  pedido_troca: string | null;
  cliente_postou_em: string | null;
  observacoes: string | null;
  etapa: EtapaTroca;
  como_volta: string | null;
  codigo_postagem: string | null;
  codigo_enviado_em: string | null;
  recebida_em: string | null;
  recebida_por: string | null;
  peca_em_condicao: boolean | null;
  conferencia_obs: string | null;
  estoque_devolvido_em: string | null;
  resolucao: string | null;
  valor_devolvido: number | null;
  concluida_em: string | null;
  concluida_por: string | null;
  cancelada_em: string | null;
  cancelada_motivo: string | null;
};

export type PedidoParaTroca = {
  numero: string;
  nome: string;
  criadoEm: string;
  total: number;
  itens: ItemTroca[];
  trocaAberta: boolean;
};

// Peca que pode ir no lugar (tamanhos do mesmo modelo, ou outra peca achada pelo nome).
export type OpcaoPeca = { id: number; nome: string; saldo: number };

export function ehTroca(tipo: TipoTroca): boolean {
  return tipo === "troca_tamanho" || tipo === "troca_peca";
}
