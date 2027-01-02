"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Elo, Mastercard, Pix as MarcaPix, Visa } from "react-svg-credit-card-payment-icons/icons/flat-rounded";
import { formatarPreco } from "@/lib/formato";

// Pagamento DENTRO do site (16/10/2026, pedido do Brunno - a suspeita era que a cliente
// desistia quando o site mandava ela pro Mercado Pago). Duas abas:
//  - Pix: gera o QR Code aqui mesmo (app/api/mercadopago/pagar) e fica perguntando a cada
//    poucos segundos se ja' caiu (app/api/mercadopago/status). Caiu -> /checkout/sucesso.
//  - Cartao: Card Payment Brick do Mercado Pago - os campos do cartao sao desenhados pelo
//    proprio Mercado Pago dentro da pagina, o numero do cartao vira um "token" la' e so' esse
//    token chega no nosso servidor (seguro/PCI, a Mozz nunca ve o cartao).
// Sem a NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY configurada na Vercel esse componente nao aparece
// e o carrinho continua so' com o botao antigo (redireciona pro Mercado Pago).
export const CHAVE_PUBLICA_MP = process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY ?? "";

const CHAVE_PIX_SALVO = "mozz_pix_em_aberto";
const URL_SDK = "https://sdk.mercadopago.com/js/v2";

type PixGerado = {
  numeroPedido: string;
  pagamentoId: string;
  qrCode: string;
  qrCodeBase64: string | null;
  expiraEm: number;
  valorTotal: number;
};

// Corpo do pedido (itens, cliente, frete, cupom, credito) montado pelo carrinho - o mesmo
// formato que o criar-preferencia ja' recebia.
export type CorpoPedido = Record<string, unknown>;

declare global {
  interface Window {
    MercadoPago?: new (chave: string, opcoes?: { locale?: string }) => {
      bricks: () => {
        create: (tipo: string, containerId: string, config: unknown) => Promise<{ unmount: () => void }>;
      };
    };
    MP_DEVICE_SESSION_ID?: string;
  }
}

// Script de seguranca do Mercado Pago (05/12/2026): cria window.MP_DEVICE_SESSION_ID (o "Device
// ID" do aparelho da cliente), que mandamos no header X-meli-session-id ao criar o pagamento.
// Sem ele o antifraude do Mercado Pago recusa muito mais cartoes ("nao passou nos controles de
// seguranca"). Recomendacao oficial: mercadopago.com.br/developers > Melhorar a aprovacao.
const URL_SEGURANCA_MP = "https://www.mercadopago.com/v2/security.js";
function carregarScriptSeguranca() {
  if (typeof window === "undefined") return;
  if (document.querySelector(`script[src="${URL_SEGURANCA_MP}"]`)) return;
  const script = document.createElement("script");
  script.src = URL_SEGURANCA_MP;
  script.async = true;
  script.setAttribute("view", "checkout");
  document.head.appendChild(script);
}

let promessaSdk: Promise<void> | null = null;
function carregarSdk(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.MercadoPago) return Promise.resolve();
  if (!promessaSdk) {
    promessaSdk = new Promise((resolver, rejeitar) => {
      const script = document.createElement("script");
      script.src = URL_SDK;
      script.async = true;
      script.onload = () => resolver();
      script.onerror = () => {
        promessaSdk = null;
        rejeitar(new Error("Não foi possível carregar o pagamento por cartão"));
      };
      document.head.appendChild(script);
    });
  }
  return promessaSdk;
}

function lerPixSalvo(valorTotal: number): PixGerado | null {
  try {
    const salvo = window.sessionStorage.getItem(CHAVE_PIX_SALVO);
    if (!salvo) return null;
    const pix = JSON.parse(salvo) as PixGerado;
    if (pix.expiraEm > Date.now() + 60_000 && Math.abs(pix.valorTotal - valorTotal) <= 1) return pix;
  } catch {
    // ignora
  }
  return null;
}

function guardarPix(pix: PixGerado | null) {
  try {
    if (pix) window.sessionStorage.setItem(CHAVE_PIX_SALVO, JSON.stringify(pix));
    else window.sessionStorage.removeItem(CHAVE_PIX_SALVO);
  } catch {
    // ignora
  }
}

