// Previa do CRM (08/12/2026, pedido do Brunno): le no Bling os pedidos de venda dos ultimos
// 12 meses, junta por cliente (contato) e confere quantos tem telefone, CPF e e-mail no
// cadastro. SO LEITURA no Bling. O resultado (com dados pessoais) vai so' pra tabela privada
// crm_previa_bling do Supabase; o log, que e' publico, mostra so' contagens.
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { createClient } from "@supabase/supabase-js";
import { blingGet } from "../lib/bling";

type Agregado = {
  nome: string;
  documento: string | null;
  lojas: Set<string>;
  pedidos: number;
  total: number;
  primeira: string;
  ultima: string;
};

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const dia = (d: Date) => d.toISOString().slice(0, 10);

async function lerComRetentativa<T>(caminho: string): Promise<T> {
  try {
    return await blingGet<T>(caminho);
  } catch {
    await dormir(2500);
    return blingGet<T>(caminho);
  }
}

async function main() {
  const hoje = new Date();
  const inicio = new Date(hoje.getTime() - 365 * 86_400_000);
  const porContato = new Map<number, Agregado>();
  const porLoja = new Map<string, number>();
  const porSituacao = new Map<string, number>();
  let totalPedidos = 0;
  let semContato = 0;

  for (let pagina = 1; ; pagina++) {
    const r = await lerComRetentativa<{ data?: any[] }>(
      `/pedidos/vendas?dataInicial=${dia(inicio)}&dataFinal=${dia(hoje)}&pagina=${pagina}&limite=100`
    );
    const lista = r.data ?? [];
    for (const p of lista) {
      totalPedidos++;
      const loja = String(p.loja?.id ?? 0);
      const situacao = String(p.situacao?.id ?? "?");
      porLoja.set(loja, (porLoja.get(loja) ?? 0) + 1);
      porSituacao.set(situacao, (porSituacao.get(situacao) ?? 0) + 1);
      if (situacao === "12") continue; // cancelado
      const id = Number(p.contato?.id ?? 0);
      if (!id) {
        semContato++;
        continue;
      }
      const data = String(p.data ?? "").slice(0, 10);
      const atual = porContato.get(id) ?? {
        nome: String(p.contato?.nome ?? ""),
        documento: p.contato?.numeroDocumento ? String(p.contato.numeroDocumento) : null,
        lojas: new Set<string>(),
        pedidos: 0,
        total: 0,
        primeira: data,
        ultima: data
      };
      atual.lojas.add(loja);
      atual.pedidos++;
      atual.total += Number(p.total ?? 0);
      if (data && data < atual.primeira) atual.primeira = data;
      if (data && data > atual.ultima) atual.ultima = data;
      porContato.set(id, atual);
    }
    if (lista.length < 100) break;
    await dormir(400);
  }

  console.log(`Pedidos lidos (12 meses): ${totalPedidos} | sem contato: ${semContato} | clientes distintos: ${porContato.size}`);
  console.log(`Pedidos por loja (id): ${JSON.stringify(Object.fromEntries(porLoja))}`);
  console.log(`Pedidos por situacao (id): ${JSON.stringify(Object.fromEntries(porSituacao))}`);

  const linhas: Record<string, unknown>[] = [];
  let comTelefone = 0;
  let comDocumento = 0;
  let comEmail = 0;
  let erros = 0;
  for (const [id, a] of porContato) {
    let c: any = null;
    try {
      c = (await lerComRetentativa<{ data?: any }>(`/contatos/${id}`)).data ?? null;
    } catch {
      erros++;
    }
    await dormir(380);
    const telefone = c?.telefone ? String(c.telefone) : null;
    const celular = c?.celular ? String(c.celular) : null;
    const email = c?.email ? String(c.email) : null;
    const documento = c?.numeroDocumento ? String(c.numeroDocumento) : a.documento;
    if (telefone || celular) comTelefone++;
    if (documento) comDocumento++;
    if (email) comEmail++;
    linhas.push({
      contato_id: id,
      nome: c?.nome ? String(c.nome) : a.nome,
      documento,
      telefone,
      celular,
      email,
      lojas: [...a.lojas],
      pedidos: a.pedidos,
      total: Math.round(a.total * 100) / 100,
      primeira_compra: a.primeira || null,
      ultima_compra: a.ultima || null,
      atualizado_em: new Date().toISOString()
    });
  }

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  for (let i = 0; i < linhas.length; i += 500) {
    const { error } = await supabase.from("crm_previa_bling").upsert(linhas.slice(i, i + 500) as never, { onConflict: "contato_id" });
    if (error) throw new Error(`Falha ao gravar no Supabase: ${error.code}`);
  }

  console.log(`Clientes gravados: ${linhas.length} | com telefone: ${comTelefone} | com CPF/CNPJ: ${comDocumento} | com e-mail: ${comEmail} | contatos com erro de leitura: ${erros}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.slice(0, 300) : "erro");
  process.exit(1);
});
