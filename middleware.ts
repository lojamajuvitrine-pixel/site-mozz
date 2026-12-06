import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_CONFIGURADO } from "@/lib/supabase/config";
import { ehAdmin, sessaoAbertaComSenha } from "@/lib/admin";
import {
  BLACK_FRIDAY_ACESSO_ANTECIPADO,
  BLACK_FRIDAY_FIM,
  CODIGO_ACESSO_ANTECIPADO,
  COOKIE_ACESSO_VIP
} from "@/lib/blackFridayDatas";

// Acesso antecipado da Black Friday (20/11/2026): quem abre /black-friday?acesso=<codigo> a
// partir de 27/11 21h fica marcado com um cookie e passa a ver/pagar o preco Black no site todo.
function marcarAcessoVip(request: NextRequest, resposta: NextResponse): NextResponse {
  const agora = Date.now();
  if (
    request.nextUrl.pathname === "/black-friday" &&
    request.nextUrl.searchParams.get("acesso") === CODIGO_ACESSO_ANTECIPADO &&
    agora >= Date.parse(BLACK_FRIDAY_ACESSO_ANTECIPADO) &&
    agora <= Date.parse(BLACK_FRIDAY_FIM)
  ) {
    resposta.cookies.set(COOKIE_ACESSO_VIP, CODIGO_ACESSO_ANTECIPADO, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      expires: new Date(Date.parse(BLACK_FRIDAY_FIM))
    });
  }
  return resposta;
}

// Roda em TODA requisicao que bate no site (ver "matcher" no final do arquivo). Duas coisas:
// 1) renova o cookie de sessao do Supabase automaticamente (sem isso o login expira sozinho
//    mesmo com o cliente ainda "logado" na cabeca dele - o access_token tem vida curta e
//    precisa ser trocado por um novo usando o refresh_token, isso tem que acontecer em toda
//    requisicao de servidor pra sessao nao cair no meio da visita).
// 2) protege as paginas dentro de /conta (exceto /conta/entrar): sem sessao valida, manda
//    pra tela de login antes de renderizar a pagina protegida.
export async function middleware(request: NextRequest) {
  let resposta = NextResponse.next({ request });

  // Sem credenciais reais configuradas ainda (ver PROXIMOS_PASSOS.md) - deixa passar direto,
  // a propria pagina /conta/entrar mostra o aviso de "em configuracao" (ver SUPABASE_CONFIGURADO
  // em app/conta/entrar/page.tsx). Evita quebrar o middleware (e o site inteiro) antes da
  // conta Supabase existir.
  if (!SUPABASE_CONFIGURADO) {
    return marcarAcessoVip(request, resposta);
  }

  // Bug conhecido do Supabase: no PRIMEIRO login de um e-mail novo, o link de confirmacao
  // ignora o emailRedirectTo que a gente pediu (/auth/callback) e manda o cliente de volta
  // pra "Site URL" (a home do site) mesmo assim, so' que ainda com o "?code=" na URL. Sem
  // esse desvio aqui, o cliente cai na home sem logar - com isso, qualquer requisicao que
  // chegue com "code" na URL (esperado ou nao) e' redirecionada pro callback de verdade, que
  // troca o code pela sessao e manda pra /conta. Nos logins seguintes (e-mail ja confirmado)
  // o link vem certo direto pro /auth/callback, e esse desvio nem entra em acao.
  //
  // IMPORTANTE (bug descoberto em 24/08/2026): esse desvio NAO pode pegar rotas de API - o
  // retorno do OAuth do Bling tambem chega com "?code=" (em /api/bling/callback), e sem essa
  // exclusao ele era sequestrado por esse desvio do Supabase e nunca chegava no callback de
  // verdade do Bling. Qualquer futuro fluxo OAuth de outro servico (Melhor Envio, etc.) que
  // use uma rota /api/.../callback tambem precisa ficar de fora daqui pelo mesmo motivo.
  const codigoNaUrl = request.nextUrl.searchParams.get("code");
  if (codigoNaUrl && request.nextUrl.pathname !== "/auth/callback" && !request.nextUrl.pathname.startsWith("/api/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    url.search = `?code=${encodeURIComponent(codigoNaUrl)}&next=/conta`;
    return NextResponse.redirect(url);
  }

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesParaSetar) {
        cookiesParaSetar.forEach(({ name, value }) => request.cookies.set(name, value));
        resposta = NextResponse.next({ request });
        cookiesParaSetar.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
      }
    }
  });

  const {
    data: { user }
  } = await supabase.auth.getUser();

  const caminho = request.nextUrl.pathname;
  // /admin/entrar e' a tela de login do painel (e-mail e senha) - livre. /admin/nova-senha
  // aceita sessao aberta por codigo do e-mail (e' onde a senha e' criada/trocada).
  const rotaAdmin = caminho.startsWith("/admin") && caminho !== "/admin/entrar";
  const rotaNovaSenha = caminho === "/admin/nova-senha";

  if (rotaAdmin && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/entrar";
    url.search = `?next=${encodeURIComponent(caminho)}`;
    return NextResponse.redirect(url);
  }

  // Quem tem acesso ao painel vem da tabela admin_acessos (06/12/2026, ver lib/admin.ts).
  const temAcessoAdmin = rotaAdmin && user ? await ehAdmin(user.email) : false;

  // Painel so' com sessao aberta por SENHA (29/11/2026, pedido do Brunno)
  if (rotaAdmin && user && temAcessoAdmin && !rotaNovaSenha) {
    const {
      data: { session }
    } = await supabase.auth.getSession();
    if (!sessaoAbertaComSenha(session?.access_token)) {
      const url = request.nextUrl.clone();
      url.pathname = "/admin/entrar";
      url.search = `?next=${encodeURIComponent(caminho)}`;
      return NextResponse.redirect(url);
    }
  }

  const rotaProtegida = caminho.startsWith("/conta") && caminho !== "/conta/entrar";

  if (!user && rotaProtegida) {
    const url = request.nextUrl.clone();
    url.pathname = "/conta/entrar";
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
    return NextResponse.redirect(url);
  }

  // Logado mas sem ser o e-mail admin - manda pra home, sem entrar no painel (a
  // pagina/API route de admin tambem checa isso de novo, essa checagem aqui e' so' pra
  // nem chegar a renderizar nada da area administrativa).
  if (rotaAdmin && user && !temAcessoAdmin) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return marcarAcessoVip(request, resposta);
}

export const config = {
  matcher: [
    // roda em tudo, exceto arquivos estaticos/imagens (senao fica renovando sessao a toa em
    // cada foto de produto carregada, por exemplo)
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|produtos/).*)"
  ]
};