function irParaResultado(pagina: "sucesso" | "pendente", numeroPedido: string, pagamentoId: string) {
  guardarPix(null);
  window.location.href = `/checkout/${pagina}?external_reference=${encodeURIComponent(
    numeroPedido
  )}&payment_id=${encodeURIComponent(pagamentoId)}`;
}

// 31/12/2026 (Brunno: "ache algum jeito para o Mercado Pago parar de recusar"): de 26 a 31/12 o
// formulario de cartao DENTRO do site teve 7 tentativas e nenhuma aprovada (6 por "alto risco" da
// analise do Mercado Pago, 1 pelo banco), com tudo o que a analise pede ja' enviado (itens,
// endereco, telefone, aparelho, 3DS). As tres clientes que foram para a pagina do Mercado Pago logo
// depois da recusa pagaram. Entao o cartao passa a ser pago direto na pagina do Mercado Pago; o
// Pix continua dentro do site. Para voltar o formulario, troque para true.
// 31/12/2026 19h27 (Brunno: "vamos voltar ao que era, o cliente pagava no site"): voltou para true
// depois de um cliente parar na pagina do Mercado Pago sem pagar. Se o cartao for recusado no
// site, o quadro de recusa continua oferecendo a pagina do Mercado Pago e o Pix.
const CARTAO_NO_SITE = true;

// 01/01/2027 (Brunno: "preciso criar urgentemente uma outra forma de pagamento com outra companhia"):
// o cartao pode ser pago na pagina da InfinitePay (lib/infinitepay.ts), a empresa que a loja ja' usa
// nas vendas por link. Enquanto estiver false, so' aparece para quem abre a sacola com
// ?pagamento=infinitepay - e' o teste do Brunno antes de abrir para as clientes. Com true, vale
// para todo mundo e o formulario de cartao do Mercado Pago deixa de aparecer.
// 01/01/2027 11h21 (Brunno: "pode ligar para todos os clientes"): ligado. No teste dele, o cartao
// foi recusado no formulario do Mercado Pago as 11h14 (12a recusa em 12 tentativas desde 26/12) e
// aprovado pela InfinitePay as 11h17, com pedido criado no Bling e no painel.
const CARTAO_PELA_INFINITEPAY = true;

// 02/01/2027: linha "Apple Pay / Google Pay" na lista de pagamento. Ligada depois que o Brunno
// conferiu no iPhone dele que o Apple Pay aparece na pagina da InfinitePay. Se ela deixar de
// oferecer, troque para false e a linha some.
const CARTEIRA_DIGITAL_CONFIRMADA = true;

