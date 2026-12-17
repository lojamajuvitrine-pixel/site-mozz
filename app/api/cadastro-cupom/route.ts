import { NextRequest, NextResponse } from "next/server";
import { clienteServico } from "@/lib/operacao";
import { celularValido, normalizarCelular, MENSAGEM_CELULAR_INVALIDO } from "@/lib/celular";

// Cadastro da home (17/12/2026, pedido do Brunno): a cliente deixa e-mail e WhatsApp para
// receber novidades e, na hora, ve o cupom de primeira compra (PRIMEIRACOMPRA, 15% - ver
// lib/cupons.ts). O cadastro em si e' o aceite para receber as ofertas da loja.
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { email?: string; whatsapp?: string };
  const email = (body.email ?? "").trim().toLowerCase().slice(0, 160);
  const whatsapp = normalizarCelular(body.whatsapp ?? "");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ erro: "Digite um e-mail válido." }, { status: 400 });
  }
  if (!celularValido(whatsapp)) {
    return NextResponse.json({ erro: MENSAGEM_CELULAR_INVALIDO }, { status: 400 });
  }

  const supabase = clienteServico();
  if (!supabase) return NextResponse.json({ erro: "Cadastro indisponível no momento." }, { status: 500 });
  const { error } = await supabase
    .from("cadastros_cupom")
    .upsert({ email, whatsapp, aceita_marketing: true, origem: "home" }, { onConflict: "email" });
  if (error) {
    console.error("Cadastro cupom: erro ao salvar:", error.message);
    return NextResponse.json({ erro: "Não foi possível concluir o cadastro. Tente de novo." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, cupom: "PRIMEIRACOMPRA" });
}
