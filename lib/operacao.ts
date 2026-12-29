// Painel de separacao, embalagem e postagem (/admin/operacao) - pedido do Brunno em 06/12/2026.
// Conferencia por codigo de barras: a etiqueta Mozz das pecas traz o "codigo" da variacao no
// Bling (ex: Bermuda Casual Linho Plus 44 Azul Marinho = 1231273). O codigo de cada item do
// pedido vem do Bling e fica guardado em codigos_bling (so' service role).
//
// Etapas: separar (ler cada peca) -> embalar (ler o QR da etiqueta interna + cada peca de novo)
// -> postar (ler a etiqueta dos Correios, que tem que ser deste pedido). Retirada na loja termina
// em "entregue na loja" no lugar de postar.
import { LIMITE_VALOR_MINI_ENVIOS, NOME_SERVICO } from "@/lib/frete";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import produtosData from "@/data/produtos.json";
import { buscarProdutoDetalheBling } from "@/lib/bling";
import { extrairCor, extrairTamanho, extrairCorTamanhoDoNomeProduto, nomeCorPorCodigo, limparNomeBase } from "@/lib/blingParse";

export const INICIO_OPERACAO = "2026-12-01T00:00:00-03:00";

type ProdutoCatalogo = {
  id: string | number;
  nome: string;
  marca: string;
  imagem?: string;
  cores?: Array<{ cor: string; imagens?: string[] }>;
  gruposBlingPorCorTamanho?: Record<string, Record<string, Array<string | number>>>;
  gruposBlingPorTamanho?: Record<string, Array<string | number>>;
};

export { MOTIVOS_PROBLEMA } from "@/lib/motivosProblema";

export type Etapa = "separar" | "embalar" | "postar" | "entregar" | "concluido";

export type ItemOperacao = {
  indice: number;
  produtoId: string;
  nome: string;
  marca: string | null;
  cor: string | null;
  tamanho: string | null;
  quantidade: number;
  codigo: string | null;
  imagem: string | null;
  separadas: number;
  embaladas: number;
};

export type Conferencia = {
  separar?: Record<string, number>;
  embalar?: Record<string, number>;
  qr?: boolean;
};

export type PedidoOperacao = {
  numero: string;
  nome: string;
  cidade: string | null;
  uf: string | null;
  formaEnvio: string;
  servico: string | null;
  statusEnvio: string | null;
  problema: string | null;
  codigoRastreio: string | null;
  melhorEnvioId: string | null;
  criadoEm: string;
  separadoEm: string | null;
  separadoPor: string | null;
  embaladoEm: string | null;
  embaladoPor: string | null;
  postadoEm: string | null;
  etapa: Etapa;
  qrLido: boolean;
  itens: ItemOperacao[];
  // Pedido de troca (18/12/2026): numero do pedido original e se ainda espera a cliente postar a
  // peca que volta - enquanto espera, pode separar e embalar, mas a etiqueta dos Correios nao sai.
  trocaDe: string | null;
  aguardaClientePostar: boolean;
  // 29/12/2026: pedido de uma peca, sem SEDEX e sem etiqueta - quem separa escolhe PAC ou Mini Envios.
  escolheEnvio: boolean;
  acimaDoLimiteMini: boolean;
};

export type LinhaPedido = Record<string, unknown> & {
  numero_pedido: string;
  itens: unknown;
  conferencia: Conferencia | null;
};

export const COLUNAS_PEDIDO =
  "numero_pedido, nome, endereco, itens, forma_envio, servico, envio_servico_id, status_envio, problema, codigo_rastreio, link_rastreio, melhor_envio_id, criado_em, separado_em, separado_por, embalado_em, embalado_por, postado_em, conferencia, email_rastreio_enviado_em, troca_de, aguarda_cliente_postar";

export function clienteServico(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return null;
  return createClient(url, chave, { auth: { persistSession: false } });
}

