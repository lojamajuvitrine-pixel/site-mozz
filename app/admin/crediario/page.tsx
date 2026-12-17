import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formato";
import {
  carregarCrediario,
  dataBr,
  EM_COBRANCA,
  NA_CARTEIRA,
  SINAIS,
  SITUACOES,
  type ClienteCrediario,
  type SituacaoCrediario
} from "@/lib/crediario";

export const dynamic = "force-dynamic";

// Crediario (17/12/2026, pedido do Brunno): lista da ficha financeira cliente por cliente.
// Filtros e busca vao pela URL (?ver=...&q=...&ordem=...), sem JavaScript na tela.
type Ver = "cobranca" | "carteira" | SituacaoCrediario;
const ORDENS = [
  { id: "saldo", rotulo: "Maior saldo" },
  { id: "dias", rotulo: "Mais tempo sem pagar" },
  { id: "nome", rotulo: "Nome" }
] as const;
type Ordem = (typeof ORDENS)[number]["id"];

function filtrar(clientes: ClienteCrediario[], ver: Ver): ClienteCrediario[] {
  if (ver === "cobranca") return clientes.filter((c) => EM_COBRANCA.includes(c.situacao));
  if (ver === "carteira") return clientes.filter((c) => NA_CARTEIRA.includes(c.situacao));
  return clientes.filter((c) => c.situacao === ver);
}

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
}

