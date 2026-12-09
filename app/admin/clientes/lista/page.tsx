import Link from "next/link";
import { clienteServico } from "@/lib/operacao";
import {
  COLUNAS_CLIENTE,
  escopoDe,
  etapaDe,
  formatarData,
  formatarReais,
  idsVip,
  noEscopo,
  ROTULO_CANAL,
  ROTULO_ETAPA,
  type ClienteCrm
} from "@/lib/crm";
import CabecalhoClientes from "../CabecalhoClientes";
import { acessoClientes } from "../acesso";

export const dynamic = "force-dynamic";

type Busca = { busca?: string; canal?: string; etapa?: string; vendedora?: string };

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Lista de clientes do CRM (09/12/2026). Filtros por GET (funciona sem JavaScript).
export default async function PaginaListaClientes({ searchParams }: { searchParams: Busca }) {
  const acesso = await acessoClientes("/admin/clientes/lista");
  const escopo = escopoDe(acesso);
  const supabase = clienteServico();

  let clientes: ClienteCrm[] = [];
  let vip = new Set<number>();
  let vendedoras: string[] = [];
  if (supabase && (escopo.todas || escopo.vendedora)) {
    const { data } = await noEscopo(supabase.from("crm_clientes").select(COLUNAS_CLIENTE), escopo).order("ultima_compra", { ascending: false });
    clientes = (data ?? []) as ClienteCrm[];
    vip = await idsVip(supabase);
    vendedoras = [...new Set(clientes.map((c) => c.vendedora).filter((v): v is string => !!v))].sort();
  }

  const termo = semAcento(searchParams.busca ?? "").trim();
  const digitos = termo.replace(/\D/g, "");
  const filtradas = clientes.filter((c) => {
    if (termo) {
      const casaNome = semAcento(c.nome).includes(termo);
      const casaTelefone = digitos.length >= 4 && `${c.celular ?? ""} ${c.telefone ?? ""}`.replace(/\D/g, "").includes(digitos);
      if (!casaNome && !casaTelefone) return false;
    }
    if (searchParams.canal && c.canal !== searchParams.canal && !(c.canal === "ambos" && searchParams.canal !== "ambos")) return false;
    if (searchParams.etapa === "vip" && !vip.has(Number(c.contato_id))) return false;
    if (searchParams.etapa && searchParams.etapa !== "vip" && etapaDe(c) !== searchParams.etapa) return false;
    if (escopo.todas && searchParams.vendedora && (c.vendedora ?? "") !== searchParams.vendedora) return false;
    return true;
  });

  const seletor = "min-h-11 border border-stone-300 bg-white px-2 text-sm";

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-4 pb-16">
      <CabecalhoClientes
        aba="lista"
        subtitulo={escopo.todas ? "Clientes da loja física e do site." : `Suas clientes, ${acesso.nome || "vendedora"}.`}
      />

      <form className="grid grid-cols-2 gap-2 sm:grid-cols-4" method="get">
        <input
          name="busca"
          defaultValue={searchParams.busca ?? ""}
          placeholder="Nome ou telefone"
          className="col-span-2 min-h-11 border border-stone-300 px-3 text-sm sm:col-span-4"
        />
        <select name="canal" defaultValue={searchParams.canal ?? ""} className={seletor}>
          <option value="">Onde compra: todas</option>
          <option value="loja">Loja</option>
          <option value="site">Site</option>
          <option value="ambos">Loja e site</option>
        </select>
        <select name="etapa" defaultValue={searchParams.etapa ?? ""} className={seletor}>
          <option value="">Etapa: todas</option>
          <option value="nova">Nova</option>
          <option value="recorrente">Recorrente</option>
          <option value="vip">VIP</option>
          <option value="sumida">Sumida (90 dias ou mais)</option>
        </select>
        {escopo.todas && (
          <select name="vendedora" defaultValue={searchParams.vendedora ?? ""} className={seletor}>
            <option value="">Vendedora: todas</option>
            {vendedoras.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        )}
        <button type="submit" className="min-h-11 bg-mozz-black text-sm font-semibold text-white">
          Filtrar
        </button>
      </form>

      <p className="text-sm text-mozz-gray">
        {filtradas.length} {filtradas.length === 1 ? "cliente" : "clientes"}
      </p>

      <ul className="flex flex-col gap-2">
        {filtradas.map((c) => {
          const etapa = etapaDe(c);
          return (
            <li key={c.contato_id}>
              <Link href={`/admin/clientes/${c.contato_id}`} className="flex flex-col gap-1 border border-stone-200 bg-white p-3 hover:border-mozz-black">
                <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {c.nome || "Cliente sem nome"}
                  {vip.has(Number(c.contato_id)) && <span className="bg-mozz-black px-1.5 py-0.5 text-[10.5px] font-semibold text-white">VIP</span>}
                </span>
                <span className="text-xs text-mozz-gray">
                  {ROTULO_CANAL[c.canal]} · {ROTULO_ETAPA[etapa]} · última compra {formatarData(c.ultima_compra)}
                </span>
                <span className="text-xs">
                  {formatarReais(Number(c.total))} em {c.pedidos} {c.pedidos === 1 ? "compra" : "compras"}
                  {escopo.todas && ` · ${c.vendedora ?? "sem vendedora"}`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
