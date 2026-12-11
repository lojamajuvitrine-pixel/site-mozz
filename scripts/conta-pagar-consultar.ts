// Consulta (so' leitura) as contas a pagar de um fornecedor no Bling - pedido do Brunno em
// 11/12/2026 ("veja ate quando o aluguel esta' lancado"). O assistente grava a consulta na tabela
// consultas_bling do Supabase e dispara o workflow venda-manual.yml (modo conta-pagar-consultar)
// so' com o id. O resultado volta pra propria linha; o log publico nao mostra nomes nem valores.
//
// Uso: tsx scripts/conta-pagar-consultar.ts <id>
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { createClient } from "@supabase/supabase-js";
import { buscarContatosBling, listarContasPagarBling } from "../lib/bling";

function semAcento(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

const pausa = () => new Promise((r) => setTimeout(r, 400)); // Bling: no maximo 3 requisicoes/s

async function main() {
  const [id] = process.argv.slice(2);
  if (!id) throw new Error("Uso: tsx scripts/conta-pagar-consultar.ts <id>");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("Supabase nao configurado");
  const supabase = createClient(url, chave);

  const { data: c, error } = await supabase.from("consultas_bling").select("*").eq("id", id).single();
  if (error || !c) throw new Error("Consulta nao encontrada");

  const salvar = (resultado: unknown) => supabase.from("consultas_bling").update({ resultado }).eq("id", id);

  const candidatos = await buscarContatosBling(c.fornecedor);
  const alvo = semAcento(c.fornecedor);
  const contatos = candidatos.filter((x) => semAcento(x.nome).includes(alvo));
  if (!contatos.length) {
    await salvar({ erro: "fornecedor nao encontrado", parecidos: candidatos.slice(0, 15).map((x) => x.nome) });
    console.log("Fornecedor nao encontrado - ver linha no Supabase");
    return;
  }
  const ids = new Set(contatos.map((x) => x.id));

  const contas: Array<Record<string, unknown>> = [];
  for (let pagina = 1; pagina <= 30; pagina++) {
    await pausa();
    const lote = await listarContasPagarBling({
      pagina,
      vencimentoDe: String(c.vencimento_de),
      vencimentoAte: String(c.vencimento_ate),
    });
    for (const conta of lote) {
      const idContato = (conta.contato as { id?: number } | undefined)?.id;
      if (idContato && ids.has(idContato)) contas.push(conta);
    }
    if (lote.length < 100) break;
  }

  contas.sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)));
  await salvar({
    contatos: contatos.map((x) => ({ id: x.id, nome: x.nome })),
    total: contas.length,
    contas: contas.map((x) => ({ id: x.id, vencimento: x.vencimento, valor: x.valor, situacao: x.situacao })),
  });
  console.log(`Consulta feita: ${contas.length} conta(s) encontradas - ver linha no Supabase`);
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
