// Etiquetas de giro e margem do feed do Google (12/12/2026, aprovado pelo Brunno):
// - custom_label_0 = giro do MODELO (todos os tamanhos e cores somados): "campea", "normal",
//   "sem-venda-ainda" ou "encalhada". Antes era a marca, mas o Google ja tem o campo "brand"
//   proprio e e' ele que os grupos do Shopping usam.
// - custom_label_1 = margem: "preco-cheio", "promo-leve" ou "promo-forte" (preco do site
//   comparado ao preco cheio oficial da marca). Antes era a faixa de preco.
// custom_label_3 (curadoria) fica como esta': o grupo "Outlet - manual" do Shopping filtra por ela.
//
// Regras do giro (mesmas da lista etiquetas-shopping-12-12.csv):
// - campea: 2 ou mais vendas nos ultimos 60 dias e pelo menos 40% do modelo ja' vendido
// - sem-venda-ainda: peca de verao 26 (VER26) que nunca vendeu
// - encalhada: nenhuma venda em 60 dias e menos de 20% vendido
// - normal: o resto
// Vendas vem do CRM (crm_compras, sincronizado do Bling) e estoque do estoque_bling.
// Se o Supabase falhar, o feed continua saindo com "normal" e a margem pelo preco do site.

import type { Produto } from "@/lib/produtos";
import type { PrecoOficialFeed } from "@/lib/precosOficiaisFeed";

export type DadosGiro = {
  // id Bling (qualquer nivel) -> id Bling "do modelo" (pai, ou o proprio quando nao tem pai)
  paiDe: Map<string, string>;
  // id do modelo -> ids filhos
  filhosDe: Map<string, string[]>;
  saldo: Map<string, number>;
  vendas60: Map<string, number>;
  vendasTotal: Map<string, number>;
  ok: boolean;
};

const PAGINA = 1000;

async function lerTudo<T>(consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const todos: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await consulta(de, de + PAGINA - 1);
    if (error) throw error;
    todos.push(...(data ?? []));
    if (!data || data.length < PAGINA) break;
  }
  return todos;
}

export async function carregarDadosGiro(): Promise<DadosGiro> {
  const vazio: DadosGiro = {
    paiDe: new Map(),
    filhosDe: new Map(),
    saldo: new Map(),
    vendas60: new Map(),
    vendasTotal: new Map(),
    ok: false
  };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return vazio;
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(url, chave, { auth: { persistSession: false } });
    const [estoque, compras] = await Promise.all([
      lerTudo<{ id: number; id_pai: number | null; saldo: number | null }>((de, ate) =>
        supabase.from("estoque_bling").select("id, id_pai, saldo").order("id").range(de, ate)
      ),
      lerTudo<{ data: string; itens: Array<{ produtoId?: string | number; quantidade?: number }> | null }>((de, ate) =>
        supabase.from("crm_compras").select("data, itens").order("pedido_id").range(de, ate)
      )
    ]);

    const dados = { ...vazio, ok: true };
    for (const linha of estoque) {
      const id = String(linha.id);
      const pai = linha.id_pai ? String(linha.id_pai) : id;
      dados.paiDe.set(id, pai);
      dados.saldo.set(id, Number(linha.saldo ?? 0));
      if (pai !== id) dados.filhosDe.set(pai, [...(dados.filhosDe.get(pai) ?? []), id]);
    }

    const limite60 = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    for (const compra of compras) {
      for (const item of compra.itens ?? []) {
        if (!item.produtoId) continue;
        const id = String(item.produtoId);
        const qtd = Number(item.quantidade ?? 1) || 1;
        dados.vendasTotal.set(id, (dados.vendasTotal.get(id) ?? 0) + qtd);
        if (compra.data >= limite60) dados.vendas60.set(id, (dados.vendas60.get(id) ?? 0) + qtd);
      }
    }
    return dados;
  } catch {
    return vazio;
  }
}

// Todos os ids Bling de um produto do site: o proprio id, os grupos fundidos por tamanho/cor e
// os filhos (variacoes) de cada um deles.
function idsBlingDoProduto(produto: Produto, dados: DadosGiro): Set<string> {
  const base = new Set<string>([produto.id]);
  for (const ids of Object.values(produto.gruposBlingPorTamanho ?? {})) ids.forEach((id) => base.add(id));
  for (const porTamanho of Object.values(produto.gruposBlingPorCorTamanho ?? {})) {
    for (const ids of Object.values(porTamanho)) ids.forEach((id) => base.add(id));
  }
  const todos = new Set<string>();
  for (const id of base) {
    const pai = dados.paiDe.get(id) ?? id;
    todos.add(pai);
    todos.add(id);
    for (const filho of dados.filhosDe.get(pai) ?? []) todos.add(filho);
  }
  return todos;
}

// Mesmo modelo cadastrado em mais de um produto do site: junta pelo nome antes do primeiro " - ".
function chaveDoModelo(produto: Produto): string {
  const nome = produto.nome.replace(/VRE26/gi, "VER26").split(" - ")[0];
  return `${produto.marca}|${nome.trim().toLowerCase()}`;
}

export function calcularGiroPorProduto(produtos: Produto[], dados: DadosGiro): Map<string, string> {
  const resultado = new Map<string, string>();
  if (!dados.ok) {
    for (const produto of produtos) resultado.set(produto.id, "normal");
    return resultado;
  }

  const porModelo = new Map<string, { ids: Set<string>; produtos: Produto[] }>();
  for (const produto of produtos) {
    const chave = chaveDoModelo(produto);
    const modelo = porModelo.get(chave) ?? { ids: new Set<string>(), produtos: [] };
    idsBlingDoProduto(produto, dados).forEach((id) => modelo.ids.add(id));
    modelo.produtos.push(produto);
    porModelo.set(chave, modelo);
  }

  for (const modelo of porModelo.values()) {
    let pecas = 0;
    let vendas60 = 0;
    let vendasTotal = 0;
    for (const id of modelo.ids) {
      // saldo so' das variacoes (pai com filhos guarda o saldo nos filhos)
      if (!(dados.filhosDe.get(id)?.length)) pecas += Math.max(0, dados.saldo.get(id) ?? 0);
      vendas60 += dados.vendas60.get(id) ?? 0;
      vendasTotal += dados.vendasTotal.get(id) ?? 0;
    }
    const vendido = vendasTotal + pecas > 0 ? vendasTotal / (vendasTotal + pecas) : 0;
    // 13/12/2026: o nome do site ja' vem sem o "VER26" (limparNomeBase), entao a colecao vem de
    // produto.novo, que o sync marca a partir do nome cru do Bling.
    const verao26 = modelo.produtos.some((p) => p.novo || /\b(VER|VRE)\s?26\b/i.test(p.nome));

    let giro = "normal";
    if (vendas60 >= 2 && vendido >= 0.4) giro = "campea";
    else if (verao26 && vendasTotal === 0) giro = "sem-venda-ainda";
    else if (vendas60 === 0 && vendido < 0.2) giro = "encalhada";

    for (const produto of modelo.produtos) resultado.set(produto.id, giro);
  }
  return resultado;
}

export function rotuloMargem(produto: Produto, oficial: PrecoOficialFeed | undefined): string {
  const referencia = oficial && oficial.de > 0 ? oficial.de : produto.precoOriginal ?? produto.preco;
  if (!referencia) return "preco-cheio";
  const proporcao = produto.preco / referencia;
  if (proporcao >= 0.95) return "preco-cheio";
  if (proporcao >= 0.8) return "promo-leve";
  return "promo-forte";
}
