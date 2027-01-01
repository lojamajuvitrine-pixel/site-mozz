// Registro de cada tentativa de pagamento no site (26/12/2026, Brunno): de 20 sacolas que
// chegaram ao pagamento sem pagar, 9 tentaram mais de uma vez e o motivo nao ficava guardado em
// lugar nenhum (o log do servidor dura cerca de 1 hora). Uma linha por tentativa, SEM dado
// pessoal e SEM dado de cartao: forma, resultado, motivo e valor. Liga ao checkout pelo numero
// do pedido (checkouts.numeros_pedido). Nunca trava o pagamento: se a gravacao falhar, segue.
import { createClient } from "@supabase/supabase-js";

export type TentativaPagamento = {
  numeroPedido: string | null;
  metodo: "pix" | "cartao" | "mercado_pago" | "infinitepay";
  resultado: string;
  motivo?: string | null;
  valor?: number | null;
  parcelas?: number | null;
  temDeviceId?: boolean | null;
};

export async function registrarTentativaPagamento(t: TentativaPagamento): Promise<void> {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !chave) return;
    const supabase = createClient(url, chave, { auth: { persistSession: false } });
    const { error } = await supabase.from("pagamento_tentativas").insert({
      numero_pedido: t.numeroPedido,
      metodo: t.metodo,
      resultado: t.resultado.slice(0, 60),
      motivo: t.motivo ? t.motivo.slice(0, 200) : null,
      valor: typeof t.valor === "number" && Number.isFinite(t.valor) ? t.valor : null,
      parcelas: typeof t.parcelas === "number" && Number.isFinite(t.parcelas) ? t.parcelas : null,
      tem_device_id: t.temDeviceId ?? null
    });
    if (error) console.error("[pagamento-tentativa] nao gravou:", error.message);
  } catch (erro) {
    console.error("[pagamento-tentativa] nao gravou:", erro);
  }
}
