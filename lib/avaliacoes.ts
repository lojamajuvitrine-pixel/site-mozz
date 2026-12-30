// Avaliacoes de quem comprou (30/12/2026, item 3 do plano "o que amarra o site").
// - A cliente avalia pela pagina /avaliar/<token> (o token e' do pedido, vai no e-mail que sai
//   dois dias depois da entrega confirmada - lib/emailAvaliacao.ts).
// - A NOTA de toda avaliacao entra na media mostrada no site, sem excecao: a media so' e' prova
//   se ninguem escolhe quais notas contam.
// - O COMENTARIO so' aparece depois de aprovado no painel (/admin/avaliacoes) e se a cliente
//   autorizou publicar com primeiro nome e cidade.
// - O bloco so' aparece no site com MINIMO_PARA_MOSTRAR avaliacoes ou mais.
// Tabela "avaliacoes" sem politica de leitura: so' este servidor (chave de servico) mexe nela.
// Modulo de servidor - nao importar em componente de cliente (use lib/avaliacoesTextos.ts).
import { unstable_cache } from "next/cache";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { TOKEN_EXEMPLO } from "@/lib/avaliacoesTextos";

export const MINIMO_PARA_MOSTRAR = 5;
const MAX_COMENTARIO = 600;

export type ComentarioPublico = { nota: number; comentario: string; nome: string; cidade: string; quando: string };
export type ResumoAvaliacoes = { total: number; media: number; comentarios: ComentarioPublico[] };
export type PedidoParaAvaliar = { numero: string; primeiroNome: string; pecas: string[]; jaAvaliou: boolean; exemplo: boolean };
export type AvaliacaoPainel = {
  id: number;
  numero_pedido: string;
  nota: number;
  comentario: string | null;
  nome_publico: string | null;
  cidade: string | null;
  autoriza_publicar: boolean;
  pecas: string[];
  status: "pendente" | "aprovada" | "recusada";
  criado_em: string;
};

