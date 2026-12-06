// Quem entra no painel /admin (06/12/2026, pedido do Brunno): a lista fica no Supabase, tabela
// admin_acessos (so' service role), e o dono mexe nela pela tela /admin/acessos. Dois niveis:
// "dono" ve tudo; "equipe" ve so' Hoje (separacao e envio), Pedidos e Carrinhos parados.
// O e-mail abaixo e' do dono e nunca perde o acesso, mesmo se a tabela falhar.
//
// Funciona tambem no middleware (edge): consulta a tabela por fetch direto na API REST.
const DONOS_FIXOS = ["brbo15@hotmail.com"];

export type NivelAdmin = "dono" | "equipe";
export type AcessoAdmin = { email: string; nome: string; nivel: NivelAdmin };

export async function acessoAdmin(email: string | null | undefined): Promise<AcessoAdmin | null> {
  if (!email) return null;
  const limpo = email.trim().toLowerCase();
  if (DONOS_FIXOS.includes(limpo)) return { email: limpo, nome: "Brunno", nivel: "dono" };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return null;
  try {
    const resposta = await fetch(
      `${url}/rest/v1/admin_acessos?email=eq.${encodeURIComponent(limpo)}&select=nome,nivel&limit=1`,
      { headers: { apikey: chave, Authorization: `Bearer ${chave}` }, cache: "no-store" }
    );
    if (!resposta.ok) return null;
    const [linha] = (await resposta.json()) as Array<{ nome?: string; nivel?: string }>;
    if (!linha || (linha.nivel !== "dono" && linha.nivel !== "equipe")) return null;
    return { email: limpo, nome: linha.nome ?? "", nivel: linha.nivel };
  } catch {
    return null;
  }
}

export function podeVer(acesso: AcessoAdmin | null, nivel: NivelAdmin): boolean {
  if (!acesso) return false;
  return nivel === "equipe" || acesso.nivel === "dono";
}

// Tem acesso ao painel (no nivel pedido)?
export async function ehAdmin(email: string | null | undefined, nivel: NivelAdmin = "equipe"): Promise<boolean> {
  return podeVer(await acessoAdmin(email), nivel);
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

// Checagem completa pras API routes de /api/admin: e-mail autorizado (no nivel pedido) E sessao
// aberta com senha.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function ehAdminComSenha(supabase: any, nivel: NivelAdmin = "equipe"): Promise<boolean> {
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!(await ehAdmin(user?.email, nivel))) return false;
  const {
    data: { session }
  } = await supabase.auth.getSession();
  return sessaoAbertaComSenha(session?.access_token);
}
