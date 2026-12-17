import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formato";
import { clienteServico } from "@/lib/operacao";
import { carregarCrediario, dataBr } from "@/lib/crediario";
import EnviarFichaCrediario from "@/components/admin/EnviarFichaCrediario";

export const dynamic = "force-dynamic";

// Atualizar dados do crediario (17/12/2026): envio da ficha financeira do Bling e a data de
// cada fonte que alimenta o painel.
export default async function PaginaAtualizarCrediario() {
  const supabaseUsuario = createClient();
  const {
    data: { user }
  } = await supabaseUsuario.auth.getUser();
  if (!user) redirect("/admin/entrar?next=/admin/crediario/atualizar");
  if (!(await ehAdmin(user.email))) redirect("/");
  if (!(await ehAdmin(user.email, "crediario"))) redirect("/admin");

  const painel = await carregarCrediario();
  const supabase = clienteServico();
  const { data: fichas } = supabase
    ? await supabase
        .from("crediario_fichas")
        .select("data_ref, enviado_em, enviado_por, clientes, saldo_total")
        .order("data_ref", { ascending: false })
        .limit(12)
    : { data: null };
  const fontes = "erro" in painel ? null : painel.fontes;
  const diasDaFicha = "erro" in painel ? null : painel.ficha?.dias ?? null;

  return (
    <section className="py-8">
      <Link href="/admin/crediario" className="text-[13.5px] underline underline-offset-4">
        ← Crediário
      </Link>
      <p className="font-serif text-3xl mt-3 mb-1">Atualizar dados</p>
      <p className="text-[14.5px] text-mozz-gray mb-6">
        Os pagamentos entram sozinhos todo dia, pelo caixa do Bling. O saldo oficial vem da ficha financeira, que
        precisa ser enviada aqui — de preferência uma vez por semana.
      </p>

      <div className="border border-black/10 p-5 max-w-2xl">
        <p className="font-serif text-xl mb-1">Ficha financeira do Bling</p>
        <p className="text-[13.5px] text-mozz-gray mb-4">
          No Bling: Finanças → Ficha financeira → exportar em CSV. Depois escolha o arquivo aqui.
          {diasDaFicha !== null && diasDaFicha > 7 ? (
            <span className="text-red-700"> A última ficha tem {diasDaFicha} dias.</span>
          ) : null}
        </p>
        <EnviarFichaCrediario />
      </div>

      <div className="border-t border-black/10 pt-5 mt-7 max-w-2xl">
        <p className="font-serif text-xl mb-3">De quando é cada dado</p>
        <div className="divide-y divide-black/10 border-y border-black/10 text-[14px]">
          <div className="grid grid-cols-[1fr_1.4fr] gap-3 py-2">
            <p>Pagamentos (caixa do Bling)</p>
            <p className="text-mozz-gray">
              {fontes?.caixaAte ? `de ${dataBr(fontes.caixaDe)} até ${dataBr(fontes.caixaAte)} · entra sozinho todo dia` : "sem dados"}
            </p>
          </div>
          <div className="grid grid-cols-[1fr_1.4fr] gap-3 py-2">
            <p>Pedidos do Bling</p>
            <p className="text-mozz-gray">{fontes?.pedidosAte ? `até ${dataBr(fontes.pedidosAte)}` : "ainda não sincronizados"}</p>
          </div>
          <div className="grid grid-cols-[1fr_1.4fr] gap-3 py-2">
            <p>Asaas</p>
            <p className="text-mozz-gray">{fontes?.asaasDe ? `arquivo de ${dataBr(fontes.asaasDe)}` : "sem dados"}</p>
          </div>
        </div>
      </div>

      <div className="border-t border-black/10 pt-5 mt-7 max-w-2xl">
        <p className="font-serif text-xl mb-3">Fichas já enviadas</p>
        {!fichas || fichas.length === 0 ? (
          <p className="text-[14px] text-mozz-gray">Nenhuma ainda.</p>
        ) : (
          <div className="divide-y divide-black/10 border-y border-black/10 text-[14px]">
            {fichas.map((f) => (
              <div key={String(f.data_ref)} className="grid grid-cols-[0.8fr_1fr_1.4fr] gap-3 py-2">
                <p>{dataBr(String(f.data_ref))}</p>
                <p>{formatarPreco(Number(f.saldo_total ?? 0))}</p>
                <p className="text-mozz-gray">
                  {f.clientes ?? 0} nomes com saldo{f.enviado_por ? ` · ${f.enviado_por}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
        <p className="text-[13px] text-mozz-gray mt-2">
          O total inclui os pedidos do SomaPlace e do site, que aparecem na ficha mas não são crediário.
        </p>
      </div>
    </section>
  );
}
