import { NextResponse } from "next/server";
import { randomBytes } from "crypto";

export const dynamic = "force-dynamic";

// 23/12/2026 (Brunno aprovou): atalho para reautorizar o aplicativo do site no Bling quando o
// refresh token cai. So' redireciona para a tela de autorizacao do Bling com o client_id que ja'
// esta' na Vercel - assim o link e' sempre o do aplicativo certo. O Bling devolve o "code" para
// /api/bling/callback, que grava o token novo.
export async function GET() {
  const clientId = process.env.BLING_CLIENT_ID;
  if (!clientId) {
    return new NextResponse("BLING_CLIENT_ID nao esta configurado na Vercel.", { status: 500 });
  }
  const url = new URL("https://www.bling.com.br/Api/v3/oauth/authorize");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("state", randomBytes(16).toString("hex"));
  return NextResponse.redirect(url.toString(), { status: 302 });
}