export default function PagamentoNoSite({
  corpoPedido,
  valorTotal,
  valorTotalPix,
  economiaPix,
  email,
  pronto,
  parcelasMaximas,
  onPedidoCriado,
  onPagarNoMercadoPago,
  onPagarNaInfinitePay,
  redirecionando
}: {
  corpoPedido: CorpoPedido;
  valorTotal: number;
  // total pagando no Pix (ja' com os 10% de desconto, quando valem) e quanto a cliente economiza
  // em relacao ao cartao - 0 quando o Pix nao tem desconto (ex.: cupom com desconto maior)
  valorTotalPix: number;
  economiaPix: number;
  email: string;
  pronto: boolean;
  parcelasMaximas: number;
  onPedidoCriado: (numeroPedido: string) => void;
  onPagarNoMercadoPago: () => void;
  onPagarNaInfinitePay: () => void;
  redirecionando: boolean;
}) {
  const [aba, setAba] = useState<"pix" | "carteira" | "cartao">("pix");
  // cartao pela InfinitePay: para todos (constante acima) ou so' no teste (?pagamento=infinitepay)
  const [infinitepay, setInfinitepay] = useState(CARTAO_PELA_INFINITEPAY);
  useEffect(() => {
    if (CARTAO_PELA_INFINITEPAY) return;
    try {
      const naUrl = new URLSearchParams(window.location.search).get("pagamento");
      // guardado pela sacola (app/carrinho/page.tsx) quando o endereco de teste foi aberto antes
      const guardado = window.localStorage.getItem("mozz_teste_pagamento");
      if (naUrl === "infinitepay" || (naUrl !== "normal" && guardado === "infinitepay")) setInfinitepay(true);
    } catch {
      // sem acesso a' URL: segue no caminho normal
    }
  }, []);
  const [erro, setErro] = useState<string | null>(null);
  // 31/12/2026 (Brunno aprovou): cartao recusado mostra um quadro com duas saidas grandes (pagina do
  // Mercado Pago e Pix) no lugar de so' uma frase vermelha. De 26 a 31/12, 6 tentativas de cartao
  // no formulario do site e nenhuma aprovada (5 pela analise de seguranca do Mercado Pago).
  const [recusa, setRecusa] = useState<string | null>(null);

  // ---------- Pix ----------
  const [pix, setPix] = useState<PixGerado | null>(null);
  const [gerandoPix, setGerandoPix] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [agora, setAgora] = useState(Date.now());

  useEffect(() => {
    setPix(lerPixSalvo(valorTotalPix));
    // so' na entrada - se o valor mudar depois, o Pix antigo e' descartado logo abaixo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Valor do pedido mudou (cupom, credito, frete) depois de gerar o Pix -> esse QR nao vale mais
  useEffect(() => {
    if (pix && Math.abs(pix.valorTotal - valorTotalPix) > 1) {
      setPix(null);
      guardarPix(null);
    }
  }, [valorTotalPix, pix]);

  // relogio da contagem regressiva + checagem do pagamento a cada 4s
  useEffect(() => {
    if (!pix) return;
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    let parado = false;
    const checar = async () => {
      if (parado || document.visibilityState === "hidden") return;
      try {
        const r = await fetch(
          `/api/mercadopago/status?id=${encodeURIComponent(pix.pagamentoId)}&pedido=${encodeURIComponent(pix.numeroPedido)}`,
          { cache: "no-store" }
        );
        const d = await r.json();
        if (d.status === "approved") irParaResultado("sucesso", pix.numeroPedido, pix.pagamentoId);
      } catch {
        // tenta de novo na proxima rodada
      }
    };
    const consulta = setInterval(checar, 4000);
    // quando a cliente volta do app do banco pra aba do site, confere na hora
    document.addEventListener("visibilitychange", checar);
    return () => {
      parado = true;
      clearInterval(relogio);
      clearInterval(consulta);
      document.removeEventListener("visibilitychange", checar);
    };
  }, [pix]);

  const segundosRestantes = pix ? Math.max(0, Math.floor((pix.expiraEm - agora) / 1000)) : 0;
  const pixExpirado = !!pix && segundosRestantes === 0;

  async function gerarPix() {
    if (!pronto) {
      setErro("Confira seus dados e a entrega antes de pagar");
      return;
    }
    setErro(null);
    setGerandoPix(true);
    try {
      const r = await fetch("/api/mercadopago/pagar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...corpoPedido, metodo: "pix", valorEsperado: valorTotalPix })
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro ?? "Não foi possível gerar o Pix");
      const novo: PixGerado = {
        numeroPedido: d.numeroPedido,
        pagamentoId: d.pagamentoId,
        qrCode: d.qrCode,
        qrCodeBase64: d.qrCodeBase64,
        expiraEm: d.expiraEm,
        valorTotal: d.valorTotal
      };
      onPedidoCriado(novo.numeroPedido);
      setPix(novo);
      guardarPix(novo);
      setAgora(Date.now());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível gerar o Pix");
    } finally {
      setGerandoPix(false);
    }
  }

  async function copiarCodigo() {
    if (!pix) return;
    try {
      await navigator.clipboard.writeText(pix.qrCode);
    } catch {
      // navegador sem clipboard API - seleciona o texto pra copiar na mao
      const campo = document.getElementById("pix-copia-cola") as HTMLTextAreaElement | null;
      campo?.select();
      document.execCommand?.("copy");
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  }

  // ---------- Cartao ----------
  const [carregandoCartao, setCarregandoCartao] = useState(false);
  const controleBrick = useRef<{ unmount: () => void } | null>(null);
  // refs pra o callback do brick (criado uma vez por valor) sempre usar os dados atuais
  const corpoRef = useRef(corpoPedido);
  corpoRef.current = corpoPedido;
  const callbackRef = useRef(onPedidoCriado);
  callbackRef.current = onPedidoCriado;
  // Confirmacao pelo banco (3DS, 06/12/2026): quando o Mercado Pago pede, a janela do banco
  // aparece aqui (Status Screen Brick) no lugar do formulario do cartao.
  const [desafio, setDesafio] = useState<{
    numeroPedido: string;
    pagamentoId: string;
    urlBanco: string;
    creq: string;
  } | null>(null);
  const [erroBanco, setErroBanco] = useState<string | null>(null);

  useEffect(() => {
    carregarScriptSeguranca();
  }, []);

  useEffect(() => {
    if (!CARTAO_NO_SITE || infinitepay || aba !== "cartao" || !pronto || valorTotal <= 0 || desafio) return;
    let cancelado = false;
    setCarregandoCartao(true);
    setErro(null);

    carregarSdk()
      .then(async () => {
        if (cancelado || !window.MercadoPago) return;
        const mp = new window.MercadoPago(CHAVE_PUBLICA_MP, { locale: "pt-BR" });
        controleBrick.current?.unmount();
        const brick = await mp.bricks().create("cardPayment", "mozz-cartao-brick", {
          initialization: { amount: valorTotal, payer: { email } },
          customization: {
            paymentMethods: { minInstallments: 1, maxInstallments: parcelasMaximas },
            visual: {
              style: {
                theme: "default",
                customVariables: {
                  baseColor: "#111111",
                  borderRadiusSmall: "0px",
                  borderRadiusMedium: "0px",
                  borderRadiusLarge: "0px",
                  borderRadiusFull: "0px"
                }
              }
            }
          },
          callbacks: {
            onReady: () => setCarregandoCartao(false),
            onError: (e: unknown) => {
              console.error("Brick cartao:", e);
              setCarregandoCartao(false);
            },
            onSubmit: async (dados: {
              token: string;
              issuer_id?: string;
              payment_method_id: string;
              installments: number;
              payer?: { identification?: { type?: string; number?: string } };
            }) => {
              setErro(null);
              setErroBanco(null);
              setRecusa(null);
              try {
                const r = await fetch("/api/mercadopago/pagar", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    ...corpoRef.current,
                    metodo: "cartao",
                    valorEsperado: valorTotal,
                    sessaoDispositivo: window.MP_DEVICE_SESSION_ID,
                    cartao: {
                      token: dados.token,
                      paymentMethodId: dados.payment_method_id,
                      issuerId: dados.issuer_id,
                      parcelas: dados.installments,
                      identificacao: dados.payer?.identification
                        ? { tipo: dados.payer.identification.type, numero: dados.payer.identification.number }
                        : undefined
                    }
                  })
                });
                const d = await r.json();
                if (!r.ok) throw new Error(d.erro ?? "Não foi possível processar o pagamento");
                callbackRef.current(d.numeroPedido);
                if (d.desafio3ds?.urlBanco && d.desafio3ds?.creq && d.pagamentoId) {
                  setDesafio({
                    numeroPedido: d.numeroPedido,
                    pagamentoId: String(d.pagamentoId),
                    urlBanco: d.desafio3ds.urlBanco,
                    creq: d.desafio3ds.creq
                  });
                  return;
                }
                if (d.status === "approved") {
                  irParaResultado("sucesso", d.numeroPedido, d.pagamentoId);
                } else if (d.status === "in_process" || d.status === "pending" || d.status === "authorized") {
                  irParaResultado("pendente", d.numeroPedido, d.pagamentoId);
                } else {
                  setRecusa(d.mensagem ?? "O pagamento não foi aprovado.");
                }
              } catch (e) {
                setErro(e instanceof Error ? e.message : "Não foi possível processar o pagamento");
              }
            }
          }
        });
        // a cliente trocou de aba (ou o valor mudou) enquanto o formulario carregava
        if (cancelado) brick.unmount();
        else controleBrick.current = brick;
      })
      .catch((e) => {
        if (!cancelado) {
          setErro(e instanceof Error ? e.message : "Não foi possível carregar o pagamento por cartão");
          setCarregandoCartao(false);
        }
      });

    return () => {
      cancelado = true;
      // a janela do banco pode ter tirado o formulario da tela antes - nao deixa quebrar
      try {
        controleBrick.current?.unmount();
      } catch {
        // ja' desmontado
      }
      controleBrick.current = null;
    };
    // recria o formulario quando o valor muda (parcelas dependem do valor)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba, pronto, valorTotal, email, parcelasMaximas, desafio, infinitepay]);

  // Janela do banco (3DS): o Mercado Pago rejeita se ela nao abrir em ~30s, entao cria na hora.
  // Enquanto a cliente confirma no banco, pergunta o status a cada 3s e segue sozinho.
  useEffect(() => {
    if (!desafio) return;
    let parado = false;
    let tela: { unmount: () => void } | null = null;
    const falhou = () => {
      if (parado) return;
      setRecusa("O pagamento não foi aprovado pelo banco.");
      setDesafio(null);
    };
    carregarSdk()
      .then(async () => {
        if (parado || !window.MercadoPago) return;
        const mp = new window.MercadoPago(CHAVE_PUBLICA_MP, { locale: "pt-BR" });
        tela = await mp.bricks().create("statusScreen", "mozz-3ds-brick", {
          initialization: {
            paymentId: desafio.pagamentoId,
            additionalInfo: { externalResourceURL: desafio.urlBanco, creq: desafio.creq }
          },
          callbacks: {
            onReady: () => undefined,
            onError: (e: unknown) => console.error("Brick 3DS:", e)
          }
        });
        if (parado) tela.unmount();
      })
      .catch((e) => {
        console.error("Brick 3DS:", e);
        falhou();
      });
    const checar = async () => {
      if (parado) return;
      try {
        const r = await fetch(
          `/api/mercadopago/status?id=${encodeURIComponent(desafio.pagamentoId)}&pedido=${encodeURIComponent(desafio.numeroPedido)}`,
          { cache: "no-store" }
        );
        const d = await r.json();
        if (d.status === "approved") irParaResultado("sucesso", desafio.numeroPedido, desafio.pagamentoId);
        else if (d.status === "in_process" || d.status === "authorized")
          irParaResultado("pendente", desafio.numeroPedido, desafio.pagamentoId);
        else if (d.status === "rejected" || d.status === "cancelled") falhou();
      } catch {
        // tenta de novo na proxima rodada
      }
    };
    const consulta = setInterval(checar, 3000);
    return () => {
      parado = true;
      clearInterval(consulta);
      try {
        tela?.unmount();
      } catch {
        // ja' desmontado
      }
    };
  }, [desafio]);

  function escolherAba(opcao: "pix" | "carteira" | "cartao") {
    if (opcao === aba) return;
    setErro(null);
    setErroBanco(null);
    setRecusa(null);
    setDesafio(null);
    setAba(opcao);
  }

  const minutos = String(Math.floor(segundosRestantes / 60)).padStart(2, "0");
  const segundos = String(segundosRestantes % 60).padStart(2, "0");

  return (
    <div>
      {/* 02/01/2027 (Brunno: "algo mais proximo a isso", com a foto de outra loja): as formas de
          pagamento viram uma lista com a carteira digital em linha propria. Carteira e cartao levam
          para a mesma pagina da InfinitePay - e' la' que o botao do Apple Pay / Google Pay aparece e
          que as parcelas sao escolhidas (a InfinitePay nao aceita receber a parcela pronta). */}
      <div className="border border-black/20 divide-y divide-black/15 mb-4" role="radiogroup" aria-label="Forma de pagamento">
        <OpcaoPagamento
          titulo={economiaPix > 0 ? "Pix · 10% OFF" : "Pix"}
          selos={<MarcaPix width={29} height={19} role="img" aria-label="Pix" />}
          escolhida={aba === "pix"}
          onEscolher={() => escolherAba("pix")}
        >
            {aba === "pix" && (
              <div>
                {!pix || pixExpirado ? (
                  <>
                    {pixExpirado && (
                      <p className="text-[13.5px] text-mozz-gray mb-2">Esse Pix expirou. Gere um novo para pagar.</p>
                    )}
                    <button
                      onClick={gerarPix}
                      disabled={gerandoPix}
                      className="w-full text-[14.5px] py-3 bg-mozz-black text-white disabled:opacity-60"
                    >
                      {gerandoPix ? "Gerando o Pix..." : `Gerar Pix de ${formatarPreco(valorTotalPix)}`}
                    </button>
                    {economiaPix > 0 && (
                      <p className="text-[13.5px] text-green-700 text-center mt-2">
                        Você economiza {formatarPreco(economiaPix)} pagando com Pix
                      </p>
                    )}
                    <p className="text-[12.5px] text-mozz-gray text-center mt-2">
                      Aprovação na hora. O QR Code aparece aqui mesmo.
                    </p>
                  </>
                ) : (
                  <div className="text-center">
                    <p className="text-[14.5px]">
                      Pague {formatarPreco(pix.valorTotal)} com Pix
                    </p>
                    <p className="text-[13px] text-mozz-gray mb-3">
                      Expira em {minutos}:{segundos}
                    </p>
                    {pix.qrCodeBase64 && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`data:image/png;base64,${pix.qrCodeBase64}`}
                        alt="QR Code do Pix"
                        className="w-52 h-52 mx-auto border border-black/10"
                      />
                    )}
                    <p className="text-[13px] text-mozz-gray mt-3 mb-2">
                      No celular? Copie o código e cole no app do seu banco, em Pix Copia e Cola.
                    </p>
                    <textarea
                      id="pix-copia-cola"
                      readOnly
                      value={pix.qrCode}
                      rows={2}
                      className="w-full text-[12px] border border-black/15 p-2 resize-none text-mozz-gray"
                    />
                    <button onClick={copiarCodigo} className="w-full text-[14.5px] py-3 mt-1 bg-mozz-black text-white">
                      {copiado ? "Código copiado ✓" : "Copiar código Pix"}
                    </button>
                    <p className="text-[13px] text-mozz-gray mt-3">
                      Aguardando o pagamento… assim que cair, esta página confirma o pedido sozinha.
                    </p>
                  </div>
                )}
              </div>
            )}
        </OpcaoPagamento>

        {infinitepay && CARTEIRA_DIGITAL_CONFIRMADA && (
          <OpcaoPagamento
            titulo="Apple Pay / Google Pay"
            escolhida={aba === "carteira"}
            onEscolher={() => escolherAba("carteira")}
          >
            <p className="text-[13.5px] text-mozz-gray">
              Pague com o cartão salvo no seu celular, sem digitar o número. O botão aparece na página segura da
              InfinitePay, em aparelhos com Apple Pay ou Google Pay.
            </p>
            <button
              onClick={onPagarNaInfinitePay}
              disabled={redirecionando || !pronto}
              className="w-full text-[15px] font-semibold py-3.5 mt-4 bg-mozz-black text-white disabled:opacity-60"
            >
              {redirecionando ? "Abrindo a página de pagamento..." : "Continuar para o pagamento"}
            </button>
          </OpcaoPagamento>
        )}

        <OpcaoPagamento
          titulo="Cartão de crédito"
          selos={
            <>
              <Visa width={29} height={19} role="img" aria-label="Visa" />
              <Mastercard width={29} height={19} role="img" aria-label="Mastercard" />
              <Elo width={29} height={19} role="img" aria-label="Elo" />
            </>
          }
          escolhida={aba === "cartao"}
          onEscolher={() => escolherAba("cartao")}
        >
          {infinitepay && (
            <div>
              <p className="text-[13.5px] text-mozz-gray">
                À vista ou em até 12x, com juros. Você escolhe as parcelas na página segura da InfinitePay e vê o valor
                final antes de confirmar.
              </p>
              <button
                onClick={onPagarNaInfinitePay}
                disabled={redirecionando || !pronto}
                className="w-full text-[15px] font-semibold py-3.5 mt-4 bg-mozz-black text-white disabled:opacity-60"
              >
                {redirecionando ? "Abrindo a página de pagamento..." : "Pagar com cartão"}
              </button>
              <p className="text-[12.5px] text-mozz-gray text-center mt-2">
                A Mozz não tem acesso aos dados do seu cartão.
              </p>
            </div>
          )}

            {aba === "cartao" && !infinitepay && !CARTAO_NO_SITE && (
              <div>
                <p className="text-[14.5px] font-semibold">O cartão é pago na página segura do Mercado Pago.</p>
                <p className="text-[13.5px] text-mozz-gray mt-1">Você escolhe as parcelas lá e volta para o site ao terminar.</p>
                <button
                  onClick={onPagarNoMercadoPago}
                  disabled={redirecionando}
                  className="w-full text-[15px] font-semibold py-3.5 mt-4 bg-mozz-black text-white disabled:opacity-60"
                >
                  {redirecionando ? "Abrindo o Mercado Pago..." : "Pagar com cartão no Mercado Pago"}
                </button>
                <p className="text-[12.5px] text-mozz-gray text-center mt-2">A Mozz não tem acesso aos dados do seu cartão.</p>
              </div>
            )}

            {aba === "cartao" && !infinitepay && CARTAO_NO_SITE && (
              <div>
                {desafio ? (
                  <>
                    <p className="text-[14.5px] font-semibold">Seu banco pediu uma confirmação.</p>
                    <p className="text-[13.5px] text-mozz-gray mb-3">Siga as instruções abaixo para aprovar a compra.</p>
                    <div id="mozz-3ds-brick" />
                  </>
                ) : (
                  <>
                    {carregandoCartao && <p className="text-[13.5px] text-mozz-gray py-6 text-center">Carregando…</p>}
                    <div id="mozz-cartao-brick" />
                    <p className="text-[12.5px] text-mozz-gray text-center mt-1">
                      Pagamento processado com segurança pelo Mercado Pago. A Mozz não tem acesso aos dados do seu cartão.
                    </p>
                  </>
                )}
              </div>
            )}
        </OpcaoPagamento>
      </div>

      {recusa && aba === "cartao" && (
        <div className="mt-4 border border-black/15 bg-mozz-stone p-4">
          <p className="text-[14.5px] font-semibold leading-snug">
            {/análise de segurança/i.test(recusa) ? "O cartão não passou na análise de segurança do Mercado Pago." : recusa}
          </p>
          <p className="text-[13.5px] text-mozz-gray mt-1">
            {/análise de segurança/i.test(recusa) ? "Isso acontece e não é um problema com você. Escolha outra forma:" : "Você também pode pagar de outra forma:"}
          </p>
          <button
            onClick={onPagarNoMercadoPago}
            disabled={redirecionando}
            className="w-full text-[14.5px] py-3 mt-3 bg-mozz-black text-white disabled:opacity-60"
          >
            {redirecionando ? "Abrindo o Mercado Pago..." : "Pagar pela página do Mercado Pago"}
          </button>
          <button
            onClick={() => {
              setErro(null);
              setErroBanco(null);
              setRecusa(null);
              setDesafio(null);
              setAba("pix");
            }}
            className="w-full text-[14.5px] py-3 mt-2 border border-mozz-black text-mozz-black"
          >
            Pagar com Pix
          </button>
          <p className="text-[13px] text-mozz-gray mt-3 text-center">
            Ou{" "}
            <a
              href={`https://wa.me/5542988351888?text=${encodeURIComponent("Oi! Meu cartão foi recusado no site da Mozz e quero ajuda para finalizar a compra.")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2"
            >
              fale com a loja no WhatsApp
            </a>
            .
          </p>
        </div>
      )}

      {erro && <p className="text-[13.5px] text-red-600 mt-3">{erro}</p>}
      {erroBanco && !erro && <p className="text-[13.5px] text-red-600 mt-3">{erroBanco}</p>}

      {/* 01/01/2027, 19h (Brunno): sem este atalho enquanto o cartao e' pela InfinitePay. */}
      {!CARTAO_PELA_INFINITEPAY && !recusa && (CARTAO_NO_SITE || aba !== "cartao") && (
        <button
          onClick={onPagarNoMercadoPago}
          disabled={redirecionando}
          className="block mx-auto text-[12.5px] underline text-mozz-gray mt-5 disabled:opacity-60"
        >
          {redirecionando ? "Abrindo o Mercado Pago..." : "Prefiro pagar pelo site do Mercado Pago"}
        </button>
      )}
    </div>
  );
}

// Uma linha da lista de formas de pagamento: bolinha, nome e, quando escolhida, o conteudo embaixo.
function OpcaoPagamento({
  titulo,
  selos,
  escolhida,
  onEscolher,
  children
}: {
  titulo: string;
  selos?: ReactNode;
  escolhida: boolean;
  onEscolher: () => void;
  children: ReactNode;
}) {
  return (
    <div>
      <button
        type="button"
        role="radio"
        aria-checked={escolhida}
        onClick={onEscolher}
        className="w-full flex items-center gap-3 px-4 py-4 text-left"
      >
        <span
          className={`w-[18px] h-[18px] shrink-0 rounded-full ${escolhida ? "border-[5px] border-mozz-black" : "border border-black/30"}`}
        />
        <span className={`text-[15px] flex-1 whitespace-nowrap ${escolhida ? "font-semibold" : ""}`}>{titulo}</span>
        {selos && <span className="flex items-center gap-1 shrink-0">{selos}</span>}
      </button>
      {escolhida && <div className="px-4 pt-1 pb-5">{children}</div>}
    </div>
  );
}
