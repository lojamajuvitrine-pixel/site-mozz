// CRM das clientes (09/12/2026, pedido do Brunno): todo dia de manha le no Bling os pedidos da
// LOJA FISICA e do SITE PROPRIO (marketplaces como SomaPlace e Mercado Livre ficam de fora) e
// monta a base de clientes usada nas telas /admin/clientes.
//
// SO LEITURA no Bling. Dados pessoais vao so' pras tabelas privadas do Supabase (crm_*); o log
// do GitHub Actions e' publico, entao aqui so' se imprime contagem.
//
// Incremental: o detalhe de cada pedido (vendedora e pecas) so' e' lido uma vez e fica guardado
// em crm_compras. O cadastro da cliente (telefone, e-mail, cidade) so' e' relido quando ela tem
// pedido novo. Campos preenchidos pelas vendedoras (anotacoes, "aceita novidades") nunca sao
// sobrescritos aqui.
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { blingGet, listarVendedoresBling } from "../lib/bling";

const LOJAS_FISICA = new Set(["205273985", "0"]);
const LOJA_SITE = "206369243";
const INICIO = "2025-08-01"; // abertura da loja
const SITUACAO_CANCELADO = "12";

type Item = { descricao: string; quantidade: number; valor: number; produtoId: string | null; tamanho: string | null; marca: string | null };
type Compra = {
  pedido_id: number;
  contato_id: number;
  numero: string | null;
  data: string | null;
  loja: string;
  total: number;
  vendedora: string | null;
  itens: Item[];
};

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const diaISO = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

async function ler<T>(caminho: string): Promise<T> {
  for (let tentativa = 0; ; tentativa++) {
    try {
      const r = await blingGet<T>(caminho);
      await dormir(380);
      return r;
    } catch (e) {
      if (tentativa >= 2) throw new Error(`Bling falhou: ${String(e instanceof Error ? e.message : e).replace(/\/contatos\/\d+/g, '/contatos/<id>').slice(0, 220)}`);
      await dormir(2500 * (tentativa + 1));
    }
  }
}

// "Calca Casual Pier Tamanho:GG;Cor:Azul" | "Camiseta Pima - GG" | "Calça Lovani (NV439, 38)"
export function tamanhoDaDescricao(descricao: string): string | null {
  const a = descricao.match(/Tamanho:\s*([^;]+)/i);
  if (a) return a[1].trim().toUpperCase();
  const b = descricao.match(/\(\s*[^,()]+,\s*([^,()]+)\)\s*$/);
  if (b) return b[1].trim().toUpperCase();
  const c = descricao.match(/\s-\s(PP|P|M|G|GG|XG|XGG|EG|U|UN|ÚNICO|\d{2})\s*$/i);
  if (c) return c[1].trim().toUpperCase();
  return null;
}

