import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/admin";
import { formatarPreco } from "@/lib/formato";
import {
  carregarCrediario,
  carregarDetalheCrediario,
  chaveDoSlug,
  dataBr,
  GRUPOS,
  nomeDaLoja,
  SINAIS,
  SITUACOES,
  situacaoDoPedido
} from "@/lib/crediario";
import FormClienteCrediario from "@/components/admin/FormClienteCrediario";

export const dynamic = "force-dynamic";

// Ficha de uma cliente do crediario (17/12/2026): situacao, ritmo de pagamento, pagamentos,
// compras, Asaas e a evolucao do saldo a cada ficha financeira enviada.
function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-black/10 pt-5 mt-7">
      <p className="font-serif text-xl mb-3">{titulo}</p>
      {children}
    </div>
  );
}

function Numero({ rotulo, valor, nota, classe }: { rotulo: string; valor: string; nota?: string; classe?: string }) {
  return (
    <div className="border border-black/10 p-4">
      <p className="text-[12.5px] text-mozz-gray">{rotulo}</p>
      <p className={`text-[19px] ${classe ?? ""}`}>{valor}</p>
      {nota && <p className="text-[12.5px] text-mozz-gray">{nota}</p>}
    </div>
  );
}

export default async function PaginaClienteCrediario({ params }: { params: { cliente: string } }) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/entrar?next=/admin/crediario");
  if (!(await ehAdmin(user.email))) redirect("/");
  if (!(await ehAdmin(user.email, "crediario"))) redirect("/admin");

  const chave = chaveDoSlug(params.cliente);
  const [painel, detalhe] = await Promise.all([carregarCrediario(), carregarDetalheCrediario(chave)]);
  const c = "erro" in painel ? null : painel.clientes.find((x) => x.chave === chave) ?? null;

  if ("erro" in painel || !c || !detalhe) {
    return (
      <section className="py-8">
        <Link href="/admin/crediario" className="text-[13.5px] underline underline-offset-4">
          ← Crediário
        </Link>
        <p className="font-serif text-3xl mt-3 mb-1">Cliente não encontrada</p>
        <p className="text-[14.5px] text-mozz-gray">
          {"erro" in painel ? painel.erro : "Esse nome não está na última ficha financeira enviada."}
        </p>
      </section>
    );
  }

  const situacao = SITUACOES.find((s) => s.id === c.situacao);
  const quitarEm = (meses: number) => (c.saldoHoje > 1 ? formatarPreco(c.saldoHoje / meses) : "—");
  const saldosDesc = [...detalhe.saldos].reverse();

  return (
    <section className="py-8">
      <Link href="/admin/crediario" className="text-[13.5px] underline underline-offset-4">
        ← Crediário
      </Link>
      <p className="font-serif text-3xl mt-3 mb-1">{c.nome}</p>
      <p className="text-[14.5px] text-mozz-gray mb-5">
        {situacao?.rotulo} · {situacao?.explicacao}
      </p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Numero
          rotulo={c.estimado ? "Saldo hoje (estimado)" : "Saldo hoje"}
          valor={formatarPreco(c.saldoHoje)}
          nota={
            c.estimado
              ? `Ficha de ${dataBr(painel.ficha?.dataRef)}: ${formatarPreco(c.saldoFicha)}${
                  c.pagoDepoisDaFicha > 0 ? ` − ${formatarPreco(c.pagoDepoisDaFicha)} pagos depois` : ""
                }${c.comprasDepoisDaFicha > 0 ? ` + ${formatarPreco(c.comprasDepoisDaFicha)} em compras novas` : ""}`
              : `Ficha financeira de ${dataBr(painel.ficha?.dataRef)}`
          }
        />
        <Numero
          rotulo="Último pagamento da ficha"
          valor={c.ultimoPagamentoDia ? dataBr(c.ultimoPagamentoDia) : "Nenhum registrado"}
          nota={
            c.ultimoPagamentoDia
              ? `${formatarPreco(c.ultimoPagamentoValor ?? 0)} · há ${c.diasSemPagar} dias`
              : `Caixa sincronizado desde ${dataBr(painel.fontes.caixaDe)}`
          }
          classe={c.diasSemPagar === null || c.diasSemPagar >= 30 ? "text-red-700" : ""}
        />
        <Numero
          rotulo="Média paga por mês"
          valor={c.mediaMensal > 0 ? formatarPreco(c.mediaMensal) : "—"}
          nota={`Últimos 90 dias · pagou em ${c.mesesPagou6m} dos últimos 6 meses`}
        />
        <Numero
          rotulo="Venda a prazo"
          valor={c.sinal ? SINAIS[c.sinal].rotulo : "—"}
          nota={c.sinalMotivo}
          classe={c.sinal ? SINAIS[c.sinal].classe : ""}
        />
      </div>

      <Bloco titulo="Ritmo de pagamento">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Numero
            rotulo="Nesse ritmo quita em"
            valor={
              c.mesesParaQuitar === null
                ? "Sem previsão"
                : `${c.mesesParaQuitar} ${c.mesesParaQuitar === 1 ? "mês" : "meses"}`
            }
            nota={c.previsaoQuitacao ? `Termina em ${c.previsaoQuitacao}` : "Sem pagamentos nos últimos 90 dias"}
          />
          <Numero
            rotulo="Parcela combinada"
            valor={c.parcelaCombinada ? formatarPreco(c.parcelaCombinada) : "Não informada"}
            nota={
              c.parcelaCombinada && c.saldoHoje > 1
                ? `Pagando o combinado, quita em ${Math.ceil(c.saldoHoje / c.parcelaCombinada)} meses`
                : "Preencha em “Cadastro da cobrança”, abaixo"
            }
          />
          <Numero rotulo="Para quitar em 6 meses" valor={quitarEm(6)} nota="por mês" />
          <Numero rotulo="Para quitar em 12 meses" valor={quitarEm(12)} nota="por mês" />
        </div>
      </Bloco>

      <Bloco titulo="Pagamentos da ficha">
        {detalhe.pagamentos.length === 0 ? (
          <p className="text-[14px] text-mozz-gray">
            Nenhum pagamento da ficha no caixa desde {dataBr(painel.fontes.caixaDe)}.
          </p>
        ) : (
          <div className="divide-y divide-black/10 border-y border-black/10 max-w-2xl">
            {detalhe.pagamentos.map((p, i) => (
              <div key={i} className="grid grid-cols-[0.8fr_0.8fr_1.4fr] gap-3 py-2 text-[14px]">
                <p>{dataBr(p.data)}</p>
                <p>{formatarPreco(Number(p.valor))}</p>
                <p className="text-mozz-gray">
                  {p.forma ?? ""}
                  {p.conta ? ` · ${p.conta}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </Bloco>

      {detalhe.avista.length > 0 && (
        <Bloco titulo="Compras pagas na hora">
          <p className="text-[13px] text-mozz-gray mb-2">Não contam como pagamento da ficha.</p>
          <div className="divide-y divide-black/10 border-y border-black/10 max-w-2xl">
            {detalhe.avista.map((p, i) => (
              <div key={i} className="grid grid-cols-[0.8fr_0.8fr_1.4fr] gap-3 py-2 text-[14px]">
                <p>{dataBr(p.data)}</p>
                <p>{formatarPreco(Number(p.valor))}</p>
                <p className="text-mozz-gray">{p.texto ?? ""}</p>
              </div>
            ))}
          </div>
        </Bloco>
      )}

      {detalhe.pedidos.length > 0 && (
        <Bloco titulo="Pedidos no Bling">
          <div className="divide-y divide-black/10 border-y border-black/10 max-w-2xl">
            {detalhe.pedidos.map((p, i) => (
              <div key={i} className="grid grid-cols-[0.6fr_0.8fr_0.8fr_1fr] gap-3 py-2 text-[14px]">
                <p>nº {p.numero ?? "—"}</p>
                <p>{dataBr(p.data)}</p>
                <p>{formatarPreco(Number(p.total))}</p>
                <p className="text-mozz-gray">
                  {nomeDaLoja(p.loja)} · {situacaoDoPedido(p.situacao)}
                </p>
              </div>
            ))}
          </div>
        </Bloco>
      )}

      {c.asaas && (
        <Bloco titulo="Asaas">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Numero rotulo="Boletos a vencer" valor={formatarPreco(c.asaas.pendente)} nota={c.asaas.proximo ? `Próximo em ${dataBr(c.asaas.proximo)}` : undefined} />
            <Numero
              rotulo="Boletos vencidos"
              valor={formatarPreco(c.asaas.vencido)}
              nota={c.asaas.atraso ? `Maior atraso: ${c.asaas.atraso} dias` : undefined}
              classe={c.asaas.vencido > 0 ? "text-red-700" : ""}
            />
            <Numero rotulo="Já pago pelo Asaas" valor={formatarPreco(c.asaas.recebido)} />
          </div>
          <p className="text-[13px] text-mozz-gray mt-2">Arquivo do Asaas de {dataBr(painel.fontes.asaasDe)}.</p>
        </Bloco>
      )}

      <Bloco titulo="Evolução do saldo">
        <div className="divide-y divide-black/10 border-y border-black/10 max-w-2xl">
          <div className="grid grid-cols-4 gap-3 py-2 text-[12.5px] text-mozz-gray">
            <p>Ficha de</p>
            <p>Compras (total)</p>
            <p>Créditos (total)</p>
            <p>Saldo</p>
          </div>
          {saldosDesc.map((s) => (
            <div key={s.data} className="grid grid-cols-4 gap-3 py-2 text-[14px]">
              <p>{dataBr(s.data)}</p>
              <p>{formatarPreco(Number(s.debito))}</p>
              <p>{formatarPreco(Number(s.credito))}</p>
              <p>{formatarPreco(Number(s.debito) - Number(s.credito))}</p>
            </div>
          ))}
        </div>
        <p className="text-[13px] text-mozz-gray mt-2">
          Os créditos da ficha incluem as compras pagas na hora; por isso o painel usa o caixa para saber o que foi
          pagamento de verdade.
        </p>
      </Bloco>

      <Bloco titulo="Cadastro da cobrança">
        <FormClienteCrediario
          chave={c.chave}
          nome={c.nome}
          grupo={c.grupo ?? ""}
          grupos={GRUPOS}
          parcelaCombinada={c.parcelaCombinada}
          observacoes={c.observacoes ?? ""}
        />
      </Bloco>
    </section>
  );
}
