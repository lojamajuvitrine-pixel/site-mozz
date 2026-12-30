import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/admin";
import PainelAvaliacoes from "@/components/admin/PainelAvaliacoes";

export const dynamic = "force-dynamic";

// Avaliacoes de quem comprou (30/12/2026, pedido do Brunno) - ver lib/avaliacoes.ts.
export default async function PaginaAvaliacoesPainel() {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect("/conta/entrar?next=/admin/avaliacoes");
  if (!(await ehAdmin(user.email))) redirect("/");
  if (!(await ehAdmin(user.email, "pedidos"))) redirect("/admin");

  return (
    <section className="py-8">
      <p className="font-serif text-3xl mb-1">Avaliações</p>
      <p className="text-[14.5px] text-mozz-gray mb-6 max-w-2xl">
        A nota de toda avaliação entra na média do site, sem exceção. Aqui você decide só se o comentário aparece. O bloco
        de avaliações entra no site quando houver 5 ou mais.
      </p>
      <PainelAvaliacoes />
    </section>
  );
}
