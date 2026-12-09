import Link from "next/link";
import { podeVer } from "@/lib/admin";
import { clienteServico } from "@/lib/operacao";
import { escopoDe, tarefasDeHoje, ROTULO_MOTIVO, type Motivo } from "@/lib/crm";
import CabecalhoClientes from "./CabecalhoClientes";
import { acessoClientes } from "./acesso";
import TarefasHoje from "@/components/admin/TarefasHoje";

export const dynamic = "force-dynamic";

const EXPLICACAO: Record<Motivo, string> = {
  pos_venda: "Compraram há 7 a 14 dias. Agradeça e pergunte se ela quer receber novidades.",
  chegou_peca: "Chegou peça nova da marca e do tamanho que ela compra.",
  sumida: "Não compram há 90 dias ou mais."
};

// Tela "Hoje" do CRM (09/12/2026): quem cada vendedora deve chamar no WhatsApp hoje.
export default async function PaginaClientesHoje() {
  const acesso = await acessoClientes("/admin/clientes");
  const escopo = escopoDe(acesso);
  const supabase = clienteServico();
  const tarefas = supabase ? await tarefasDeHoje(supabase, escopo) : [];
  const semVendedora = !escopo.todas && !escopo.vendedora;

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-5 pb-16">
      <CabecalhoClientes
        aba="hoje"
        subtitulo={escopo.todas ? "Quem chamar hoje, de todas as vendedoras." : `Quem chamar hoje, ${acesso.nome || "vendedora"}.`}
      />

      {semVendedora && (
        <p className="border border-amber-200 bg-amber-50 p-3 text-sm">
          Seu acesso ainda não está ligado à sua vendedora no Bling. Peça ao Brunno para fazer isso em Cadastros e acessos.
        </p>
      )}

      {(["pos_venda", "chegou_peca", "sumida"] as Motivo[]).map((motivo) => {
        const lista = tarefas.filter((t) => t.motivo === motivo);
        return (
          <div key={motivo} className="flex flex-col gap-2">
            <h2 className="font-serif text-xl">
              {ROTULO_MOTIVO[motivo]} <span className="text-base text-mozz-gray">({lista.length})</span>
            </h2>
            <p className="text-xs text-mozz-gray">{EXPLICACAO[motivo]}</p>
            {lista.length === 0 ? (
              <p className="border border-dashed border-stone-300 p-3 text-sm text-mozz-gray">
                {motivo === "pos_venda" ? "Ninguém para hoje." : "Ninguém para hoje. Só aparece quem aceitou receber novidades."}
              </p>
            ) : (
              <TarefasHoje tarefas={lista} mostrarVendedora={escopo.todas} />
            )}
          </div>
        );
      })}

      {podeVer(acesso, "carrinhos") && (
        <Link href="/admin/carrinhos-abandonados" className="flex flex-col gap-1 border border-stone-200 bg-white p-4 hover:border-mozz-black">
          <span className="font-serif text-lg">Carrinhos abandonados no site</span>
          <span className="text-sm text-mozz-gray">Quem começou a compra e não pagou, para chamar no WhatsApp.</span>
        </Link>
      )}
    </section>
  );
}