function ordenarPorFrequencia(valores: Array<string | null>, limite: number): string[] {
  const conta = new Map<string, number>();
  for (const v of valores) if (v) conta.set(v, (conta.get(v) ?? 0) + 1);
  return [...conta.entries()].sort((a, b) => b[1] - a[1]).slice(0, limite).map(([v]) => v);
}

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });

  async function lerTudo<T>(tabela: string, colunas: string): Promise<T[]> {
    const saida: T[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await supabase.from(tabela).select(colunas).range(de, de + 999);
      if (error) throw new Error(`Falha ao ler ${tabela}: ${error.code}`);
      saida.push(...((data ?? []) as T[]));
      if (!data || data.length < 1000) break;
    }
    return saida;
  }

  // Marca de cada peca: produto do Bling -> produto pai (estoque_bling) -> marca no catalogo do site.
  const produtosSite = JSON.parse(readFileSync("data/produtos.json", "utf8")) as Array<{
    id: string;
    marca: string;
    temEstoque: boolean;
    gruposBlingPorTamanho?: Record<string, string[]>;
  }>;
  const marcaPorProduto = new Map(produtosSite.map((p) => [String(p.id), p.marca]));
  // pecas "fundidas" no site (um cadastro do Bling por tamanho) - os ids originais tambem valem
  for (const p of produtosSite)
    for (const ids of Object.values(p.gruposBlingPorTamanho ?? {})) for (const id of ids) marcaPorProduto.set(String(id), p.marca);
  const paiPorVariacao = new Map(
    (await lerTudo<{ id: number; id_pai: number | null }>("estoque_bling", "id, id_pai")).map((l) => [String(l.id), l.id_pai ? String(l.id_pai) : null])
  );
  const marcaDe = (produtoId: string | null) =>
    produtoId ? marcaPorProduto.get(produtoId) ?? marcaPorProduto.get(paiPorVariacao.get(produtoId) ?? "") ?? null : null;

  // 1) Lista de pedidos desde a abertura (so' cabecalho)
  const cabecalhos: Array<{ id: number; contato: number; numero: string | null; data: string | null; loja: string; total: number }> = [];
  const cancelados = new Set<number>();
  const hoje = diaISO(new Date());
  // O Bling recusa periodo longo demais numa consulta so' - le em janelas de ~6 meses.
  const janelas: Array<[string, string]> = [];
  for (let ini = new Date(`${INICIO}T12:00:00Z`); diaISO(ini) <= hoje; ) {
    const fim = new Date(ini.getTime() + 179 * 86_400_000);
    janelas.push([ini.toISOString().slice(0, 10), fim.toISOString().slice(0, 10) < hoje ? fim.toISOString().slice(0, 10) : hoje]);
    ini = new Date(fim.getTime() + 86_400_000);
  }
  for (const [ini, fim] of janelas)
  for (let pagina = 1; ; pagina++) {
    const r = await ler<{ data?: any[] }>(`/pedidos/vendas?dataInicial=${ini}&dataFinal=${fim}&pagina=${pagina}&limite=100`);
    const lista = r.data ?? [];
    for (const p of lista) {
      const loja = String(p.loja?.id ?? 0);
      if (!LOJAS_FISICA.has(loja) && loja !== LOJA_SITE) continue;
      if (String(p.situacao?.id ?? "") === SITUACAO_CANCELADO) {
        cancelados.add(Number(p.id));
        continue;
      }
      const contato = Number(p.contato?.id ?? 0);
      if (!contato) continue;
      cabecalhos.push({
        id: Number(p.id),
        contato,
        numero: p.numero != null ? String(p.numero) : null,
        data: p.data ? String(p.data).slice(0, 10) : null,
        loja,
        total: Number(p.total ?? 0)
      });
    }
    if (lista.length < 100) break;
  }

  // 2) Detalhe so' dos pedidos que ainda nao estao guardados
  const jaGuardados = new Set((await lerTudo<{ pedido_id: number }>("crm_compras", "pedido_id")).map((l) => Number(l.pedido_id)));
  const vendedoras = new Map((await listarVendedoresBling()).map((v) => [Number(v.id), String(v.contato?.nome ?? "").trim() || null]));
  const novas: Compra[] = [];
  let falhasDetalhe = 0;
  for (const c of cabecalhos) {
    if (jaGuardados.has(c.id)) continue;
    let detalhe: any = null;
    try {
      detalhe = (await ler<{ data?: any }>(`/pedidos/vendas/${c.id}`)).data ?? null;
    } catch {
      falhasDetalhe++;
      continue;
    }
    const itens: Item[] = ((detalhe?.itens ?? []) as any[]).map((i) => {
      const descricao = String(i.descricao ?? "");
      const produtoId = i.produto?.id ? String(i.produto.id) : null;
      return {
        descricao,
        quantidade: Number(i.quantidade ?? 1),
        valor: Number(i.valor ?? 0),
        produtoId,
        tamanho: tamanhoDaDescricao(descricao),
        marca: marcaDe(produtoId)
      };
    });
    novas.push({
      pedido_id: c.id,
      contato_id: c.contato,
      numero: c.numero,
      data: c.data,
      loja: c.loja,
      total: c.total,
      vendedora: vendedoras.get(Number(detalhe?.vendedor?.id ?? 0)) ?? null,
      itens
    });
  }
  for (let i = 0; i < novas.length; i += 300) {
    const { error } = await supabase.from("crm_compras").upsert(novas.slice(i, i + 300) as never, { onConflict: "pedido_id" });
    if (error) throw new Error(`Falha ao gravar compras: ${error.code}`);
  }
  const canceladosGuardados = [...cancelados].filter((id) => jaGuardados.has(id));
  if (canceladosGuardados.length) await supabase.from("crm_compras").delete().in("pedido_id", canceladosGuardados);

  // 3) Recalcula cada cliente a partir de todas as compras guardadas
  const compras = await lerTudo<Compra>("crm_compras", "pedido_id, contato_id, data, loja, total, vendedora, itens");
  const porCliente = new Map<number, Compra[]>();
  for (const c of compras) {
    const lista = porCliente.get(Number(c.contato_id)) ?? [];
    lista.push(c);
    porCliente.set(Number(c.contato_id), lista);
  }
  const existentes = new Set((await lerTudo<{ contato_id: number }>("crm_clientes", "contato_id")).map((l) => Number(l.contato_id)));
  const comPedidoNovo = new Set(novas.map((n) => n.contato_id));

  const agregados = [...porCliente.entries()].map(([contatoId, lista]) => {
    lista.sort((a, b) => String(b.data).localeCompare(String(a.data)) || b.pedido_id - a.pedido_id);
    const fisica = lista.some((c) => LOJAS_FISICA.has(c.loja));
    const site = lista.some((c) => c.loja === LOJA_SITE);
    const itens = lista.flatMap((c) => c.itens ?? []);
    const datas = lista.map((c) => c.data).filter(Boolean) as string[];
    return {
      contato_id: contatoId,
      canal: fisica && site ? "ambos" : site ? "site" : "loja",
      pedidos: lista.length,
      total: Math.round(lista.reduce((s, c) => s + Number(c.total ?? 0), 0) * 100) / 100,
      primeira_compra: datas.length ? datas.reduce((a, b) => (a < b ? a : b)) : null,
      ultima_compra: datas.length ? datas.reduce((a, b) => (a > b ? a : b)) : null,
      vendedora: lista.find((c) => c.vendedora)?.vendedora ?? null,
      tamanhos: ordenarPorFrequencia(itens.map((i) => i.tamanho), 6),
      marcas: ordenarPorFrequencia(itens.map((i) => i.marca), 5),
      atualizado_em: new Date().toISOString()
    };
  });

  // 4) Cadastro (telefone, e-mail, cidade) so' de quem e' nova ou comprou de novo
  const comCadastro: Record<string, unknown>[] = [];
  const semCadastro: Record<string, unknown>[] = [];
  let falhasContato = 0;
  for (const a of agregados) {
    if (existentes.has(a.contato_id) && !comPedidoNovo.has(a.contato_id)) {
      semCadastro.push(a);
      continue;
    }
    let c: any = null;
    try {
      c = (await ler<{ data?: any }>(`/contatos/${a.contato_id}`)).data ?? null;
    } catch {
      falhasContato++;
    }
    if (!c) {
      semCadastro.push(a);
      continue;
    }
    comCadastro.push({
      ...a,
      nome: String(c.nome ?? "").trim(),
      documento: c.numeroDocumento ? String(c.numeroDocumento) : null,
      telefone: c.telefone ? String(c.telefone) : null,
      celular: c.celular ? String(c.celular) : null,
      email: c.email ? String(c.email) : null,
      cidade: c.endereco?.geral?.municipio ? String(c.endereco.geral.municipio) : null
    });
  }
  for (const lote of [comCadastro, semCadastro]) {
    for (let i = 0; i < lote.length; i += 300) {
      const { error } = await supabase.from("crm_clientes").upsert(lote.slice(i, i + 300) as never, { onConflict: "contato_id" });
      if (error) throw new Error(`Falha ao gravar clientes: ${error.code}`);
    }
  }

  // 5) Pecas novas no site: guarda o dia em que cada produto apareceu pela primeira vez. Na
  // primeira rodada (tabela vazia) tudo entra sem data, pra nao virar "novidade" de uma vez.
  const { count: vistos } = await supabase.from("crm_produtos_vistos").select("produto_id", { count: "exact", head: true });
  const primeiraVez = vistos ? hoje : null;
  const linhasVistos = produtosSite.map((p) => ({ produto_id: String(p.id), primeira_vez: primeiraVez }));
  for (let i = 0; i < linhasVistos.length; i += 500) {
    await supabase.from("crm_produtos_vistos").upsert(linhasVistos.slice(i, i + 500), { onConflict: "produto_id", ignoreDuplicates: true });
  }

  console.log(
    `Pedidos loja/site: ${cabecalhos.length} | detalhes novos: ${novas.length} (falhas ${falhasDetalhe}) | cancelados removidos: ${canceladosGuardados.length}`
  );
  console.log(
    `Clientes: ${agregados.length} | cadastro relido: ${comCadastro.length} (falhas ${falhasContato}) | com vendedora: ${agregados.filter((a) => a.vendedora).length} | com tamanho: ${agregados.filter((a) => a.tamanhos.length).length} | com marca: ${agregados.filter((a) => a.marcas.length).length}`
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.slice(0, 200) : "erro");
  process.exit(1);
});
