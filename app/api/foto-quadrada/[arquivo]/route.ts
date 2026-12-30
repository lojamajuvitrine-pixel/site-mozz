// Foto da peca inteira num quadrado, para o catalogo do Meta (30/12/2026) - ver lib/fotoQuadrada.ts.
// /api/foto-quadrada/<arquivo de public/produtos>  -> JPEG 1080x1080 com a foto inteira
// /api/foto-quadrada/<arquivo>?info=1               -> medidas da foto original e da saida (conferencia)
import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site";
import { fotoQuadrada, medidasDaFoto } from "@/lib/fotoQuadrada";
import { ARQUIVO_DE_FOTO, LADO_FOTO_QUADRADA } from "@/lib/fotoQuadradaUrl";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: { arquivo: string } }) {
  const arquivo = params.arquivo ?? "";
  if (!ARQUIVO_DE_FOTO.test(arquivo)) return NextResponse.json({ erro: "arquivo invalido" }, { status: 400 });
  let original: Buffer;
  try {
    const resposta = await fetch(`${SITE_URL}/produtos/${arquivo}`, { cache: "no-store" });
    if (!resposta.ok) return NextResponse.json({ erro: "foto nao encontrada" }, { status: 404 });
    original = Buffer.from(await resposta.arrayBuffer());
  } catch {
    return NextResponse.json({ erro: "falha ao ler a foto" }, { status: 502 });
  }
  try {
    if (new URL(request.url).searchParams.get("info") === "1") {
      const medidas = await medidasDaFoto(original);
      const escala = Math.min(LADO_FOTO_QUADRADA / medidas.largura, LADO_FOTO_QUADRADA / medidas.altura);
      return NextResponse.json({
        original: medidas,
        saida: { largura: LADO_FOTO_QUADRADA, altura: LADO_FOTO_QUADRADA },
        fotoNaSaida: { largura: Math.round(medidas.largura * escala), altura: Math.round(medidas.altura * escala) },
        cortada: false
      });
    }
    const quadrada = await fotoQuadrada(original, LADO_FOTO_QUADRADA);
    return new NextResponse(new Uint8Array(quadrada), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800"
      }
    });
  } catch {
    return NextResponse.json({ erro: "falha ao montar a foto" }, { status: 500 });
  }
}
