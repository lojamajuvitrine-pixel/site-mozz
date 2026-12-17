// Pecas tiradas do anuncio do Google por 7 dias pela rotina diaria (scripts/rotina-anuncios.mjs):
// 40 ou mais visitantes vindos do Shopping em 14 dias e nenhuma sacola. Pedido do Brunno em
// 17/12/2026 ("automatize uma melhora estrutural, verificando o que funciona e o que nao funciona").
// O feed (app/api/google-feed) marca essas pecas com excluded_destination = Shopping_ads.
export async function carregarPausasAnuncio(): Promise<Set<string>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return new Set();
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(url, chave, { auth: { persistSession: false } });
    const { data, error } = await supabase.from("anuncio_pausas").select("produto_id").gt("volta_em", new Date().toISOString());
    if (error) return new Set();
    return new Set((data ?? []).map((l) => String(l.produto_id)));
  } catch {
    return new Set();
  }
}
