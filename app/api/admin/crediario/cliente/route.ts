import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { acessoAdmin, ehAdminComSenha } from "@/lib/admin";
import { clienteServico } from "@/lib/operacao";
import { GRUPOS } from "@/lib/crediario";

// Cadastro da cobranca de uma cliente do crediario (17/12/2026): grupo, parcela combinada e
// observacoes. Tabela crediario_clientes (so' service role).
export async function POST(request: NextRequest) {
  const supabaseUsuario = createClient();
  const {
    data: { user }
  } = await supabaseUsuario.auth.getUser();
  if (!(await ehAdminComSenha(supabaseUsuario, "crediario"))) {
    return NextResponse.json({ ok: false, mensagem: "Não autorizado" }, { status: 401 });
  }
  const eu = await acessoAdmin(user?.email);
  const supabase = clienteServico();
  if (!supabase || !eu) return NextResponse.json({ ok: false, mensagem: "Banco de dados não configurado" }, { status: 500 });

  const corpo = (await request.json()) as {
    chave?: string;
    nome?: string;
    grupo?: string | null;
    parcelaCombinada?: number | null;
    observacoes?: string;
  };
  const chave = String(corpo.chave ?? "").trim();
  if (!chave || !/^[A-Z ]+$/.test(chave)) return NextResponse.json({ ok: false, mensagem: "Cliente inválida." });
  const grupo = corpo.grupo ? String(corpo.grupo) : null;
  if (grupo && !GRUPOS.some((g) => g.id === grupo)) return NextResponse.json({ ok: false, mensagem: "Grupo inválido." });
  const parcela = corpo.parcelaCombinada === null || corpo.parcelaCombinada === undefined ? null : Number(corpo.parcelaCombinada);
  if (parcela !== null && (!Number.isFinite(parcela) || parcela <= 0)) {
    return NextResponse.json({ ok: false, mensagem: "A parcela combinada precisa ser maior que zero." });
  }

  const { error } = await supabase.from("crediario_clientes").upsert({
    chave,
    nome: String(corpo.nome ?? "").trim().slice(0, 200) || null,
    grupo,
    parcela_combinada: parcela,
    observacoes: String(corpo.observacoes ?? "").trim().slice(0, 4000) || null,
    atualizado_em: new Date().toISOString(),
    atualizado_por: eu.nome || eu.email
  });
  if (error) return NextResponse.json({ ok: false, mensagem: `Não foi possível salvar: ${error.message}` });
  return NextResponse.json({ ok: true });
}
