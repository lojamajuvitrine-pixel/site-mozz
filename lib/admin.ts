// Lista de e-mails com acesso ao painel administrativo (/admin) - hoje so' o Brunno. Pra
// adicionar mais gente, e' so' incluir o e-mail aqui - usa o MESMO login por link magico que
// o cliente ja usa em /conta/entrar, nao precisa de senha nem cadastro separado.
//
// IMPORTANTE: essa lista so' controla o que a INTERFACE mostra (middleware.ts, paginas e API
// routes em /admin e /api/admin). A seguranca de verdade contra escrita nao autorizada e' a
// policy de RLS da tabela produtos_site no Supabase, que tambem precisa ser atualizada se
// algum e-mail for adicionado/removido daqui (ver o SQL em PROXIMOS_PASSOS.md).
const EMAILS_ADMIN = ["brbo15@hotmail.com"];

export function ehAdmin(email: string | null | undefined): boolean {
  return !!email && EMAILS_ADMIN.includes(email.toLowerCase());
}

// 29/11/2026 (Brunno): o painel /admin so' aceita sessao aberta com E-MAIL E SENHA. Login por
// codigo/link do e-mail (o mesmo das clientes) continua valendo pro site, mas nao abre o
// painel. O Supabase grava no token (claim "amr") como a sessao foi aberta.
export function sessaoAbertaComSenha(accessToken: string | null | undefined): boolean {
  if (!accessToken) return false;
  try {
    const parte = accessToken.split(".")[1];
    const json = atob(parte.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(parte.length / 4) * 4, "="));
    const amr = (JSON.parse(json).amr ?? []) as Array<{ method?: string } | string>;
    return amr.some((m) => (typeof m === "string" ? m : m?.method) === "password");
  } catch {
    return false;
  }
}

// Checagem completa pras API routes de /api/admin: e-mail autorizado E sessao com senha.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function ehAdminComSenha(supabase: any): Promise<boolean> {
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!ehAdmin(user?.email)) return false;
  const {
    data: { session }
  } = await supabase.auth.getSession();
  return sessaoAbertaComSenha(session?.access_token);
}
