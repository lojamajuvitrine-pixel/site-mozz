import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/admin";
import { clienteServico, COLUNAS_PEDIDO, montarPedido, type LinhaPedido } from "@/lib/operacao";
import OperacaoPedido from "@/components/admin/OperacaoPedido";

export const dynamic = "force-dynamic";

// Um pedido no painel de separacao (06/12/2026): separar -> embalar -> postar, lendo codigos.
export default async function PaginaPedidoOperacao({ params }: { params: { numero: string } }) {
  const numero = decodeURIComponent(params.numero);
  const supabaseUsuario = createClient();
  const {
    data: { user }
  } = await supabaseUsuario.auth.getUser();
  if (!user) redirect(`/conta/entrar?next=/admin/operacao/${encodeURIComponent(numero)}`);
  if (!(await ehAdmin(user.email))) redirect("/");
  if (!(await ehAdmin(user.email, "operacao"))) redirect("/admin");

  const supabase = clienteServico();
  if (!supabase) notFound();
  const { data } = await supabase.from("pedidos").select(COLUNAS_PEDIDO).eq("numero_pedido", numero).maybeSingle();
  if (!data) notFound();
  const pedido = await montarPedido(supabase, data as unknown as LinhaPedido, { buscarCodigos: true });
  return <OperacaoPedido inicial={pedido} />;
}
