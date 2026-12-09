import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { acessoAdmin, podeVer, type AcessoAdmin } from "@/lib/admin";

// Mesma regra das outras telas do painel: sem login vai pro /admin/entrar, sem a area
// "clientes" volta pro inicio do painel.
export async function acessoClientes(voltarPara: string): Promise<AcessoAdmin> {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) redirect(`/admin/entrar?next=${encodeURIComponent(voltarPara)}`);
  const acesso = await acessoAdmin(user.email);
  if (!acesso) redirect("/");
  if (!podeVer(acesso, "clientes")) redirect("/admin");
  return acesso;
}