// Mapa id do Bling -> peca do site (com cor e tamanho quando o produto foi "fundido" no sync).
let mapaCatalogo: Map<string, { produto: ProdutoCatalogo; cor?: string; tamanho?: string }> | null = null;
function catalogo() {
  if (mapaCatalogo) return mapaCatalogo;
  mapaCatalogo = new Map();
  for (const produto of produtosData as unknown as ProdutoCatalogo[]) {
    mapaCatalogo.set(String(produto.id), { produto });
    for (const [cor, tamanhos] of Object.entries(produto.gruposBlingPorCorTamanho ?? {})) {
      for (const [tamanho, ids] of Object.entries(tamanhos)) {
        for (const id of ids) mapaCatalogo.set(String(id), { produto, cor, tamanho });
      }
    }
    for (const [tamanho, ids] of Object.entries(produto.gruposBlingPorTamanho ?? {})) {
      for (const id of ids) if (!mapaCatalogo.has(String(id))) mapaCatalogo.set(String(id), { produto, tamanho });
    }
  }
  return mapaCatalogo;
}

export function etapaDoPedido(linha: Record<string, unknown>): Etapa {
  if (linha.postado_em) return "concluido";
  const retirada = String(linha.forma_envio ?? "") !== "correios";
  if (linha.embalado_em) return retirada ? "entregar" : "postar";
  if (linha.separado_em) return "embalar";
  return "separar";
}

type ItemBruto = { id?: number | string; qtd?: number; nome?: string };

function itensBrutos(linha: LinhaPedido): ItemBruto[] {
  return Array.isArray(linha.itens) ? (linha.itens as ItemBruto[]) : [];
}

