import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { acessoAdmin, ehAdminComSenha } from "@/lib/admin";
import { clienteServico } from "@/lib/operacao";
import { escopoDe, podeVerCliente } from "@/lib/crm";

const MOTIVOS = new Set(["pos_venda", "chegou_peca", "sumida"]);
const ACEITA = new Set(["sim", "nao", "nao_perguntado"]);

// CRM (09/12/2026): marcar contato feito e salvar anotacoes/"aceita novidades" na ficha.
// A vendedora so' mexe nas clientes dela; o dono mexe em todas.
export async function POST(request: NextRequest) {
  const supabaseUsuario = createClient();
  const {
    data: { user }
  } = await supabaseUsuario.auth.getUser();
  if (!(await ehAdminComSenha(supabaseUsuario, "clientes"))) return NextResponse.json({ ok: false, mensagem: "Não autorizado" }, { status: 401 });
  const acesso = await acessoAdmin(user?.email);
  const supabase = clienteServico();
  if (!acesso || !supabase) return NextResponse.json({ ok: false, mensagem: "Banco de dados não configurado" }, { status: 500 });

  const corpo = (await request.json()) as { acao?: string; contatoId?: number; motivo?: string; referencia?: string; aceita?: string; anotacoes?: string };
  const contatoId = Number(corpo.contatoId);
  if (!contatoId) return NextResponse.json({ ok: false, mensagem: "Cliente inválida." }, { status: 400 });

  const { data: cliente } = await supabase.from("crm_clientes").select("contato_id, vendedora").eq("contato_id", contatoId).maybeSingle();
  if (!cliente || !podeVerCliente(escopoDe(acesso), cliente)) return NextResponse.json({ ok: false, mensagem: "Cliente não encontrada." }, { status: 404 });

  if (corpo.acao === "feito") {
    if (!corpo.motivo || !MOTIVOS.has(corpo.motivo)) return NextResponse.json({ ok: false, mensagem: "Motivo inválido." }, { status: 400 });
    const { error } = await supabase
      .from("crm_contatos_feitos")
      .upsert(
        { contato_id: contatoId, motivo: corpo.motivo, referencia: String(corpo.referencia ?? "").slice(0, 60), feito_por: acesso.email },
        { onConflict: "contato_id,motivo,referencia", ignoreDuplicates: true }
      );
    if (error) return NextResponse.json({ ok: false, mensagem: "Não consegui salvar." });
    if (corpo.aceita && ACEITA.has(corpo.aceita)) {
      await supabase.from("crm_clientes").update({ aceita_novidades: corpo.aceita }).eq("contato_id", contatoId);
    }
    return NextResponse.json({ ok: true, mensagem: "Feito." });
  }

  if (corpo.acao === "salvar") {
    const mudancas: Record<string, string> = {};
    if (typeof corpo.anotacoes === "string") mudancas.anotacoes = corpo.anotacoes.slice(0, 2000);
    if (corpo.aceita && ACEITA.has(corpo.aceita)) mudancas.aceita_novidades = corpo.aceita;
    const { error } = await supabase.from("crm_clientes").update(mudancas).eq("contato_id", contatoId);
    if (error) return NextResponse.json({ ok: false, mensagem: "Não consegui salvar." });
    return NextResponse.json({ ok: true, mensagem: "Salvo." });
  }

  return NextResponse.json({ ok: false, mensagem: "Ação inválida." }, { status: 400 });
}
