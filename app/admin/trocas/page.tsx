import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/admin";
import PainelTrocas from "@/components/admin/PainelTrocas";

export const dynamic = "force-dynamic";

// Trocas e devolucoes (18/12/2026, pedido do Brunno) - ver lib/trocas.ts.
export default async function PaginaTrocas() {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect("/conta/entrar?next=/admin/trocas");
  if (!(await ehAdmin(user.email))) redirect("/");
  if (!(await ehAdmin(user.email, "operacao"))) redirect("/admin");

  return (
    <section className="py-8">
      <p className="font-serif text-3xl mb-1">Trocas e devoluções</p>
      <p className="text-[14.5px] text-mozz-gray mb-6">
        Cada troca ou devolução é um caso aberto pela vendedora. A peça que chega é conferida e, estando boa, volta
        sozinha ao estoque do Bling.
      </p>
      <PainelTrocas />
    </section>
  );
}
