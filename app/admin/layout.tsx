import { createClient } from "@/lib/supabase/server";
import { acessoAdmin, podeVer, type AreaAdmin } from "@/lib/admin";
import MenuAdmin from "@/components/admin/MenuAdmin";

export const dynamic = "force-dynamic";

// Menu fixo no topo de todo o painel (11/12/2026, pedido do Brunno): um botao para cada area,
// so' as que a pessoa pode ver. Nas telas de entrar/nova senha (sem login) nao aparece.
const ITENS: Array<{ href: string; rotulo: string; area?: AreaAdmin }> = [
  { href: "/admin", rotulo: "Início" },
  { href: "/admin/operacao", rotulo: "Separar e enviar", area: "operacao" },
  { href: "/admin/trocas", rotulo: "Trocas e devoluções", area: "operacao" },
  { href: "/admin/pedidos", rotulo: "Pedidos", area: "pedidos" },
  { href: "/admin/avaliacoes", rotulo: "Avaliações", area: "pedidos" },
  { href: "/admin/carrinhos-abandonados", rotulo: "Carrinhos parados", area: "carrinhos" },
  { href: "/admin/produtos", rotulo: "Produtos e preços", area: "produtos" },
  { href: "/admin/black-friday", rotulo: "Campanhas", area: "campanhas" },
  { href: "/admin/trafego", rotulo: "Tráfego", area: "campanhas" },
  { href: "/admin/crediario", rotulo: "Crediário", area: "crediario" },
  { href: "/admin/acessos", rotulo: "Acessos", area: "acessos" }
];

export default async function LayoutAdmin({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  const acesso = user ? await acessoAdmin(user.email) : null;
  const itens = acesso ? ITENS.filter((i) => !i.area || podeVer(acesso, i.area)).map(({ href, rotulo }) => ({ href, rotulo })) : [];

  return (
    <>
      {acesso && <MenuAdmin itens={itens} nome={acesso.nome || "equipe"} />}
      {children}
    </>
  );
}
