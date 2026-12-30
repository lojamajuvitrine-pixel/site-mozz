import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { registrarAvaliacao } from "@/lib/avaliacoes";

// Recebe a avaliacao da pagina /avaliar/<token> (30/12/2026) - ver lib/avaliacoes.ts.
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const corpo = (await request.json().catch(() => null)) as { token?: unknown; nota?: unknown; comentario?: unknown; autoriza?: unknown } | null;
  if (!corpo || typeof corpo.token !== "string") return NextResponse.json({ ok: false, mensagem: "Link de avaliação inválido." }, { status: 400 });
  const resultado = await registrarAvaliacao({
    token: corpo.token,
    nota: Number(corpo.nota),
    comentario: typeof corpo.comentario === "string" ? corpo.comentario : "",
    autoriza: corpo.autoriza === true
  });
  // a nota entra na media na hora (o comentario ainda espera a aprovacao no painel)
  if (resultado.ok) revalidateTag("avaliacoes");
  return NextResponse.json(resultado, { status: resultado.ok ? 200 : 400 });
}
