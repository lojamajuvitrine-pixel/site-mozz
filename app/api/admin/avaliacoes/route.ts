import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { acessoAdmin, ehAdminComSenha } from "@/lib/admin";
import { avaliacoesDoPainel, decidirComentario } from "@/lib/avaliacoes";

// Avaliacoes no painel (30/12/2026) - ver lib/avaliacoes.ts. Mesma trava das outras telas:
// e-mail autorizado na area "pedidos" e sessao aberta com senha.
export const dynamic = "force-dynamic";

async function quemPede(): Promise<string | null> {
  const supabase = createClient();
  if (!(await ehAdminComSenha(supabase, "pedidos"))) return null;
  const {
    data: { user }
  } = await supabase.auth.getUser();
  const acesso = await acessoAdmin(user?.email);
  return acesso?.nome || user?.email || "painel";
}

export async function GET() {
  if (!(await quemPede())) return NextResponse.json({ ok: false, mensagem: "Sem permissão." }, { status: 403 });
  return NextResponse.json({ ok: true, ...(await avaliacoesDoPainel()) });
}

export async function POST(request: NextRequest) {
  const quem = await quemPede();
  if (!quem) return NextResponse.json({ ok: false, mensagem: "Sem permissão." }, { status: 403 });
  const corpo = (await request.json().catch(() => null)) as { id?: unknown; publicar?: unknown } | null;
  const id = Number(corpo?.id);
  if (!(id > 0) || typeof corpo?.publicar !== "boolean") return NextResponse.json({ ok: false, mensagem: "Pedido inválido." }, { status: 400 });
  const ok = await decidirComentario(id, corpo.publicar, quem);
  if (ok) revalidateTag("avaliacoes");
  return NextResponse.json({ ok, mensagem: ok ? "Gravado." : "Não consegui gravar. Tente de novo.", ...(await avaliacoesDoPainel()) });
}
