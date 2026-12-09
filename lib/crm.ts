// CRM das clientes (09/12/2026, pedido do Brunno). Base montada todo dia por
// scripts/crm-sincronizar.ts a partir dos pedidos da loja fisica e do site no Bling.
// Quem e' "dono" ve todas as clientes; quem e' "equipe" ve so' as da vendedora ligada ao acesso
// dela (admin_acessos.vendedora_bling). Tabelas crm_* so' respondem com a service role.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AcessoAdmin } from "@/lib/admin";
import { listarProdutos } from "@/lib/produtos";

// Link de avaliacao do Google da Mozz. Vazio = a mensagem de pos-venda sai sem o pedido de
// avaliacao (o Brunno manda o link e ele entra aqui).
export const LINK_AVALIACAO_GOOGLE = "";

export const DIAS_SUMIDA = 90;
export const QTD_VIP = 30;

export type AceitaNovidades = "sim" | "nao" | "nao_perguntado";
export type Canal = "loja" | "site" | "ambos";
export type ClienteCrm = {
  contato_id: number;
  nome: string;
  telefone: string | null;
  celular: string | null;
  email: string | null;
  cidade: string | null;
  canal: Canal;
  pedidos: number;
  total: number;
  primeira_compra: string | null;
  ultima_compra: string | null;
  vendedora: string | null;
  tamanhos: string[];
  marcas: string[];
  aceita_novidades: AceitaNovidades;
  anotacoes: string;
};
export type ItemCompra = { descricao: string; quantidade: number; valor: number; tamanho: string | null; marca: string | null };
export type CompraCrm = { pedido_id: number; numero: string | null; data: string | null; loja: string; total: number; vendedora: string | null; itens: ItemCompra[] };
export type Etapa = "nova" | "recorrente" | "sumida";

export const COLUNAS_CLIENTE =
  "contato_id, nome, telefone, celular, email, cidade, canal, pedidos, total, primeira_compra, ultima_compra, vendedora, tamanhos, marcas, aceita_novidades, anotacoes";

export const ROTULO_CANAL: Record<Canal, string> = { loja: "Loja", site: "Site", ambos: "Loja e site" };
export const ROTULO_ETAPA: Record<Etapa, string> = { nova: "Nova", recorrente: "Recorrente", sumida: "Sumida" };
export const ROTULO_ACEITA: Record<AceitaNovidades, string> = { sim: "Sim", nao: "Não", nao_perguntado: "Não perguntado" };

export type Escopo = { todas: boolean; vendedora: string | null };

export function escopoDe(acesso: AcessoAdmin): Escopo {
  return acesso.nivel === "dono" ? { todas: true, vendedora: null } : { todas: false, vendedora: acesso.vendedora };
}

// Filtra a consulta pelas clientes da vendedora (o dono ve todas).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function noEscopo(consulta: any, escopo: Escopo): any {
  if (escopo.todas) return consulta;
  return consulta.eq("vendedora", escopo.vendedora ?? "__sem_vendedora__");
}

export function podeVerCliente(escopo: Escopo, cliente: { vendedora: string | null }): boolean {
  return escopo.todas || (!!escopo.vendedora && cliente.vendedora === escopo.vendedora);
}

