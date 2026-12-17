import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { acessoAdmin, ehAdminComSenha } from "@/lib/admin";
import { clienteServico } from "@/lib/operacao";

// Grava uma ficha financeira do Bling enviada em /admin/crediario/atualizar (17/12/2026).
// O banco guarda cada envio (funcao crediario_gravar_ficha): mesma data substitui a anterior.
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

  const corpo = (await request.json()) as { dataRef?: string; fimDoDia?: boolean; linhas?: Array<{ nome?: unknown; valor?: unknown }> };
  const dataRef = String(corpo.dataRef ?? "");
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataRef) || dataRef > hoje) {
    return NextResponse.json({ ok: false, mensagem: "Confira o dia da ficha." });
  }
  const linhas = (corpo.linhas ?? [])
    .map((l) => ({ nome: String(l.nome ?? "").trim().slice(0, 200), valor: Number(l.valor) }))
    .filter((l) => l.nome && Number.isFinite(l.valor));
  if (linhas.length < 50 || linhas.length > 20000) {
    return NextResponse.json({ ok: false, mensagem: "Esse arquivo não parece ser a ficha financeira do Bling." });
  }

  // Pagamentos do dia da ficha: so' estao nela se foi tirada no fim do dia.
  const ate = new Date(`${dataRef}T12:00:00Z`);
  if (!corpo.fimDoDia) ate.setUTCDate(ate.getUTCDate() - 1);
  const pagamentosAte = ate.toISOString().slice(0, 10);

  const { data, error } = await supabase.rpc("crediario_gravar_ficha", {
    p_data_ref: dataRef,
    p_pagamentos_ate: pagamentosAte,
    p_por: eu.nome || eu.email,
    p_linhas: linhas
  });
  if (error) return NextResponse.json({ ok: false, mensagem: `Não foi possível gravar: ${error.message}` });
  const resultado = data as { clientes?: number; saldo_total?: number };
  return NextResponse.json({ ok: true, clientes: resultado.clientes ?? 0, saldoTotal: resultado.saldo_total ?? 0 });
}
