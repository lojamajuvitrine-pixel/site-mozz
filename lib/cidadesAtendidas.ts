// Prova de entrega (30/12/2026, Brunno: "prefiro colocar o numero de cidades atendidas e
// estados"). Conta as cidades e os estados dos pedidos do site ja' enviados pelos Correios
// (postados ou entregues), sem contar pedido de troca. Numero real, lido do banco e guardado por
// 1 hora; a linha so' aparece na pagina da peca com MINIMO_DE_CIDADES ou mais.
// Modulo de servidor - o componente de cliente recebe so' os dois numeros.
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";

export const MINIMO_DE_CIDADES = 10;
export type CidadesAtendidas = { cidades: number; estados: number };

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

async function ler(): Promise<CidadesAtendidas> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return { cidades: 0, estados: 0 };
  const supabase = createClient(url, chave, { auth: { persistSession: false } });
  const { data, error } = await supabase
    .from("pedidos")
    .select("endereco")
    .eq("forma_envio", "correios")
    .in("status_envio", ["postado", "entregue"])
    .is("troca_de", null)
    .limit(5000);
  if (error || !data) return { cidades: 0, estados: 0 };
  const cidades = new Set<string>();
  const estados = new Set<string>();
  for (const linha of data as Array<{ endereco: { cidade?: unknown; uf?: unknown } | null }>) {
    const uf = String(linha.endereco?.uf ?? "").trim().toUpperCase();
    const cidade = semAcento(String(linha.endereco?.cidade ?? ""));
    if (!/^[A-Z]{2}$/.test(uf) || !cidade) continue;
    estados.add(uf);
    cidades.add(`${cidade}|${uf}`);
  }
  return { cidades: cidades.size, estados: estados.size };
}

export const cidadesAtendidas = unstable_cache(ler, ["cidades-atendidas"], { revalidate: 3600 });
