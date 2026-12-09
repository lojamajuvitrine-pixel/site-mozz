import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { acessoAdmin, AREAS_ADMIN, ehAdminComSenha } from "@/lib/admin";
import { clienteServico } from "@/lib/operacao";

// Acessos ao painel (06/12/2026): so' o dono cadastra pessoas e escolhe as areas de cada uma.
export async function POST(request: NextRequest) {
  const supabaseUsuario = createClient();
  const {
    data: { user }
  } = await supabaseUsuario.auth.getUser();
  if (!(await ehAdminComSenha(supabaseUsuario, "acessos"))) return NextResponse.json({ ok: false, mensagem: "Não autorizado" }, { status: 401 });
  const eu = await acessoAdmin(user?.email);
  const supabase = clienteServico();
  if (!supabase || !eu) return NextResponse.json({ ok: false, mensagem: "Banco de dados não configurado" }, { status: 500 });

  const corpo = (await request.json()) as { acao?: string; email?: string; nome?: string; nivel?: string; areas?: string[]; vendedora?: string };
  const email = (corpo.email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ ok: false, mensagem: "E-mail inválido." });

  if (corpo.acao === "adicionar") {
    const nome = (corpo.nome ?? "").trim().slice(0, 60);
    const nivel = corpo.nivel === "dono" ? "dono" : "equipe";
    if (!nome) return NextResponse.json({ ok: false, mensagem: "Preencha o nome." });
    const validas = AREAS_ADMIN.map((a) => a.area as string);
    const areas = nivel === "dono" ? validas : (corpo.areas ?? []).filter((a) => validas.includes(a));
    if (nivel === "equipe" && areas.length === 0) return NextResponse.json({ ok: false, mensagem: "Marque pelo menos uma área." });
    // vendedora no Bling (CRM): so' vale pra quem e' equipe e ve a area de clientes
    const vendedora = nivel === "equipe" && areas.includes("clientes") ? (corpo.vendedora ?? "").trim().slice(0, 80) || null : null;
    const { error } = await supabase.from("admin_acessos").upsert({ email, nome, nivel, areas, vendedora_bling: vendedora, criado_por: eu.email });
    if (error) return NextResponse.json({ ok: false, mensagem: "Não consegui salvar." });
  } else if (corpo.acao === "remover") {
    if (email === eu.email) return NextResponse.json({ ok: false, mensagem: "Você não pode tirar o seu próprio acesso." });
    await supabase.from("admin_acessos").delete().eq("email", email);
  } else {
    return NextResponse.json({ ok: false, mensagem: "Ação inválida." }, { status: 400 });
  }

  const { data } = await supabase.from("admin_acessos").select("email, nome, nivel, areas, vendedora_bling, criado_em").order("criado_em", { ascending: true });
  return NextResponse.json({
    ok: true,
    mensagem: corpo.acao === "adicionar" ? "Acesso salvo." : "Acesso removido.",
    linhas: (data ?? []).map((l) => ({ email: l.email, nome: l.nome, nivel: l.nivel, areas: l.areas ?? [], vendedora: l.vendedora_bling ?? "" }))
  });
}
