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
    ? await supabase.from("admin_acessos").select("email, nome, nivel, areas, vendedora_bling, criado_em").order("criado_em", { ascending: true })
    : { data: [] };
  // Vendedoras que aparecem nas vendas do Bling (CRM, 09/12/2026) - pra ligar cada acesso a uma.
  const { data: vendas } = supabase ? await supabase.from("crm_clientes").select("vendedora").not("vendedora", "is", null) : { data: [] };
  const vendedoras = [...new Set((vendas ?? []).map((v) => String(v.vendedora)))].sort();
  const linhas: LinhaAcesso[] = (data ?? []).map((l) => ({
    email: String(l.email),
    nome: String(l.nome ?? ""),
    nivel: l.nivel === "dono" ? "dono" : "equipe",
    areas: Array.isArray(l.areas) ? (l.areas as string[]) : [],
    vendedora: l.vendedora_bling ? String(l.vendedora_bling) : ""
  }));
  return <PainelAcessos inicial={linhas} meuEmail={acesso.email} vendedoras={vendedoras} />;
}