export default async function PaginaCrediario({
  searchParams
}: {
  searchParams: { ver?: string; q?: string; ordem?: string };
}) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/entrar?next=/admin/crediario");
  if (!(await ehAdmin(user.email))) redirect("/");
  if (!(await ehAdmin(user.email, "crediario"))) redirect("/admin");

  const painel = await carregarCrediario();
  if ("erro" in painel) {
    return (
      <section className="py-8">
        <p className="font-serif text-3xl mb-1">Crediário</p>
        <p className="text-[14.5px] text-red-600">Não foi possível carregar: {painel.erro}</p>
      </section>
    );
  }
  if (!painel.ficha) {
    return (
      <section className="py-8">
        <p className="font-serif text-3xl mb-1">Crediário</p>
        <p className="text-[14.5px] text-mozz-gray mb-4">Ainda não há nenhuma ficha financeira enviada.</p>
        <Link href="/admin/crediario/atualizar" className="inline-block text-[14px] px-4 py-2 bg-mozz-black text-white">
          Enviar a ficha financeira
        </Link>
      </section>
    );
  }

  const idsValidos = new Set<string>(["cobranca", "carteira", ...SITUACOES.map((s) => s.id)]);
  const ver = (idsValidos.has(searchParams.ver ?? "") ? searchParams.ver : "cobranca") as Ver;
  const ordem = (ORDENS.some((o) => o.id === searchParams.ordem) ? searchParams.ordem : "saldo") as Ordem;
  const busca = (searchParams.q ?? "").trim();

  // Com busca, procura em todas as clientes (nao so' no filtro escolhido).
  let lista = busca ? painel.clientes.filter((c) => semAcento(c.nome).includes(semAcento(busca))) : filtrar(painel.clientes, ver);
  lista = [...lista].sort((a, b) => {
    if (ordem === "nome") return a.nome.localeCompare(b.nome, "pt-BR");
    if (ordem === "dias") return (b.diasSemPagar ?? 99999) - (a.diasSemPagar ?? 99999) || b.saldoHoje - a.saldoHoje;
    return b.saldoHoje - a.saldoHoje;
  });
  const totalLista = lista.reduce((t, c) => t + c.saldoHoje, 0);

  const abas: Array<{ id: Ver; rotulo: string }> = [
    { id: "cobranca", rotulo: "Em cobrança" },
    ...SITUACOES.filter((s) => !["online", "conferir", "quitada"].includes(s.id)).map((s) => ({ id: s.id as Ver, rotulo: s.rotulo })),
    { id: "carteira", rotulo: "Toda a carteira" },
    { id: "conferir", rotulo: "A conferir" },
    { id: "quitada", rotulo: "Quitadas" },
    { id: "online", rotulo: "Venda online" }
  ];
  const link = (novo: { ver?: string; ordem?: string }) => {
    const p = new URLSearchParams();
    p.set("ver", novo.ver ?? ver);
    if ((novo.ordem ?? ordem) !== "saldo") p.set("ordem", novo.ordem ?? ordem);
    return `/admin/crediario?${p.toString()}`;
  };
  const explicacao = SITUACOES.find((s) => s.id === ver)?.explicacao;
  const r = painel.resumo;
  const fichaVelha = painel.ficha.dias > 7;

  return (
    <section className="py-8">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-1">
        <p className="font-serif text-3xl">Crediário</p>
        <Link href="/admin/crediario/atualizar" className="text-[13.5px] underline underline-offset-4">
          Atualizar dados
        </Link>
      </div>
      <p className="text-[14.5px] text-mozz-gray mb-5">
        Saldo, pagamentos e situação de cada cliente da ficha financeira. Compra paga na hora não conta como
        pagamento da ficha.
      </p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <div className="border border-black/10 p-4">
          <p className="text-[12.5px] text-mozz-gray">Carteira da loja</p>
          <p className="text-[20px]">{formatarPreco(r.carteira)}</p>
          <p className="text-[12.5px] text-mozz-gray">{r.nCarteira} clientes</p>
        </div>
        <div className="border border-black/10 p-4">
          <p className="text-[12.5px] text-mozz-gray">Em cobrança</p>
          <p className="text-[20px]">{formatarPreco(r.emCobranca)}</p>
          <p className="text-[12.5px] text-mozz-gray">{r.nEmCobranca} clientes</p>
        </div>
        <div className="border border-black/10 p-4">
          <p className="text-[12.5px] text-mozz-gray">Sem pagar há 30 dias ou mais</p>
          <p className="text-[20px] text-red-700">{formatarPreco(r.semPagar30)}</p>
          <p className="text-[12.5px] text-mozz-gray">{r.nSemPagar30} clientes</p>
        </div>
        <div className="border border-black/10 p-4">
          <p className="text-[12.5px] text-mozz-gray">Recebido no mês</p>
          <p className="text-[20px] text-green-700">{formatarPreco(r.recebidoMes)}</p>
          <p className="text-[12.5px] text-mozz-gray">pagamentos da ficha, sem vendas à vista</p>
        </div>
      </div>
      <p className={`text-[13px] mb-6 ${fichaVelha ? "text-red-700" : "text-mozz-gray"}`}>
        Ficha financeira de {dataBr(painel.ficha.dataRef)}
        {fichaVelha ? ` (há ${painel.ficha.dias} dias — envie uma nova em “Atualizar dados”)` : ""} · pagamentos do
        caixa até {dataBr(painel.fontes.caixaAte)}
        {painel.fontes.asaasDe ? ` · Asaas de ${dataBr(painel.fontes.asaasDe)}` : ""}
      </p>

      <div className="flex flex-wrap gap-2 mb-4">
        {abas.map((a) => {
          const qtd = filtrar(painel.clientes, a.id).length;
          const ativa = !busca && a.id === ver;
          return (
            <Link
              key={a.id}
              href={link({ ver: a.id })}
              className={`text-[13.5px] px-3 py-1.5 border ${
                ativa ? "bg-mozz-black text-white border-mozz-black" : "border-black/20 hover:border-black"
              }`}
            >
              {a.rotulo} <span className={ativa ? "opacity-70" : "text-mozz-gray"}>{qtd}</span>
            </Link>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <form action="/admin/crediario" method="get" className="flex gap-2">
          <input type="hidden" name="ver" value={ver} />
          <input
            type="search"
            name="q"
            defaultValue={busca}
            placeholder="Buscar cliente pelo nome"
            className="border border-black/20 px-3 py-1.5 text-[14px] w-64 max-w-full"
          />
          <button type="submit" className="text-[13.5px] px-3 py-1.5 border border-black/20 hover:border-black">
            Buscar
          </button>
        </form>
        <p className="text-[13px] text-mozz-gray">
          Ordenar:{" "}
          {ORDENS.map((o, i) => (
            <span key={o.id}>
              {i > 0 ? " · " : ""}
              {o.id === ordem ? (
                <span className="text-mozz-black">{o.rotulo}</span>
              ) : (
                <Link href={link({ ordem: o.id })} className="underline underline-offset-4">
                  {o.rotulo}
                </Link>
              )}
            </span>
          ))}
        </p>
      </div>

      <p className="text-[13.5px] text-mozz-gray mb-3">
        {busca ? `Busca por “${busca}”: ` : ""}
        {lista.length} {lista.length === 1 ? "cliente" : "clientes"} · {formatarPreco(totalLista)}
        {!busca && explicacao ? ` · ${explicacao}` : ""}
      </p>

      {lista.length === 0 ? (
        <p className="text-[14.5px] text-mozz-gray py-8">Nada por aqui.</p>
      ) : (
        <div className="divide-y divide-black/10 border-y border-black/10">
          <div className="hidden md:grid md:grid-cols-[1.7fr_0.9fr_1fr_0.8fr_0.9fr_1fr_1.1fr] gap-3 py-2 text-[12.5px] text-mozz-gray">
            <p>Cliente</p>
            <p>Saldo hoje</p>
            <p>Último pagamento</p>
            <p>Sem pagar há</p>
            <p>Média por mês</p>
            <p>Nesse ritmo quita em</p>
            <p>Venda a prazo</p>
          </div>
          {lista.map((c) => {
            const situacao = SITUACOES.find((s) => s.id === c.situacao);
            return (
              <Link
                key={c.chave}
                href={`/admin/crediario/${c.slug}`}
                className="block py-3 md:grid md:grid-cols-[1.7fr_0.9fr_1fr_0.8fr_0.9fr_1fr_1.1fr] gap-3 md:items-center hover:bg-mozz-stone"
              >
                <div>
                  <p className="text-[14.5px]">{c.nome}</p>
                  <p className="text-[12.5px] text-mozz-gray">
                    {situacao?.rotulo}
                    {c.parcelaCombinada ? ` · combinado ${formatarPreco(c.parcelaCombinada)}/mês` : ""}
                  </p>
                </div>
                <p className="text-[14.5px]">
                  {formatarPreco(c.saldoHoje)}
                  {c.estimado && <span className="block text-[12px] text-mozz-gray">estimado</span>}
                </p>
                <p className="text-[13.5px]">
                  <span className="md:hidden text-mozz-gray">Último pagamento: </span>
                  {c.ultimoPagamentoDia ? (
                    <>
                      {dataBr(c.ultimoPagamentoDia)}
                      <span className="md:block text-[12.5px] text-mozz-gray"> {formatarPreco(c.ultimoPagamentoValor ?? 0)}</span>
                    </>
                  ) : (
                    <span className="text-mozz-gray">nenhum registrado</span>
                  )}
                </p>
                <p className={`text-[13.5px] ${c.diasSemPagar === null || c.diasSemPagar >= 30 ? "text-red-700" : ""}`}>
                  <span className="md:hidden text-mozz-gray">Sem pagar há: </span>
                  {c.diasSemPagar === null ? "—" : `${c.diasSemPagar} dias`}
                </p>
                <p className="text-[13.5px]">
                  <span className="md:hidden text-mozz-gray">Média por mês: </span>
                  {c.mediaMensal > 0 ? formatarPreco(c.mediaMensal) : "—"}
                </p>
                <p className="text-[13.5px]">
                  <span className="md:hidden text-mozz-gray">Quita em: </span>
                  {c.mesesParaQuitar === null
                    ? "sem previsão"
                    : `${c.mesesParaQuitar} ${c.mesesParaQuitar === 1 ? "mês" : "meses"}`}
                </p>
                <p className={`text-[13px] ${c.sinal ? SINAIS[c.sinal].classe : "text-mozz-gray"}`}>
                  {c.sinal ? SINAIS[c.sinal].rotulo : "—"}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