export function hojeBrasilia(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function diasAtras(dias: number): string {
  const d = new Date(`${hojeBrasilia()}T12:00:00-03:00`);
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

export function etapaDe(c: Pick<ClienteCrm, "pedidos" | "ultima_compra">): Etapa {
  if (c.ultima_compra && c.ultima_compra < diasAtras(DIAS_SUMIDA)) return "sumida";
  return c.pedidos >= 2 ? "recorrente" : "nova";
}

// As QTD_VIP clientes que mais gastaram (contando a loja toda, nao so' a vendedora).
export async function idsVip(supabase: SupabaseClient): Promise<Set<number>> {
  const { data } = await supabase.from("crm_clientes").select("contato_id").order("total", { ascending: false }).limit(QTD_VIP);
  return new Set((data ?? []).map((l) => Number(l.contato_id)));
}

export function primeiroNome(nome: string | null | undefined): string {
  const n = (nome ?? "").trim().split(/\s+/)[0] ?? "";
  return n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : "";
}

export function telefoneDe(c: Pick<ClienteCrm, "celular" | "telefone">): string | null {
  for (const bruto of [c.celular, c.telefone]) {
    let d = (bruto ?? "").replace(/\D/g, "");
    if (d.length === 10 || d.length === 11) d = `55${d}`;
    if (d.length >= 12) return d;
  }
  return null;
}

export function linkWhatsApp(telefone: string | null, mensagem: string): string | null {
  return telefone ? `https://wa.me/${telefone}?text=${encodeURIComponent(mensagem)}` : null;
}

function quem(vendedora: string | null): string {
  const n = primeiroNome(vendedora);
  return n ? `Aqui é a ${n}, da Mozz.` : "Aqui é da Mozz.";
}

export function mensagemPosVenda(cliente: string, vendedora: string | null): string {
  const avaliacao = LINK_AVALIACAO_GOOGLE
    ? ` Se puder, deixa sua avaliação no Google, ajuda muito a gente: ${LINK_AVALIACAO_GOOGLE}`
    : "";
  return (
    `Oi, ${primeiroNome(cliente) || "tudo bem"}! ${quem(vendedora)} Passando para saber se deu tudo certo com a sua compra e se você gostou das peças.` +
    `${avaliacao} E posso te avisar quando chegar novidade no seu tamanho?`
  );
}

export function mensagemChegouPeca(cliente: string, vendedora: string | null, peca: { nome: string; marca: string; tamanho: string; id: string }): string {
  return (
    `Oi, ${primeiroNome(cliente) || "tudo bem"}! ${quem(vendedora)} Chegou ${peca.nome} da ${peca.marca} e tem no seu tamanho (${peca.tamanho}). ` +
    `Quer que eu separe para você? https://lojamozz.com.br/produto/${peca.id}`
  );
}

export function mensagemSumida(cliente: string, vendedora: string | null, marca: string | null): string {
  return (
    `Oi, ${primeiroNome(cliente) || "tudo bem"}! ${quem(vendedora)} Faz um tempinho que você não passa por aqui e chegaram muitas novidades${marca ? ` da ${marca}` : ""}. ` +
    `Quer que eu te mande algumas fotos no seu tamanho?`
  );
}

export type Motivo = "pos_venda" | "chegou_peca" | "sumida";
export const ROTULO_MOTIVO: Record<Motivo, string> = { pos_venda: "Pós-venda", chegou_peca: "Chegou peça", sumida: "Sumida" };

export type TarefaHoje = {
  motivo: Motivo;
  referencia: string;
  contatoId: number;
  nome: string;
  vendedora: string | null;
  detalhe: string;
  whatsapp: string | null;
  aceita: AceitaNovidades;
};

// Lista do dia: pos-venda (compras de 7 a 14 dias atras), peca nova da marca e tamanho dela
// (so' quem aceita novidades) e sumidas ha 90 dias ou mais (so' quem aceita novidades). Quem ja'
// foi contatada pelo mesmo motivo/referencia nao aparece de novo.
export async function tarefasDeHoje(supabase: SupabaseClient, escopo: Escopo): Promise<TarefaHoje[]> {
  if (!escopo.todas && !escopo.vendedora) return [];
  const tarefas: TarefaHoje[] = [];

  // 1) Pos-venda
  const { data: compras } = await supabase
    .from("crm_compras")
    .select("pedido_id, contato_id, data, itens")
    .gte("data", diasAtras(14))
    .lte("data", diasAtras(7))
    .order("data", { ascending: false });
  const ultimaCompraPorCliente = new Map<number, { pedido_id: number; data: string | null; itens: ItemCompra[] }>();
  for (const c of compras ?? []) {
    const id = Number(c.contato_id);
    if (!ultimaCompraPorCliente.has(id)) ultimaCompraPorCliente.set(id, { pedido_id: Number(c.pedido_id), data: c.data, itens: (c.itens ?? []) as ItemCompra[] });
  }

  // 2 e 3) Clientes que aceitam novidades
  const { data: clientesPosVenda } = ultimaCompraPorCliente.size
    ? await noEscopo(supabase.from("crm_clientes").select(COLUNAS_CLIENTE).in("contato_id", [...ultimaCompraPorCliente.keys()]), escopo)
    : { data: [] };
  const { data: aceitam } = await noEscopo(supabase.from("crm_clientes").select(COLUNAS_CLIENTE).eq("aceita_novidades", "sim"), escopo);

  const { data: feitos } = await supabase.from("crm_contatos_feitos").select("contato_id, motivo, referencia").gte("feito_em", `${diasAtras(400)}T00:00:00Z`);
  const jaFeito = new Set((feitos ?? []).map((f) => `${f.contato_id}|${f.motivo}|${f.referencia}`));

  for (const c of (clientesPosVenda ?? []) as ClienteCrm[]) {
    const compra = ultimaCompraPorCliente.get(Number(c.contato_id));
    if (!compra) continue;
    const referencia = String(compra.pedido_id);
    if (jaFeito.has(`${c.contato_id}|pos_venda|${referencia}`)) continue;
    const pecas = compra.itens.map((i) => i.descricao.split(/\s(Tamanho|Cor):/i)[0]).slice(0, 2).join(", ");
    tarefas.push({
      motivo: "pos_venda",
      referencia,
      contatoId: Number(c.contato_id),
      nome: c.nome,
      vendedora: c.vendedora,
      detalhe: `Comprou em ${formatarData(compra.data)}${pecas ? `: ${pecas}` : ""}`,
      whatsapp: linkWhatsApp(telefoneDe(c), mensagemPosVenda(c.nome, c.vendedora)),
      aceita: c.aceita_novidades
    });
  }

  const listaAceitam = (aceitam ?? []) as ClienteCrm[];
  if (listaAceitam.length) {
    const { data: vistos } = await supabase.from("crm_produtos_vistos").select("produto_id").gte("primeira_vez", diasAtras(7));
    const idsNovos = new Set((vistos ?? []).map((v) => String(v.produto_id)));
    const novos = idsNovos.size
      ? (await listarProdutos()).filter((p) => idsNovos.has(p.id) && p.temEstoque !== false).sort((a, b) => Number(b.id) - Number(a.id))
      : [];

    for (const c of listaAceitam) {
      for (const p of novos) {
        if (!c.marcas.includes(p.marca)) continue;
        const tamanho = (p.cores ?? []).flatMap((cor) => cor.tamanhosDisponiveis ?? []).find((t) => c.tamanhos.includes(t.toUpperCase()));
        if (!tamanho) continue;
        if (jaFeito.has(`${c.contato_id}|chegou_peca|${p.id}`)) break;
        tarefas.push({
          motivo: "chegou_peca",
          referencia: p.id,
          contatoId: Number(c.contato_id),
          nome: c.nome,
          vendedora: c.vendedora,
          detalhe: `${p.nome} (${p.marca}, ${tamanho})`,
          whatsapp: linkWhatsApp(telefoneDe(c), mensagemChegouPeca(c.nome, c.vendedora, { nome: p.nome, marca: p.marca, tamanho, id: p.id })),
          aceita: c.aceita_novidades
        });
        break;
      }
    }

    for (const c of listaAceitam) {
      if (etapaDe(c) !== "sumida") continue;
      const referencia = c.ultima_compra ?? "";
      if (jaFeito.has(`${c.contato_id}|sumida|${referencia}`)) continue;
      tarefas.push({
        motivo: "sumida",
        referencia,
        contatoId: Number(c.contato_id),
        nome: c.nome,
        vendedora: c.vendedora,
        detalhe: `Última compra em ${formatarData(c.ultima_compra)}`,
        whatsapp: linkWhatsApp(telefoneDe(c), mensagemSumida(c.nome, c.vendedora, c.marcas[0] ?? null)),
        aceita: c.aceita_novidades
      });
    }
  }
  return tarefas;
}

export function formatarData(data: string | null | undefined): string {
  if (!data) return "—";
  const [a, m, d] = data.slice(0, 10).split("-");
  return `${d}/${m}/${a.slice(2)}`;
}

export function formatarReais(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}
