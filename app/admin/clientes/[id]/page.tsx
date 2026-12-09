import { notFound } from "next/navigation";
import { clienteServico } from "@/lib/operacao";
import {
  COLUNAS_CLIENTE,
  escopoDe,
  etapaDe,
  formatarData,
  formatarReais,
  idsVip,
  linkWhatsApp,
  podeVerCliente,
  primeiroNome,
  ROTULO_CANAL,
  ROTULO_ETAPA,
  ROTULO_MOTIVO,
  telefoneDe,
  type ClienteCrm,
  type CompraCrm,
  type Motivo
} from "@/lib/crm";
import CabecalhoClientes from "../CabecalhoClientes";
import { acessoClientes } from "../acesso";
import FichaClienteEditar from "@/components/admin/FichaClienteEditar";

export const dynamic = "force-dynamic";

const LOJA_SITE = "206369243";

// Ficha da cliente (09/12/2026): contato, historico de compras, tamanhos e marcas, anotacoes e
// se ela aceita receber novidades.
export default async function PaginaFichaCliente({ params }: { params: { id: string } }) {
  const acesso = await acessoClientes(`/admin/clientes/${params.id}`);
  const escopo = escopoDe(acesso);
  const supabase = clienteServico();
  if (!supabase) notFound();

  const { data } = await supabase.from("crm_clientes").select(COLUNAS_CLIENTE).eq("contato_id", Number(params.id)).maybeSingle();
  const cliente = data as ClienteCrm | null;
  if (!cliente || !podeVerCliente(escopo, cliente)) notFound();

  const [{ data: compras }, { data: contatos }, vip] = await Promise.all([
    supabase.from("crm_compras").select("pedido_id, numero, data, loja, total, vendedora, itens").eq("contato_id", cliente.contato_id).order("data", { ascending: false }),
    supabase.from("crm_contatos_feitos").select("motivo, feito_por, feito_em").eq("contato_id", cliente.contato_id).order("feito_em", { ascending: false }).limit(20),
    idsVip(supabase)
  ]);
  const telefone = telefoneDe(cliente);
  const whatsapp = linkWhatsApp(telefone, `Oi, ${primeiroNome(cliente.nome) || "tudo bem"}!`);

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-5 pb-16">
      <CabecalhoClientes aba="ficha" subtitulo="Ficha da cliente." />

      <div className="flex flex-col gap-1">
        <h2 className="flex flex-wrap items-center gap-2 font-serif text-2xl">
          {cliente.nome || "Cliente sem nome"}
          {vip.has(Number(cliente.contato_id)) && <span className="bg-mozz-black px-1.5 py-0.5 font-sans text-[11px] font-semibold text-white">VIP</span>}
        </h2>
        <p className="text-sm text-mozz-gray">
          {ROTULO_CANAL[cliente.canal]} · {ROTULO_ETAPA[etapaDe(cliente)]} · cliente desde {formatarData(cliente.primeira_compra)}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border border-stone-200 bg-white p-4 text-sm">
        <dt className="text-mozz-gray">WhatsApp</dt>
        <dd>{telefone ? `+${telefone}` : "—"}</dd>
        <dt className="text-mozz-gray">E-mail</dt>
        <dd className="break-all">{cliente.email || "—"}</dd>
        <dt className="text-mozz-gray">Cidade</dt>
        <dd>{cliente.cidade || "—"}</dd>
        <dt className="text-mozz-gray">Vendedora</dt>
        <dd>{cliente.vendedora || "—"}</dd>
        <dt className="text-mozz-gray">Total gasto</dt>
        <dd>
          {formatarReais(Number(cliente.total))} em {cliente.pedidos} {cliente.pedidos === 1 ? "compra" : "compras"}
        </dd>
        <dt className="text-mozz-gray">Tamanhos que usa</dt>
        <dd>{cliente.tamanhos.join(", ") || "—"}</dd>
        <dt className="text-mozz-gray">Marcas que mais compra</dt>
        <dd>{cliente.marcas.join(", ") || "—"}</dd>
      </dl>

      {whatsapp && (
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center bg-mozz-black text-sm font-semibold text-white">
          Abrir WhatsApp
        </a>
      )}

      <FichaClienteEditar contatoId={Number(cliente.contato_id)} anotacoes={cliente.anotacoes} aceita={cliente.aceita_novidades} />

      <div className="flex flex-col gap-2">
        <h3 className="font-serif text-xl">Compras</h3>
        {((compras ?? []) as CompraCrm[]).map((c) => (
          <div key={c.pedido_id} className="flex flex-col gap-1 border border-stone-200 bg-white p-3 text-sm">
            <span className="font-semibold">
              {formatarData(c.data)} · {c.loja === LOJA_SITE ? "Site" : "Loja"} · {formatarReais(Number(c.total))}
            </span>
            {c.vendedora && <span className="text-xs text-mozz-gray">Vendedora: {c.vendedora}</span>}
            <ul className="text-xs">
              {(c.itens ?? []).map((i, n) => (
                <li key={n}>
                  {i.quantidade > 1 ? `${i.quantidade}x ` : ""}
                  {i.descricao}
                  {i.marca ? ` (${i.marca})` : ""}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {(contatos ?? []).length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-serif text-xl">Contatos feitos</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {(contatos ?? []).map((c, n) => (
              <li key={n} className="text-xs">
                {formatarData(String(c.feito_em).slice(0, 10))} · {ROTULO_MOTIVO[c.motivo as Motivo] ?? c.motivo} · {String(c.feito_por ?? "").split("@")[0]}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
