import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/admin";
import { clienteServico, COLUNAS_PEDIDO, INICIO_OPERACAO, montarPedido, type LinhaPedido, type PedidoOperacao } from "@/lib/operacao";
import OperacaoHoje from "@/components/admin/OperacaoHoje";

export const dynamic = "force-dynamic";

// Painel "Hoje" (06/12/2026): pedidos a separar, embalar e postar. Ver lib/operacao.ts.
export default async function PaginaOperacao() {
  const supabaseUsuario = createClient();
  const {
    data: { user }
  } = await supabaseUsuario.auth.getUser();
  if (!user) redirect("/conta/entrar?next=/admin/operacao");
  if (!(await ehAdmin(user.email))) redirect("/");
  if (!(await ehAdmin(user.email, "operacao"))) redirect("/admin");

  const supabase = clienteServico();
  let pedidos: PedidoOperacao[] = [];
  if (supabase) {
    const { data } = await supabase
      .from("pedidos")
      .select(COLUNAS_PEDIDO)
      .is("postado_em", null)
      .gte("criado_em", INICIO_OPERACAO)
      .order("criado_em", { ascending: true })
      .limit(60);
    pedidos = await Promise.all(
      ((data ?? []) as unknown as LinhaPedido[]).map((linha) => montarPedido(supabase, linha, { buscarCodigos: false }))
    );
  }
  const hoje = new Date().toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "long", timeZone: "America/Sao_Paulo" });
  return <OperacaoHoje pedidos={pedidos} hoje={hoje} />;
}
