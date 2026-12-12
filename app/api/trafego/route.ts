import { NextResponse } from "next/server";
import { clienteServico } from "@/lib/operacao";

export const runtime = "nodejs";

const TIPOS = new Set(["pagina", "ver_peca", "sacola", "checkout", "compra", "whatsapp"]);
const ROBOS = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|monitor|curl|python|wget/i;

function texto(valor: unknown, max: number): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max);
  return limpo || null;
}

// Recebe os registros de visita (ver lib/trafego.ts). So' grava dados anonimos; ignora robos.
export async function POST(req: Request) {
  try {
    if (ROBOS.test(req.headers.get("user-agent") ?? "")) return new NextResponse(null, { status: 204 });
    const dados = (await req.json()) as Record<string, unknown>;
    const visitante = texto(dados.visitante, 40);
    const sessao = texto(dados.sessao, 40);
    const tipo = texto(dados.tipo, 20);
    const caminho = texto(dados.caminho, 200);
    if (!visitante || !sessao || !tipo || !caminho || !TIPOS.has(tipo) || !caminho.startsWith("/")) {
      return new NextResponse(null, { status: 204 });
    }
    const dispositivo = dados.dispositivo === "celular" ? "celular" : "computador";
    const supabase = clienteServico();
    if (!supabase) return new NextResponse(null, { status: 204 });
    await supabase.from("visitas_site").insert({
      visitante,
      sessao,
      tipo,
      caminho,
      origem: texto(dados.origem, 60),
      dispositivo,
      produto: texto(dados.produto, 120)
    });
  } catch {
    /* nunca quebra a loja por causa da contagem */
  }
  return new NextResponse(null, { status: 204 });
}