function clienteServico(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return null;
  return createClient(url, chave, { auth: { persistSession: false } });
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function mesDe(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  // horario de Brasilia, para a avaliacao do dia 31 a noite nao cair no mes seguinte
  const local = new Date(d.getTime() - 3 * 60 * 60 * 1000);
  return `${MESES[local.getUTCMonth()]} de ${local.getUTCFullYear()}`;
}

export function primeiroNomeDe(nome: string | null | undefined): string {
  const bruto = String(nome ?? "").trim().split(/\s+/)[0] ?? "";
  if (!bruto) return "";
  return bruto.charAt(0).toLocaleUpperCase("pt-BR") + bruto.slice(1).toLocaleLowerCase("pt-BR");
}

function cidadeDe(endereco: unknown): string {
  const cidade = String((endereco as { cidade?: unknown } | null)?.cidade ?? "").trim();
  return cidade
    .toLocaleLowerCase("pt-BR")
    .split(/\s+/)
    .map((p) => (["de", "da", "do", "das", "dos", "e"].includes(p) ? p : p.charAt(0).toLocaleUpperCase("pt-BR") + p.slice(1)))
    .join(" ");
}

function nomesDasPecas(itens: unknown): string[] {
  if (!Array.isArray(itens)) return [];
  return itens.map((i) => String((i as { nome?: unknown })?.nome ?? "").trim()).filter(Boolean);
}

async function lerResumo(): Promise<ResumoAvaliacoes> {
  const vazio: ResumoAvaliacoes = { total: 0, media: 0, comentarios: [] };
  const supabase = clienteServico();
  if (!supabase) return vazio;
  const { data, error } = await supabase
    .from("avaliacoes")
    .select("nota, comentario, nome_publico, cidade, autoriza_publicar, status, criado_em")
    .order("criado_em", { ascending: false })
    .limit(2000);
  if (error || !data || data.length === 0) return vazio;
  const soma = data.reduce((t, l) => t + Number(l.nota), 0);
  const comentarios = data
    .filter((l) => l.status === "aprovada" && l.autoriza_publicar === true && String(l.comentario ?? "").trim())
    .map((l) => ({
      nota: Number(l.nota),
      comentario: String(l.comentario).trim(),
      nome: String(l.nome_publico ?? "").trim() || "Cliente",
      cidade: String(l.cidade ?? "").trim(),
      quando: mesDe(String(l.criado_em))
    }));
  return { total: data.length, media: Math.round((soma / data.length) * 10) / 10, comentarios };
}

// O resumo fica guardado por 5 minutos (a pagina da peca e' montada a cada visita).
export const resumoAvaliacoes = unstable_cache(lerResumo, ["resumo-avaliacoes"], { revalidate: 300, tags: ["avaliacoes"] });

export async function pedidoDoToken(token: string): Promise<PedidoParaAvaliar | null> {
  if (token === TOKEN_EXEMPLO) {
    return { numero: "", primeiroNome: "Marina", pecas: ["Vestido de exemplo"], jaAvaliou: false, exemplo: true };
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) return null;
  const supabase = clienteServico();
  if (!supabase) return null;
  const { data: pedido } = await supabase.from("pedidos").select("numero_pedido, nome, itens").eq("avaliacao_token", token).maybeSingle();
  if (!pedido) return null;
  const { data: feita } = await supabase.from("avaliacoes").select("id").eq("numero_pedido", pedido.numero_pedido).maybeSingle();
  return {
    numero: String(pedido.numero_pedido),
    primeiroNome: primeiroNomeDe(pedido.nome),
    pecas: nomesDasPecas(pedido.itens),
    jaAvaliou: !!feita,
    exemplo: false
  };
}

export async function registrarAvaliacao(entrada: {
  token: string;
  nota: number;
  comentario?: string;
  autoriza?: boolean;
}): Promise<{ ok: boolean; mensagem: string }> {
  const nota = Math.round(Number(entrada.nota));
  if (!(nota >= 1 && nota <= 5)) return { ok: false, mensagem: "Toque nas estrelas para dar sua nota." };
  if (entrada.token === TOKEN_EXEMPLO) return { ok: true, mensagem: "Página de exemplo: nada foi gravado." };
  const supabase = clienteServico();
  if (!supabase) return { ok: false, mensagem: "Não consegui gravar agora. Tente de novo em instantes." };
  if (!/^[0-9a-f-]{36}$/i.test(entrada.token)) return { ok: false, mensagem: "Link de avaliação inválido." };
  const { data: pedido } = await supabase
    .from("pedidos")
    .select("numero_pedido, nome, itens, endereco")
    .eq("avaliacao_token", entrada.token)
    .maybeSingle();
  if (!pedido) return { ok: false, mensagem: "Link de avaliação inválido." };
  const comentario = String(entrada.comentario ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_COMENTARIO);
  const { error } = await supabase.from("avaliacoes").insert({
    numero_pedido: pedido.numero_pedido,
    nota,
    comentario: comentario || null,
    nome_publico: primeiroNomeDe(pedido.nome) || null,
    cidade: cidadeDe(pedido.endereco) || null,
    autoriza_publicar: entrada.autoriza === true,
    pecas: nomesDasPecas(pedido.itens)
  });
  if (error) {
    // 23505 = ja' existe avaliacao desse pedido
    if (error.code === "23505") return { ok: true, mensagem: "Você já tinha avaliado esta compra." };
    console.error("Avaliacao: falha ao gravar:", error.code);
    return { ok: false, mensagem: "Não consegui gravar agora. Tente de novo em instantes." };
  }
  return { ok: true, mensagem: "Avaliação recebida." };
}

export async function avaliacoesDoPainel(): Promise<{ lista: AvaliacaoPainel[]; total: number; media: number }> {
  const supabase = clienteServico();
  if (!supabase) return { lista: [], total: 0, media: 0 };
  const { data } = await supabase
    .from("avaliacoes")
    .select("id, numero_pedido, nota, comentario, nome_publico, cidade, autoriza_publicar, pecas, status, criado_em")
    .order("criado_em", { ascending: false })
    .limit(300);
  const lista = ((data ?? []) as Array<Record<string, unknown>>).map((l) => ({
    id: Number(l.id),
    numero_pedido: String(l.numero_pedido),
    nota: Number(l.nota),
    comentario: l.comentario ? String(l.comentario) : null,
    nome_publico: l.nome_publico ? String(l.nome_publico) : null,
    cidade: l.cidade ? String(l.cidade) : null,
    autoriza_publicar: l.autoriza_publicar === true,
    pecas: Array.isArray(l.pecas) ? (l.pecas as unknown[]).map(String) : [],
    status: (l.status as AvaliacaoPainel["status"]) ?? "pendente",
    criado_em: String(l.criado_em)
  }));
  const soma = lista.reduce((t, l) => t + l.nota, 0);
  return { lista, total: lista.length, media: lista.length ? Math.round((soma / lista.length) * 10) / 10 : 0 };
}

export async function decidirComentario(id: number, publicar: boolean, por: string): Promise<boolean> {
  const supabase = clienteServico();
  if (!supabase || !(id > 0)) return false;
  const { error } = await supabase
    .from("avaliacoes")
    .update({ status: publicar ? "aprovada" : "recusada", decidido_em: new Date().toISOString(), decidido_por: por })
    .eq("id", id);
  return !error;
}

// Pedidos postados ha' mais de DIAS_SEM_CONFIRMACAO dias que o Melhor Envio nao deu como
// entregues (etiqueta feita no aplicativo dos Correios, por exemplo). Aparecem no painel para
// alguem conferir o rastreio e marcar quem recebeu - e' a entrega que libera o pedido de avaliacao.
export const DIAS_SEM_CONFIRMACAO = 10;
export type PedidoSemConfirmacao = { numero: string; nome: string; postadoEm: string; codigo: string | null; link: string | null };

export async function pedidosSemConfirmacao(): Promise<PedidoSemConfirmacao[]> {
  const supabase = clienteServico();
  if (!supabase) return [];
  const corte = new Date(Date.now() - DIAS_SEM_CONFIRMACAO * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabase
    .from("pedidos")
    .select("numero_pedido, nome, postado_em, criado_em, codigo_rastreio, link_rastreio")
    .eq("forma_envio", "correios")
    .eq("status_envio", "postado")
    .is("entregue_em", null)
    .order("criado_em", { ascending: true })
    .limit(200);
  return ((data ?? []) as Array<Record<string, unknown>>)
    .map((l) => ({
      numero: String(l.numero_pedido),
      nome: String(l.nome ?? ""),
      postadoEm: String(l.postado_em ?? l.criado_em ?? ""),
      codigo: l.codigo_rastreio ? String(l.codigo_rastreio) : null,
      link: l.link_rastreio
        ? String(l.link_rastreio)
        : l.codigo_rastreio
          ? `https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(String(l.codigo_rastreio))}`
          : null
    }))
    .filter((p) => p.postadoEm && p.postadoEm < corte);
}

export async function marcarEntregueNoPainel(numero: string): Promise<boolean> {
  const supabase = clienteServico();
  if (!supabase || !numero) return false;
  const agora = new Date().toISOString();
  const { data, error } = await supabase
    .from("pedidos")
    .update({ status_envio: "entregue", entregue_em: agora, atualizado_em: agora })
    .eq("numero_pedido", numero)
    .eq("status_envio", "postado")
    .select("numero_pedido");
  return !error && !!data && data.length > 0;
}
