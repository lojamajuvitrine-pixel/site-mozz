// Quem entra no painel /admin (06/12/2026, pedido do Brunno): a lista fica no Supabase, tabela
// admin_acessos (so' service role), e o dono cadastra as pessoas e escolhe o que cada uma ve na
// tela /admin/acessos. "dono" ve tudo; "equipe" ve so' as areas marcadas para ela.
// O e-mail abaixo e' do dono e nunca perde o acesso, mesmo se a tabela falhar.
//
// Funciona tambem no middleware (edge): consulta a tabela por fetch direto na API REST.
const DONOS_FIXOS = ["brbo15@hotmail.com"];

export type NivelAdmin = "dono" | "equipe";
export type AreaAdmin = "operacao" | "pedidos" | "carrinhos" | "produtos" | "campanhas" | "crediario" | "acessos";
export const AREAS_ADMIN: Array<{ area: AreaAdmin; rotulo: string }> = [
  { area: "operacao", rotulo: "Hoje: separação e envio" },
  { area: "pedidos", rotulo: "Pedidos" },
  { area: "carrinhos", rotulo: "Carrinhos parados" },
  { area: "produtos", rotulo: "Produtos, preços e loja" },
  { area: "campanhas", rotulo: "Campanhas" },
  // 17/12/2026 (Brunno): acompanhamento do crediario cliente por cliente (/admin/crediario).
  { area: "crediario", rotulo: "Crediário e cobrança" }
];
export type AcessoAdmin = { email: string; nome: string; nivel: NivelAdmin; areas: AreaAdmin[] };

const TODAS_AS_AREAS: AreaAdmin[] = ["operacao", "pedidos", "carrinhos", "produtos", "campanhas", "crediario", "acessos"];

export async function acessoAdmin(email: string | null | undefined): Promise<AcessoAdmin | null> {
  if (!email) return null;
  const limpo = email.trim().toLowerCase();
  if (DONOS_FIXOS.includes(limpo)) return { email: limpo, nome: "Brunno", nivel: "dono", areas: TODAS_AS_AREAS };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return null;
  try {
    const resposta = await fetch(
      `${url}/rest/v1/admin_acessos?email=eq.${encodeURIComponent(limpo)}&select=nome,nivel,areas&limit=1`,
      { headers: { apikey: chave, Authorization: `Bearer ${chave}` }, cache: "no-store" }
    );
    if (!resposta.ok) return null;
    const [linha] = (await resposta.json()) as Array<{ nome?: string; nivel?: string; areas?: string[] }>;
    if (!linha || (linha.nivel !== "dono" && linha.nivel !== "equipe")) return null;
    const areas =
      linha.nivel === "dono"
        ? TODAS_AS_AREAS
        : (linha.areas ?? []).filter((a): a is AreaAdmin => TODAS_AS_AREAS.includes(a as AreaAdmin) && a !== "acessos");
    return { email: limpo, nome: linha.nome ?? "", nivel: linha.nivel, areas };
  } catch {
    return null;
  }
}

// Sem area: basta ter acesso ao painel. Com area: precisa ter aquela area liberada.
export function podeVer(acesso: AcessoAdmin | null, area?: AreaAdmin): boolean {
  if (!acesso) return false;
  if (!area) return true;
  return acesso.nivel === "dono" || acesso.areas.includes(area);
}

export async function ehAdmin(email: string | null | undefined, area?: AreaAdmin): Promise<boolean> {
  return podeVer(await acessoAdmin(email), area);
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

// Checagem completa pras API routes de /api/admin: e-mail autorizado (na area pedida) E sessao
// aberta com senha.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function ehAdminComSenha(supabase: any, area?: AreaAdmin): Promise<boolean> {
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!(await ehAdmin(user?.email, area))) return false;
  const {
    data: { session }
  } = await supabase.auth.getSession();
  return sessaoAbertaComSenha(session?.access_token);
}
