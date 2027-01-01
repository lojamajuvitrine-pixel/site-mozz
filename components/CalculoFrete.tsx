"use client";

import { useState } from "react";
import { formatarPreco } from "@/lib/formato";
import { freteGratisSuspensoNaBlack } from "@/lib/blackFridayDatas";
import {
  FRETE_ENTREGA_EXPRESSA,
  FRETE_RETIRADA,
  cepDeReserva,
  ehEntregaExpressa,
  ehRetirada,
  ehSedex,
  precoSedexComFreteGratis,
  previsaoEntregaExpressa,
  textoPrazo
} from "@/lib/frete";
import { chegaAntesDoNatal, chegaAntesDoReveillon, chegaEmJaneiro } from "@/lib/natal";

export type OpcaoFrete = { servico: string; transportadora: string; preco: number; prazoDias: number; prazoMinimoDias?: number; precoPac?: number; precoCheio?: number };

export type ConfigLojaFrete = {
  freteGratisAcimaDe: number | null;
  retiradaHabilitada: boolean;
  retiradaInstrucoes: string | null;
};

// Campo de CEP com calculo de frete/prazo - usado na pagina do produto (antes de comprar, so'
// informativo) e no carrinho (com a quantidade real de itens). Nesse segundo uso e' preciso
// que o cliente ESCOLHA uma opcao antes de fechar a compra (ver "selecionavel" abaixo) - o
// valor escolhido e' cobrado de verdade no checkout (ver app/carrinho/page.tsx). Ver
// lib/frete.ts pra integracao com o Melhor Envio.
//
// configLoja e subtotal so' fazem sentido junto com selecionavel=true (o carrinho, ver
// app/carrinho/page.tsx) - habilitam a opcao de retirar na loja e o frete gratis a partir de
// um valor (pedido do Brunno em 29/08/2026). Sem eles o componente funciona como antes, so'
// mostrando as opcoes calculadas pelo CEP.
export default function CalculoFrete({
  quantidadeItens = 1,
  selecionavel = false,
  opcaoSelecionada = null,
  onSelecionar,
  onCepCalculado,
  configLoja = null,
  subtotal
}: {
  quantidadeItens?: number;
  selecionavel?: boolean;
  opcaoSelecionada?: OpcaoFrete | null;
  onSelecionar?: (opcao: OpcaoFrete) => void;
  // dispara com o CEP (so' digitos) toda vez que o calculo de frete da' certo - usado no
  // carrinho pra tambem preencher o endereco de entrega automaticamente (ver lib/cep.ts),
  // sem duplicar o campo de CEP num segundo lugar do formulario.
  onCepCalculado?: (cepLimpo: string) => void;
  configLoja?: ConfigLojaFrete | null;
  // total do carrinho (ja com desconto de cupom, sem contar o frete) - usado so' pra saber se
  // bateu o valor minimo do frete gratis.
  subtotal?: number;
}) {
  const [cep, setCep] = useState("");
  const [opcoes, setOpcoes] = useState<OpcaoFrete[] | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // CEP (so' digitos) do ultimo calculo que deu certo - e' ele que decide se a entrega expressa
  // em Reserva aparece (so' pra CEP de Reserva).
  const [cepCalculado, setCepCalculado] = useState<string | null>(null);
  const mostrarExpressa = !!opcoes && !!cepCalculado && cepDeReserva(cepCalculado);

  const limiarFreteGratis = freteGratisSuspensoNaBlack() ? null : configLoja?.freteGratisAcimaDe ?? null;
  const freteGratisConquistado =
    selecionavel && limiarFreteGratis !== null && subtotal !== undefined && subtotal >= limiarFreteGratis;

  // Preco que de fato vale pra essa opcao, ja considerando o frete gratis - e' isso que vai
  // pro onSelecionar (o que o carrinho soma no total, ver app/carrinho/page.tsx), nao o preco
  // bruto que o Melhor Envio devolveu.
  function precoEfetivo(opcao: OpcaoFrete): number {
    if (ehRetirada(opcao) || ehEntregaExpressa(opcao)) return 0;
    if (!freteGratisConquistado) return opcao.preco;
    // SEDEX com frete gratis: so' a diferenca para o PAC (06/12/2026).
    const precoPac = opcao.precoPac ?? opcoes?.find((o) => !ehSedex(o))?.preco;
    return ehSedex(opcao) && precoPac !== undefined ? precoSedexComFreteGratis(opcao.preco, precoPac) : 0;
  }

  function selecionar(opcao: OpcaoFrete) {
    onSelecionar?.({ ...opcao, preco: precoEfetivo(opcao), precoCheio: opcao.preco });
  }

  async function calcular() {
    const cepLimpo = cep.replace(/\D/g, "");
    if (cepLimpo.length !== 8) {
      setErro("Digite um CEP válido");
      setOpcoes(null);
      return;
    }
    setErro(null);
    setCarregando(true);
    setOpcoes(null);
    setCepCalculado(null);
    try {
      const resposta = await fetch("/api/frete/calcular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cep: cepLimpo, quantidadeItens })
      });
      const dados = await resposta.json();
      if (!resposta.ok) throw new Error(dados.erro ?? "Não foi possível calcular o frete");
      setOpcoes(dados.opcoes);
      setCepCalculado(cepLimpo);
      // mais barato pre-selecionado automaticamente (o cliente pode trocar) - evita ele
      // esquecer de escolher e travar o botao de finalizar compra sem entender por que. So'
      // troca a selecao automatica se ele nao tinha escolhido retirar na loja antes. Em Reserva
      // a entrega expressa (gratis) e' a mais barata, entao ela entra pre-selecionada.
      const retiradaEscolhida = !!opcaoSelecionada && ehRetirada(opcaoSelecionada);
      if (selecionavel && onSelecionar && !retiradaEscolhida) {
        if (cepDeReserva(cepLimpo)) selecionar(FRETE_ENTREGA_EXPRESSA);
        else if (dados.opcoes?.length > 0) selecionar(dados.opcoes[0]);
      }
      onCepCalculado?.(cepLimpo);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível calcular o frete");
    } finally {
      setCarregando(false);
    }
  }

  const retiradaSelecionada = !!opcaoSelecionada && ehRetirada(opcaoSelecionada);
  const expressaSelecionada = !!opcaoSelecionada && ehEntregaExpressa(opcaoSelecionada);
  const previsaoExpressa = previsaoEntregaExpressa();
  const textoPrevisaoExpressa =
    previsaoExpressa === "hoje"
      ? "Hoje (pedido pago até as 14h)"
      : `${previsaoExpressa === "amanhã" ? "Amanhã" : "Segunda-feira"} (pedido pago depois das 14h)`;

  return (
    <div className="mt-6 pt-6 border-t border-black/10">
      {selecionavel && configLoja?.retiradaHabilitada && (
        <div className="mb-4">
          <button
            type="button"
            onClick={() => selecionar(FRETE_RETIRADA)}
            className={`w-full flex justify-between items-center px-3 py-2 text-[13.5px] text-left border cursor-pointer hover:bg-mozz-stone ${
              retiradaSelecionada ? "bg-mozz-stone border-mozz-black" : "border-black/10"
            }`}
          >
            <span className="flex items-center gap-2">
              <span
                className={`w-3.5 h-3.5 rounded-full border shrink-0 ${
                  retiradaSelecionada ? "border-mozz-black bg-mozz-black" : "border-black/30"
                }`}
              />
              Retirar na loja
            </span>
            <span>Grátis</span>
          </button>
          {retiradaSelecionada && configLoja.retiradaInstrucoes && (
            <p className="text-[13px] text-mozz-gray mt-2">{configLoja.retiradaInstrucoes}</p>
          )}
        </div>
      )}

      <p className="text-[13.5px] text-mozz-gray mb-2">
        {selecionavel && configLoja?.retiradaHabilitada
          ? "Ou calcule o frete pra receber em casa"
          : "Calcular prazo de entrega"}
      </p>
      <div className="flex gap-2">
        <input
          value={cep}
          onChange={(evento) => setCep(evento.target.value)}
          onKeyDown={(evento) => evento.key === "Enter" && calcular()}
          placeholder="Seu CEP"
          maxLength={9}
          className="flex-1 border border-black/20 px-3 py-2 text-[14.5px] focus:outline-none focus:border-mozz-black"
        />
        <button
          onClick={calcular}
          disabled={carregando}
          className="text-[13.5px] px-4 border border-mozz-black hover:bg-mozz-black hover:text-white transition-colors disabled:opacity-60"
        >
          {carregando ? "..." : "Calcular"}
        </button>
      </div>
      {erro && <p className="text-[13.5px] text-red-600 mt-2">{erro}</p>}
      {mostrarExpressa && (
        <div className="mt-3 border border-black/10">
          {selecionavel ? (
            <button
              type="button"
              onClick={() => selecionar(FRETE_ENTREGA_EXPRESSA)}
              className={`w-full flex justify-between items-center px-3 py-2 text-[13.5px] text-left cursor-pointer hover:bg-mozz-stone ${
                expressaSelecionada ? "bg-mozz-stone" : ""
              }`}
            >
              <span className="flex items-center gap-2">
                <span
                  className={`w-3.5 h-3.5 rounded-full border shrink-0 ${
                    expressaSelecionada ? "border-mozz-black bg-mozz-black" : "border-black/30"
                  }`}
                />
                <span>
                  Entrega expressa em Reserva
                  <span className="block text-[12.5px] text-mozz-gray">{textoPrevisaoExpressa}</span>
                </span>
              </span>
              <span>Grátis</span>
            </button>
          ) : (
            <div className="flex justify-between items-center px-3 py-2 text-[13.5px]">
              <span>
                Entrega expressa em Reserva
                <span className="block text-[12.5px] text-mozz-gray">{textoPrevisaoExpressa}</span>
              </span>
              <span>Grátis</span>
            </div>
          )}
        </div>
      )}
      {opcoes && selecionavel && opcoes.some(ehSedex) && (
        <fieldset className="mt-3">
          <legend className="text-[14px] font-medium mb-2">Precisa receber antes?</legend>
          <div className="divide-y divide-black/10 border border-black/10">
            {/* 01/01/2027 (Brunno): SEDEX primeiro na lista; o PAC continua pre-selecionado */}
            {[...opcoes].sort((a, b) => Number(ehSedex(b)) - Number(ehSedex(a))).map((opcao) => {
              const selecionada =
                opcaoSelecionada?.transportadora === opcao.transportadora && opcaoSelecionada?.servico === opcao.servico;
              const sedex = ehSedex(opcao);
              const preco = precoEfetivo(opcao);
              const textoPreco = preco === 0 ? "Grátis" : sedex && freteGratisConquistado ? `+ ${formatarPreco(preco)}` : formatarPreco(preco);
              return (
                <button
                  key={`${opcao.transportadora}-${opcao.servico}`}
                  type="button"
                  onClick={() => selecionar(opcao)}
                  className={`w-full flex justify-between items-center px-3 py-2 text-[13.5px] text-left cursor-pointer hover:bg-mozz-stone ${
                    selecionada ? "bg-mozz-stone" : ""
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={`w-3.5 h-3.5 rounded-full border shrink-0 ${
                        selecionada ? "border-mozz-black bg-mozz-black" : "border-black/30"
                      }`}
                    />
                    <span>
                      {sedex ? "Receba mais rápido" : "Econômico"}
                      <span className="block text-[12.5px] text-mozz-gray">
                        {sedex ? "SEDEX" : "PAC"}, {textoPrazo(opcao)}
                      </span>
                      {/* Natal 2026: selo so' quando o prazo para esse CEP cabe ate' 23/12 */}
                      {sedex && chegaAntesDoNatal(opcao.prazoDias) && (
                        <span className="inline-block mt-1 text-[11.5px] font-medium bg-mozz-black text-white px-2 py-0.5">
                          Chega antes do Natal
                        </span>
                      )}
                      {/* Reveillon 2026: quando nao chega ate' o Natal mas chega ate' 30/12 */}
                      {sedex && !chegaAntesDoNatal(opcao.prazoDias) && chegaAntesDoReveillon(opcao.prazoDias) && (
                        <span className="inline-block mt-1 text-[11.5px] font-medium bg-mozz-black text-white px-2 py-0.5">
                          Chega antes da virada
                        </span>
                      )}
                      {/* 23/12/2026: prazo que nao alcanca a virada - mostra que chega em janeiro */}
                      {chegaEmJaneiro(opcao.prazoDias) && (
                        <span className="inline-block mt-1 text-[11.5px] font-medium border border-mozz-black px-2 py-0.5">
                          Chega em janeiro, a tempo das férias
                        </span>
                      )}
                    </span>
                  </span>
                  <span>{textoPreco}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      {opcoes && opcoes.length > 0 && !(selecionavel && opcoes.some(ehSedex)) && (
        <div className="mt-3 divide-y divide-black/10 border border-black/10">
          {opcoes.map((opcao) => {
            const selecionada =
              selecionavel &&
              opcaoSelecionada?.transportadora === opcao.transportadora &&
              opcaoSelecionada?.servico === opcao.servico;
            const Elemento = selecionavel ? "button" : "div";
            return (
              <Elemento
                key={`${opcao.transportadora}-${opcao.servico}`}
                {...(selecionavel ? { type: "button", onClick: () => selecionar(opcao) } : {})}
                className={`w-full flex justify-between items-center px-3 py-2 text-[13.5px] text-left ${
                  selecionavel ? "cursor-pointer hover:bg-mozz-stone" : ""
                } ${selecionada ? "bg-mozz-stone" : ""}`}
              >
                <span className="flex items-center gap-2">
                  {selecionavel && (
                    <span
                      className={`w-3.5 h-3.5 rounded-full border shrink-0 ${
                        selecionada ? "border-mozz-black bg-mozz-black" : "border-black/30"
                      }`}
                    />
                  )}
                  {selecionavel
                    ? `${opcao.transportadora} ${opcao.servico} · ${textoPrazo(opcao)}`
                    : `${ehSedex(opcao) ? "SEDEX" : "PAC"}: ${textoPrazo(opcao)}${chegaEmJaneiro(opcao.prazoDias) ? " · chega em janeiro, a tempo das férias" : ""}`}
                </span>
                {/* Na pagina do produto so' o prazo; o preco do PAC e do SEDEX aparece no carrinho (06/12/2026). */}
                {selecionavel && <span>{freteGratisConquistado ? "Grátis" : formatarPreco(opcao.preco)}</span>}
              </Elemento>
            );
          })}
        </div>
      )}
      {opcoes && opcoes.length === 0 && (
        <p className="text-[13.5px] text-mozz-gray mt-2">Nenhuma opção de frete encontrada para esse CEP.</p>
      )}
    </div>
  );
}
