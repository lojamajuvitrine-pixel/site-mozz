import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { acessoAdmin, podeVer } from "@/lib/admin";
import { clienteServico } from "@/lib/operacao";
import PainelAcessos, { type LinhaAcesso } from "@/components/admin/PainelAcessos";

export const dynamic = "force-dynamic";

// Acessos ao painel (06/12/2026): so' o dono ve e mexe. Ver lib/admin.ts.
export default async function PaginaAcessos() {
  const supabaseUsuario = createClient();
  const {
    data: { user }
  } = await supabaseUsuario.auth.getUser();
  if (!user) redirect("/admin/entrar?next=/admin/acessos");
  const acesso = await acessoAdmin(user.email);
  if (!acesso) redirect("/");
  if (!podeVer(acesso, "acessos")) redirect("/admin");

  const supabase = clienteServico();
  const { data } = supabase
    ? await supabase.from("admin_acessos").select("email, nome, nivel, areas, criado_em").order("criado_em", { ascending: true })
    : { data: [] };
  const linhas: LinhaAcesso[] = (data ?? []).map((l) => ({
    email: String(l.email),
    nome: String(l.nome ?? ""),
    nivel: l.nivel === "dono" ? "dono" : "equipe",
    areas: Array.isArray(l.areas) ? (l.areas as string[]) : []
  }));
  return <PainelAcessos inicial={linhas} meuEmail={acesso.email} />;
}
