// Uma vez (11/12/2026): pedidos ja postados/entregues no painel que ainda estao
// "Em andamento" no Bling passam para "Atendido". Imprime so' contagens (repo publico).
import { createClient } from "@supabase/supabase-js";
import { marcarAtendidoBlingPorNumeroLoja } from "../lib/bling";

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const { data } = await supabase
    .from("pedidos")
    .select("numero_pedido")
    .or("postado_em.not.is.null,status_envio.in.(postado,entregue)");
  const contagem: Record<string, number> = { atendido: 0, ja_estava: 0, nao_achado: 0, erro: 0 };
  for (const linha of data ?? []) {
    try {
      contagem[await marcarAtendidoBlingPorNumeroLoja(String(linha.numero_pedido))]++;
    } catch {
      contagem.erro++;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  console.log(`Pedidos verificados: ${(data ?? []).length}`, contagem);
}

main();