// Codigo (SKU) e nome do Bling de cada id, com cache em codigos_bling.
async function codigosDoBling(supabase: SupabaseClient, ids: string[], buscarFaltantes: boolean) {
  const resultado = new Map<string, { codigo: string | null; nome: string | null }>();
  if (ids.length === 0) return resultado;
  const { data } = await supabase.from("codigos_bling").select("produto_id, codigo, nome").in("produto_id", ids);
  for (const linha of data ?? []) {
    resultado.set(String(linha.produto_id), { codigo: linha.codigo ? String(linha.codigo) : null, nome: linha.nome ? String(linha.nome) : null });
  }
  if (!buscarFaltantes) return resultado;
  for (const id of ids) {
    if (resultado.has(id) || !/^\d+$/.test(id)) continue;
    try {
      const resposta = (await buscarProdutoDetalheBling(Number(id))) as { data?: { codigo?: string; nome?: string } };
      const codigo = resposta.data?.codigo?.trim() || null;
      const nome = resposta.data?.nome?.trim() || null;
      resultado.set(id, { codigo, nome });
      await supabase.from("codigos_bling").upsert({ produto_id: id, codigo, nome, atualizado_em: new Date().toISOString() });
    } catch (erro) {
      console.error("[operacao] nao consegui ler o produto no Bling", id, erro instanceof Error ? erro.message : erro);
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  return resultado;
}

async function paisDoEstoque(supabase: SupabaseClient, ids: string[]) {
  const pais = new Map<string, string>();
  if (ids.length === 0) return pais;
  const { data } = await supabase.from("estoque_bling").select("id, id_pai").in("id", ids.map(Number));
  for (const linha of data ?? []) if (linha.id_pai) pais.set(String(linha.id), String(linha.id_pai));
  return pais;
}

function descreverItem(item: ItemBruto, nomeBling: string | null, pai: string | undefined) {
  const id = String(item.id ?? "");
  const doCatalogo = catalogo().get(id) ?? (pai ? catalogo().get(pai) : undefined);
  const produto = doCatalogo?.produto;
  const marca = produto?.marca ?? null;
  let cor = doCatalogo?.cor ?? null;
  let tamanho = doCatalogo?.tamanho ?? null;
  if (nomeBling) {
    cor = cor ?? extrairCor(nomeBling);
    tamanho = tamanho ?? extrairTamanho(nomeBling);
    const porNome = extrairCorTamanhoDoNomeProduto(nomeBling);
    if (porNome) {
      cor = cor ?? nomeCorPorCodigo(marca ?? "", porNome.corCodigo);
      tamanho = tamanho ?? porNome.tamanho;
    }
  }
  const nomeBase = produto?.nome ?? (nomeBling ? limparNomeBase(nomeBling) : item.nome ?? "Peça");
  const imagemDaCor = cor ? produto?.cores?.find((c) => c.cor.toLowerCase() === cor!.toLowerCase())?.imagens?.[0] : undefined;
  return { nome: nomeBase, marca, cor, tamanho, imagem: imagemDaCor ?? produto?.imagem ?? null };
}

export async function montarPedido(
  supabase: SupabaseClient,
  linha: LinhaPedido,
  opcoes: { buscarCodigos: boolean }
): Promise<PedidoOperacao> {
  const brutos = itensBrutos(linha);
  const ids = Array.from(new Set(brutos.map((i) => String(i.id ?? "")).filter(Boolean)));
  const [codigos, pais] = await Promise.all([codigosDoBling(supabase, ids, opcoes.buscarCodigos), paisDoEstoque(supabase, ids)]);
  const conferencia = (linha.conferencia ?? {}) as Conferencia;
  const endereco = (linha.endereco ?? {}) as { cidade?: string; uf?: string };
  const itens: ItemOperacao[] = brutos.map((item, indice) => {
    const id = String(item.id ?? "");
    const doBling = codigos.get(id);
    const desc = descreverItem(item, doBling?.nome ?? null, pais.get(id));
    return {
      indice,
      produtoId: id,
      ...desc,
      quantidade: Math.max(1, Number(item.qtd ?? 1)),
      codigo: doBling?.codigo ?? null,
      separadas: Number(conferencia.separar?.[indice] ?? 0),
      embaladas: Number(conferencia.embalar?.[indice] ?? 0)
    };
  });
  const servico = linha.servico ? String(linha.servico) : NOME_SERVICO[Number(linha.envio_servico_id)] ?? null;
  const sedex = Number(linha.envio_servico_id) === 2 || (servico ?? "").toUpperCase().includes("SEDEX");
  const unidades = itens.reduce((soma, i) => soma + i.quantidade, 0);
  return {
    numero: String(linha.numero_pedido),
    nome: String(linha.nome ?? ""),
    cidade: endereco.cidade ?? null,
    uf: endereco.uf ?? null,
    formaEnvio: String(linha.forma_envio ?? ""),
    servico,
    statusEnvio: linha.status_envio ? String(linha.status_envio) : null,
    problema: linha.problema ? String(linha.problema) : null,
    codigoRastreio: linha.codigo_rastreio ? String(linha.codigo_rastreio) : null,
    melhorEnvioId: linha.melhor_envio_id ? String(linha.melhor_envio_id) : null,
    criadoEm: String(linha.criado_em ?? ""),
    separadoEm: linha.separado_em ? String(linha.separado_em) : null,
    separadoPor: linha.separado_por ? String(linha.separado_por) : null,
    embaladoEm: linha.embalado_em ? String(linha.embalado_em) : null,
    embaladoPor: linha.embalado_por ? String(linha.embalado_por) : null,
    postadoEm: linha.postado_em ? String(linha.postado_em) : null,
    etapa: etapaDoPedido(linha),
    qrLido: Boolean(conferencia.qr),
    itens,
    trocaDe: linha.troca_de ? String(linha.troca_de) : null,
    aguardaClientePostar: Boolean(linha.aguarda_cliente_postar),
    escolheEnvio:
      linha.forma_envio === "correios" && !linha.troca_de && !sedex && unidades === 1 && !linha.melhor_envio_id && !linha.codigo_rastreio,
    acimaDoLimiteMini: brutos.some((i) => Number((i as { valor?: number }).valor ?? 0) > LIMITE_VALOR_MINI_ENVIOS)
  };
}

// Codigo lido -> o que e' (para dizer "voce leu tal peca" quando nao e' deste pedido).
export async function pecaDoCodigo(supabase: SupabaseClient, codigo: string): Promise<string | null> {
  const { data } = await supabase.from("codigos_bling").select("nome").eq("codigo", codigo).limit(1).maybeSingle();
  return data?.nome ? String(data.nome) : null;
}

export function normalizarLeitura(texto: string): string {
  return texto.trim().replace(/\s+/g, "").toUpperCase();
}

// O QR da etiqueta interna e' o link do pedido no painel - le o numero de dentro dele.
export function numeroDoQr(lido: string): string | null {
  const m = lido.match(/(MOZZ-[A-Z0-9]+|MANUAL-[A-Z0-9]+|TROCA-[A-Z0-9]+)/i);
  return m ? m[1].toUpperCase() : null;
}

export function linkDoPedidoNoPainel(numero: string): string {
  return `https://lojamozz.com.br/admin/operacao/${encodeURIComponent(numero)}`;
}
