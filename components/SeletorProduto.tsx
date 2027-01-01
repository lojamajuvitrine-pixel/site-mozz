"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { PecaParecida, Produto } from "@/lib/produtos";
import { MARCA_RELOGIOS, coresDoProduto, estoqueDaVariante, produtoNaCor, tamanhosDisponiveisDoColor } from "@/lib/produtos";
import { calcularDescontoPix, entraNoDescontoPix, formatarParcelamento, formatarPreco, parcelasMaximasProduto, PERCENTUAL_DESCONTO_PIX } from "@/lib/formato";
import { useCart } from "@/lib/cart-context";
import { corAproximada } from "@/lib/cor";
import { nomeDaCorParaExibir } from "@/lib/coresFiltro";
import CalculoFrete from "@/components/CalculoFrete";
import AvisoEstoque from "@/components/AvisoEstoque";
import { GarantiasCompra, LinhaFinalConfianca } from "@/components/LinhasConfianca";
import { campanhaSiteInteiroAtiva, foxton60Ativa, FRETE_PAC_CAMPANHA, percentualDaMarca } from "@/lib/relampago";
import { rastrearVisualizarProduto } from "@/lib/tracking";
import { LEVE3_MINIMO, LEVE3_PERCENTUAL, participaLeve3 } from "@/lib/leve3Reserva";
import { mensagemNatal } from "@/lib/natal";
import { limiarFreteGratis } from "@/lib/campanha";
import { freteGratisSuspensoNaBlack } from "@/lib/blackFridayDatas";
import { useFavoritos } from "@/lib/favoritos-context";
import SeletorTamanhoMobile from "@/components/SeletorTamanhoMobile";

function IconeLupa() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="15" height="15">
      <circle cx="11" cy="11" r="6" />
      <line x1="20" y1="20" x2="15.5" y2="15.5" strokeLinecap="round" />
    </svg>
  );
}

function IconeSeta({ direcao }: { direcao: "esquerda" | "direita" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" width="16" height="16">
      <path
        d={direcao === "esquerda" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Aviso quando a cliente tenta colocar mais unidades do que tem em estoque (07/11/2026, pedido do
// Brunno) - o carrinho nao deixa passar do estoque (ver adicionar em lib/cart-context.tsx).
function textoLimiteEstoque(quantidade: number): string {
  return quantidade === 1
    ? "Só temos 1 unidade desse tamanho, e ela já está na sua sacola."
    : `Só temos ${quantidade} unidades desse tamanho, e elas já estão na sua sacola.`;
}

const NUMERO_WHATSAPP_LOJA = "5542988351888";
const VERDE_PIX = "#17663a";

function IconeWhatsappBarra() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" width="22" height="22" aria-hidden>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.39 1.26 4.81L2 22l5.42-1.42a9.9 9.9 0 0 0 4.62 1.15h.01c5.46 0 9.9-4.45 9.9-9.91C21.95 6.45 17.5 2 12.04 2zm5.8 14.03c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.12.11-1.8-.11-.42-.13-.95-.31-1.64-.6-2.88-1.24-4.76-4.14-4.9-4.33-.14-.19-1.17-1.56-1.17-2.97 0-1.41.74-2.1 1-2.39.26-.29.58-.36.77-.36.19 0 .39 0 .55.01.18.01.42-.07.65.5.24.58.81 2 .88 2.14.07.14.12.31.02.5-.1.19-.15.31-.29.48-.14.17-.3.37-.43.5-.14.14-.29.29-.13.57.17.29.75 1.24 1.6 2.01 1.1 1 2.03 1.31 2.32 1.46.29.14.46.12.63-.07.17-.19.72-.84.92-1.13.19-.29.38-.24.64-.14.26.1 1.65.78 1.93.92.29.14.48.22.55.34.07.12.07.68-.17 1.36z" />
    </svg>
  );
}

function IconeCoracao({ cheio }: { cheio: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill={cheio ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" width="20" height="20" aria-hidden>
      <path d="M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z" strokeLinejoin="round" />
    </svg>
  );
}

export default function SeletorProduto({
  produto,
  parecidas = [],
  cidadesAtendidas = null
}: {
  produto: Produto;
  parecidas?: PecaParecida[];
  // 30/12/2026: "N cidades atendidas em M estados" (lib/cidadesAtendidas.ts); null = nao mostra
  cidadesAtendidas?: { cidades: number; estados: number } | null;
}) {
  const cores = coresDoProduto(produto);
  const [corIndex, setCorIndex] = useState(0);
  const corAtual = cores[corIndex];
  // 30/12/2026: a linha da troca gratis so' faz sentido quando ha' tamanho para escolher
  // (acessorio e relogio vem com "Único")
  const temEscolhaDeTamanho =
    produto.marca !== MARCA_RELOGIOS && corAtual.tamanhos.some((t) => !["Único", "Unico", "U", "UN"].includes(t));
  // preco por cor (19/12/2026): o preco mostrado e' o da cor escolhida
  const naCor = produtoNaCor(produto, corAtual.cor);
  const disponiveisAtual = tamanhosDisponiveisDoColor(corAtual);
  // comeca no primeiro tamanho que ainda tem estoque - so' cai pro primeiro tamanho
  // qualquer (que vai aparecer esgotado) se a cor inteira estiver sem nenhum tamanho.
  const [tamanho, setTamanho] = useState(disponiveisAtual[0] ?? corAtual.tamanhos[0]);
  // 17/12/2026 (Brunno): nenhum tamanho vem marcado sozinho - a peca entrava na sacola no primeiro
  // tamanho sem a cliente escolher, o que gera troca. So' ja' vem escolhido quando existe um unico
  // tamanho com estoque. "tamanho" continua guardando o primeiro disponivel so' para as contas.
  const [tamanhoEscolhido, setTamanhoEscolhido] = useState(disponiveisAtual.length === 1);
  const [pedirTamanho, setPedirTamanho] = useState(false);
  // Celular: folha de tamanhos que sobe de baixo, foto em tela cheia e link da tabela de medidas.
  const [folhaAberta, setFolhaAberta] = useState(false);
  const [telaCheia, setTelaCheia] = useState(false);
  const [temTabelaMedidas, setTemTabelaMedidas] = useState(false);
  const areaTelaCheiaRef = useRef<HTMLDivElement>(null);
  const { ehFavorito, alternarFavorito } = useFavoritos();
  const favoritado = ehFavorito(produto.id);
  // 16/12/2026 (Brunno): tamanho esgotado que a cliente tocou - mostra "parecidas no seu tamanho"
  // ali mesmo, em vez de ela ir embora. null = nao tocou em nenhum esgotado.
  const [tamanhoDesejado, setTamanhoDesejado] = useState<string | null>(null);
  const parecidasNoTamanho = tamanhoDesejado ? parecidas.filter((p) => p.tamanhos.includes(tamanhoDesejado)).slice(0, 4) : [];
  // Guarda QUAL combinacao (cor + tamanho) acabou de ir pra sacola - o aviso "Adicionado" + o
  // botao "Ver sacola e finalizar" ficam na tela ate' a cliente mudar de cor/tamanho (antes
  // sumiam em 1,5s e a cliente ficava sem saber como chegar no carrinho - 17/10/2026, pedido do
  // Brunno depois de 189 "adicionar ao carrinho" no Meta e quase nenhum carrinho aberto).
  const [ultimoAdicionado, setUltimoAdicionado] = useState<string | null>(null);
  const [confirmacaoTamanho, setConfirmacaoTamanho] = useState<string | null>(null);
  const { adicionar, itens } = useCart();
  const tamanhosRef = useRef<HTMLParagraphElement>(null);
  const tamanhoEstaDisponivel = disponiveisAtual.includes(tamanho);
  const chaveAtual = `${corAtual.cor}|${tamanho}`;
  const adicionado = ultimoAdicionado === chaveAtual;
  const qtdNaSacola = itens.reduce((soma, i) => soma + i.quantidade, 0);
  // Guarda QUAL combinacao (cor + tamanho) bateu no limite do estoque - o aviso fica ate' a cliente
  // mudar de cor/tamanho, igual ao "Adicionado" acima.
  const [limiteAtingido, setLimiteAtingido] = useState<string | null>(null);
  const estoqueDoTamanho = estoqueDaVariante(produto, corAtual.cor, tamanho);
  const avisoLimite =
    limiteAtingido === chaveAtual && estoqueDoTamanho !== null && estoqueDoTamanho > 0
      ? textoLimiteEstoque(estoqueDoTamanho)
      : null;

  // Dispara ViewContent/view_item UMA vez, quando a pagina desse produto abre - ver
  // lib/tracking.ts. So' depende do produto.id (nao da cor/tamanho escolhido), pra nao
  // disparar de novo so' porque o cliente trocou de cor na mesma pagina.
  useEffect(() => {
    rastrearVisualizarProduto({
      id: produto.id,
      nome: produto.nome,
      marca: produto.marca,
      preco: produto.preco,
      quantidade: 1
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produto.id]);

  // Limite do frete gratis (configuravel em /admin/produtos, ver lib/configLoja.ts) - buscado
  // aqui so' pra mostrar o aviso (ver AvisoFreteGratis abaixo); null enquanto carrega, nesse
  // meio-tempo o aviso simplesmente nao aparece ainda (a pagina nunca trava por causa disso,
  // mesmo padrao ja' usado no carrinho - ver app/carrinho/page.tsx).
  const [freteGratisAcimaDe, setFreteGratisAcimaDe] = useState<number | null>(null);
  const limiarSelo = limiarFreteGratis(freteGratisAcimaDe, !!produto.outlet);
  const textoSeloFrete = freteGratisSuspensoNaBlack()
    ? "Frete R$ 20 para todo o Brasil"
    : limiarSelo === 0
      ? "Frete grátis para todo o Brasil"
      : limiarSelo !== null
      ? `Frete grátis acima de ${formatarPreco(limiarSelo)}`
      : "Enviamos para todo o Brasil";
  const parcelasSelo = parcelasMaximasProduto(naCor);
  // 31/12/2026: terceira garantia abaixo dos botoes (GarantiasCompra). Na campanha de site inteiro,
  // PAC fixo; fora dela, o frete normal. 01/01/2027 (Brunno): sem a data de postagem.
  const linhaFrete = campanhaSiteInteiroAtiva() ? `PAC R$ ${FRETE_PAC_CAMPANHA} para todo o Brasil` : textoSeloFrete;
  useEffect(() => {
    setTemTabelaMedidas(!!document.getElementById("tabela-de-medidas"));
  }, []);
  // Foto em tela cheia: trava a rolagem da pagina e comeca com a foto centralizada.
  useEffect(() => {
    if (!telaCheia) return;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const area = areaTelaCheiaRef.current;
    if (area) area.scrollLeft = (area.scrollWidth - area.clientWidth) / 2;
    return () => {
      document.body.style.overflow = antes;
    };
  }, [telaCheia]);
  useEffect(() => {
    fetch("/api/config-loja")
      .then((r) => r.json())
      .then((config) => setFreteGratisAcimaDe(config?.freteGratisAcimaDe ?? null))
      .catch(() => {});
  }, []);

  // Carrossel: a cor selecionada pode ter mais de uma foto (o Bling deixa cadastrar varias
  // fotos da mesma peca/cor) - fotoIndex controla qual delas esta em exibicao.
  const [fotoIndex, setFotoIndex] = useState(0);
  const fotoAtual = corAtual.imagens[fotoIndex] ?? null;

  // Zoom com lupa: um CLIQUE na foto ativa (clica de novo, ou tira o mouse de cima, desativa)
  // e o zoom acompanha a posicao do cursor enquanto ativo - so' funciona com mouse (desktop),
  // em touch o toque normal continua indo pra galeria/swipe. Antes o zoom ativava so' de
  // passar o mouse por cima (hover), o que incluia sem querer passar por cima das setinhas de
  // trocar foto (bug reportado pelo Brunno em 26/09/2026 - "quando vou clicar na flecha ativa
  // o zoom"); agora precisa de um clique de verdade na foto, e as setinhas tem seu proprio
  // clique isolado (stopPropagation) pra nao mexer no zoom.
  const [zoomAtivo, setZoomAtivo] = useState(false);
  const [origemZoom, setOrigemZoom] = useState({ x: 50, y: 50 });

  // Troquei mouse-events por pointer-events aqui: alguns celulares disparam um mouseenter
  // "fantasma" ao tocar na tela, o que ativava o zoom bem na hora que o cliente tentava
  // arrastar o dedo pra trocar de foto (bug reportado pelo Brunno em 24/08/2026 - "quando
  // passo o dedo pra rolar a foto ele acaba dando zoom"). PointerEvent tem `pointerType`, que
  // diz com certeza se veio do mouse ou do dedo - so' reage a clique/saida quando for mouse.
  function aoClicarNaFoto(evento: React.MouseEvent<HTMLDivElement>) {
    if (!fotoAtual) return;
    // No celular o toque abre a foto em tela cheia (da' pra arrastar e ver o detalhe); a lupa que
    // segue o cursor continua so' no computador.
    if (window.matchMedia("(max-width: 767px)").matches) {
      setTelaCheia(true);
      return;
    }
    setZoomAtivo((atual) => !atual);
  }

  function aoSairPonteiro(evento: React.PointerEvent<HTMLDivElement>) {
    if (evento.pointerType === "mouse") setZoomAtivo(false);
  }

  function moverPonteiroNaFoto(evento: React.PointerEvent<HTMLDivElement>) {
    if (evento.pointerType !== "mouse") return;
    const retangulo = evento.currentTarget.getBoundingClientRect();
    const x = ((evento.clientX - retangulo.left) / retangulo.width) * 100;
    const y = ((evento.clientY - retangulo.top) / retangulo.height) * 100;
    setOrigemZoom({ x, y });
  }

  function selecionarCor(index: number) {
    setTamanhoDesejado(null);
    setCorIndex(index);
    const disponiveisDaCor = tamanhosDisponiveisDoColor(cores[index]);
    setTamanho(disponiveisDaCor[0] ?? cores[index].tamanhos[0]);
    setTamanhoEscolhido(disponiveisDaCor.length === 1);
    setPedirTamanho(false);
    setFotoIndex(0);
  }

  function adicionarAoCarrinho() {
    if (!tamanhoEscolhido) {
      setPedirTamanho(true);
      irParaTamanhos();
      return;
    }
    if (!adicionar(produto, corAtual.cor, tamanho)) {
      setUltimoAdicionado(null);
      setLimiteAtingido(chaveAtual);
      return;
    }
    setLimiteAtingido(null);
    setUltimoAdicionado(chaveAtual);
    // no celular, abre a folha ja' na confirmacao ("Peça na sua sacola" + "Finalizar compra")
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
      setConfirmacaoTamanho(tamanho);
      setFolhaAberta(true);
    }
  }

  function irParaTamanhos() {
    tamanhosRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function verTabelaDeMedidas() {
    setFolhaAberta(false);
    window.dispatchEvent(new CustomEvent("mozz:abrir-secao", { detail: "tabela-de-medidas" }));
  }

  function linkWhatsapp(tamanhoDaMensagem: string | null) {
    return `https://wa.me/${NUMERO_WHATSAPP_LOJA}?text=${encodeURIComponent(
      `Oi! Quero comprar esta peça pelo WhatsApp: ${produto.nome} (${produto.marca})` +
        (cores.length > 1 ? `, cor ${nomeDaCorParaExibir(corAtual.cor, produto.marca)}` : "") +
        (tamanhoDaMensagem ? `, tamanho ${tamanhoDaMensagem}` : "") +
        `. https://lojamozz.com.br/produto/${produto.id}`
    )}`;
  }
  const tamanhoParaWhatsapp = tamanhoDesejado ?? (tamanhoEscolhido ? tamanho : null);
  const precoPix = entraNoDescontoPix(naCor) ? formatarPreco(naCor.preco - calcularDescontoPix(naCor.preco)) : null;

  function fotoAnterior() {
    setFotoIndex((i) => (i === 0 ? corAtual.imagens.length - 1 : i - 1));
  }

  function proximaFoto() {
    setFotoIndex((i) => (i === corAtual.imagens.length - 1 ? 0 : i + 1));
  }

  // Swipe no celular: arrastar o dedo na foto troca pra anterior/proxima, sem precisar acertar
  // as setinhas pequenas - distancia minima de 40px pra nao confundir com um toque sem querer.
  const LIMIAR_SWIPE = 40;
  const inicioToqueX = useRef<number | null>(null);

  function aoTocarNaFoto(e: React.TouchEvent) {
    inicioToqueX.current = e.touches[0].clientX;
    setZoomAtivo(false); // segurança extra: garante que nenhum toque comece com zoom ligado
  }

  function aoSoltarToqueNaFoto(e: React.TouchEvent) {
    if (inicioToqueX.current === null || corAtual.imagens.length <= 1) return;
    const delta = e.changedTouches[0].clientX - inicioToqueX.current;
    inicioToqueX.current = null;
    if (Math.abs(delta) < LIMIAR_SWIPE) return;
    if (delta < 0) proximaFoto();
    else fotoAnterior();
  }

  return (
    <section className="pb-8 md:pt-8 grid md:grid-cols-2 gap-5 md:gap-10">
      <div>
        <div
          className={`relative -mx-6 md:mx-0 aspect-[4/5] md:aspect-[3/4] bg-mozz-stone flex items-center justify-center overflow-hidden touch-pan-y ${
            fotoAtual ? (zoomAtivo ? "cursor-zoom-out" : "cursor-zoom-in") : ""
          }`}
          onClick={aoClicarNaFoto}
          onPointerLeave={aoSairPonteiro}
          onPointerMove={moverPonteiroNaFoto}
          onTouchStart={aoTocarNaFoto}
          onTouchEnd={aoSoltarToqueNaFoto}
        >
          {fotoAtual ? (
            <>
              <Image
                key={fotoAtual}
                src={fotoAtual}
                alt={`${produto.marca} ${produto.nome} - ${nomeDaCorParaExibir(corAtual.cor, produto.marca)}`}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                // foto grande da pagina do produto - qualidade alta, e' onde o cliente olha o
                // detalhe da peca de perto. O card pequeno do mosaico usa qualidade mais baixa
                // (ver ProductCard.tsx) pra carregar rapido.
                quality={90}
                className="object-cover transition-transform duration-150 ease-out"
                style={{
                  transform: zoomAtivo ? "scale(2)" : "scale(1)",
                  transformOrigin: `${origemZoom.x}% ${origemZoom.y}%`
                }}
                priority
              />
              <span className="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-white/90 text-mozz-black hidden md:flex items-center justify-center pointer-events-none">
                <IconeLupa />
              </span>

              {corAtual.imagens.length > 1 && (
                <>
                  <button
                    onClick={(evento) => {
                      // stopPropagation: sem isso, o clique tambem borbulhava pro container
                      // e ligava/desligava o zoom junto com trocar de foto (o bug reportado).
                      evento.stopPropagation();
                      fotoAnterior();
                    }}
                    aria-label="Foto anterior"
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-mozz-black hidden md:flex items-center justify-center hover:bg-white"
                  >
                    <IconeSeta direcao="esquerda" />
                  </button>
                  <button
                    onClick={(evento) => {
                      evento.stopPropagation();
                      proximaFoto();
                    }}
                    aria-label="Proxima foto"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-mozz-black hidden md:flex items-center justify-center hover:bg-white"
                  >
                    <IconeSeta direcao="direita" />
                  </button>
                  <span className="absolute top-3 right-3 text-[12.5px] bg-black/60 text-white px-2 py-0.5 rounded-full pointer-events-none hidden md:inline">
                    {fotoIndex + 1}/{corAtual.imagens.length}
                  </span>
                  {/* celular: bolinhas no lugar das miniaturas e das setas (a foto troca arrastando o dedo) */}
                  <span className="md:hidden absolute bottom-3 inset-x-0 flex justify-center gap-1.5 pointer-events-none" aria-hidden>
                    {corAtual.imagens.map((imagem, i) => (
                      <span
                        key={imagem}
                        className={`w-[7px] h-[7px] rounded-full ${i === fotoIndex ? "bg-mozz-black" : "bg-white/90"}`}
                      />
                    ))}
                  </span>
                </>
              )}
              <button
                onClick={(evento) => {
                  evento.stopPropagation();
                  alternarFavorito(produto.id);
                }}
                aria-label={favoritado ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                className="md:hidden absolute top-2 right-2 w-11 h-11 flex items-center justify-center"
              >
                <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-mozz-black">
                  <IconeCoracao cheio={favoritado} />
                </span>
              </button>
            </>
          ) : (
            <span className="text-mozz-gray text-xs">foto do produto</span>
          )}
        </div>

        {corAtual.imagens.length > 1 && (
          <div className="hidden md:flex gap-2 mt-3 flex-wrap">
            {corAtual.imagens.map((imagem, i) => (
              <button
                key={imagem}
                onClick={() => setFotoIndex(i)}
                aria-label={`Ver foto ${i + 1}`}
                className={`relative w-14 h-[70px] overflow-hidden border ${
                  i === fotoIndex ? "border-mozz-black" : "border-black/15"
                }`}
              >
                <Image src={imagem} alt="" fill sizes="56px" quality={50} className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <p className="text-[11.5px] uppercase tracking-[0.1em] md:text-[13.5px] md:normal-case md:tracking-normal text-mozz-gray">{produto.marca}</p>
        <h1 className="font-serif text-[22px] leading-tight md:text-3xl mt-1">{produto.nome}</h1>
        {naCor.precoOriginal ? (
          <p className="mt-2">
            <span className="text-[14px] text-mozz-gray/60 line-through mr-2">{formatarPreco(naCor.precoOriginal)}</span>
            <span className="text-[20px] font-semibold md:text-[19px] md:font-normal">{formatarPreco(naCor.preco)}</span>
            {naCor.relampago && (
              <span className="ml-2 inline-block align-[2px] bg-mozz-black text-white text-[11px] font-semibold tracking-wide px-1.5 py-[3px]">
                {percentualDaMarca(produto.marca)}% OFF
              </span>
            )}
          </p>
        ) : (
          <p className="text-[20px] font-semibold md:text-[17px] md:font-normal mt-2">{formatarPreco(naCor.preco)}</p>
        )}
        {/* Peca em promocao: ate 5x sem juros (04/12/2026; era 3x) */}
        {formatarParcelamento(naCor.preco, parcelasMaximasProduto(naCor)) && (
          <p className="text-[13.5px] text-mozz-gray mt-1">
            {formatarParcelamento(naCor.preco, parcelasMaximasProduto(naCor))}
          </p>
        )}
        {produto.blackFriday && (
          <p className="text-[13px] text-mozz-gray mt-1">Preço de Black: o valor já é o mesmo no Pix e no cartão.</p>
        )}
        {participaLeve3(produto) && (
          <p className="text-[14px] font-semibold mt-1.5">
            <Link href="/marca/reserva" className="underline underline-offset-2">
              Leve {LEVE3_MINIMO} peças Reserva e ganhe mais {LEVE3_PERCENTUAL}%
            </Link>
          </p>
        )}
        {naCor.relampago && (
          <p className="text-[13px] text-mozz-gray mt-1">{produto.marca === "Foxton" && foxton60Ativa() ? "60% off até sábado, 12h" : "Até domingo, 23h59"} · no Pix ou parcelado no cartão, com juros</p>
        )}
        {entraNoDescontoPix(naCor) && (
          <p className="text-[15px] font-semibold text-[#17663a] md:text-[13.5px] md:font-normal md:text-mozz-black mt-1">
            {formatarPreco(naCor.preco - calcularDescontoPix(naCor.preco))} no Pix{" "}
            <span className="font-normal md:text-mozz-gray">({PERCENTUAL_DESCONTO_PIX}% OFF)</span>
          </p>
        )}
        {/* 31/12/2026 (Brunno): saem daqui os tamanhos em texto, o aviso de frete e a linha da loja -
            as garantias ficam juntas abaixo dos botoes (GarantiasCompra). */}

        <div className="mt-6">
          {cores.length > 1 && (
            <>
              <p className="text-[13.5px] text-mozz-gray mb-2">Cor: {nomeDaCorParaExibir(corAtual.cor, produto.marca)}</p>
              <div className="flex gap-2 mb-6 flex-wrap">
                {cores.map((c, i) => (
                  <button
                    key={c.cor}
                    onClick={() => selecionarCor(i)}
                    aria-label={nomeDaCorParaExibir(c.cor, produto.marca)}
                    title={nomeDaCorParaExibir(c.cor, produto.marca)}
                    className={`w-9 h-9 rounded-full border-2 ${
                      i === corIndex ? "border-mozz-black" : "border-transparent"
                    }`}
                    style={{ padding: 3 }}
                  >
                    <span
                      className="block w-full h-full rounded-full border border-black/15"
                      style={{ background: corAproximada(nomeDaCorParaExibir(c.cor, produto.marca)) }}
                    />
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="flex items-baseline justify-between mb-2">
            <p ref={tamanhosRef} className={`text-[13.5px] ${pedirTamanho && !tamanhoEscolhido ? "text-mozz-black font-medium" : "text-mozz-gray"}`}>
              {pedirTamanho && !tamanhoEscolhido ? "Escolha um tamanho para continuar" : "Tamanho"}
            </p>
            {temTabelaMedidas && (
              <button onClick={verTabelaDeMedidas} className="text-[13px] underline underline-offset-2 text-mozz-black">
                Tabela de medidas
              </button>
            )}
          </div>
          <div className="flex gap-2 flex-wrap mb-6">
            {corAtual.tamanhos.map((t) => {
              const disponivel = disponiveisAtual.includes(t);
              return (
                <button
                  key={t}
                  onClick={() => {
                    if (disponivel) {
                      setTamanho(t);
                      setTamanhoEscolhido(true);
                      setPedirTamanho(false);
                      setTamanhoDesejado(null);
                    } else {
                      setTamanhoDesejado(t);
                    }
                  }}
                  aria-disabled={!disponivel}
                  title={disponivel ? undefined : "Esgotado - toque para ver parecidas neste tamanho"}
                  className={`relative min-w-[44px] h-11 px-2 md:min-w-[36px] md:h-9 md:px-1.5 text-[13.5px] border ${
                    tamanho === t && disponivel && tamanhoEscolhido
                      ? "bg-mozz-black text-white border-mozz-black"
                      : disponivel
                        ? "border-black/20"
                        : tamanhoDesejado === t
                          ? "border-mozz-black text-mozz-gray/60 overflow-hidden"
                          : "border-black/10 text-mozz-gray/50 overflow-hidden"
                  }`}
                >
                  {t}
                  {!disponivel && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="w-full h-px bg-black/20 rotate-[-20deg]" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {disponiveisAtual.length === 0 && (
            <p className="text-[13.5px] text-mozz-gray mb-4">Esgotado nesta cor no momento.</p>
          )}

          {!tamanhoEstaDisponivel && <AvisoEstoque produtoId={produto.id} tamanho={tamanho} />}

          {tamanhoDesejado && (
            <div className="mb-5 border border-black/10 p-3">
              <p className="text-[13.5px] mb-1">
                O tamanho <strong>{tamanhoDesejado}</strong> desta peça esgotou.
              </p>
              {parecidasNoTamanho.length > 0 ? (
                <>
                  <p className="text-[13.5px] text-mozz-gray mb-3">Peças parecidas que temos no {tamanhoDesejado}:</p>
                  <div className="grid grid-cols-4 gap-2">
                    {parecidasNoTamanho.map((p) => (
                      <Link key={p.id} href={`/produto/${p.id}`} className="block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.imagem} alt={p.nome} loading="lazy" className="w-full aspect-[3/4] object-cover" />
                        <span className="block text-[11.5px] leading-tight mt-1 line-clamp-2">{p.nome}</span>
                        <span className="block text-[12px] font-medium">{formatarPreco(p.preco)}</span>
                      </Link>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-[13.5px] text-mozz-gray">Chame a loja no WhatsApp que a gente procura uma opção no seu tamanho.</p>
              )}
              {tamanhoEstaDisponivel && <AvisoEstoque produtoId={produto.id} tamanho={tamanhoDesejado} />}
            </div>
          )}

          {/* Ultimas unidades (28/11/2026, pedido do Brunno): so' com 1 ou 2 pecas no tamanho escolhido */}
          {tamanhoEscolhido && tamanhoEstaDisponivel && estoqueDoTamanho !== null && estoqueDoTamanho > 0 && estoqueDoTamanho <= 2 && (
            <p className="text-[13.5px] font-medium text-[#A8873E] mb-2">
              {estoqueDoTamanho === 1 ? "Última peça neste tamanho" : "Últimas 2 peças neste tamanho"}
            </p>
          )}

          <button
            onClick={adicionarAoCarrinho}
            disabled={!tamanhoEstaDisponivel}
            className="w-full text-[14.5px] py-3 bg-mozz-black text-white disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {!tamanhoEstaDisponivel ? "Esgotado" : adicionado ? "Adicionado" : tamanhoEscolhido ? "Adicionar à sacola" : "Selecione um tamanho"}
          </button>

          {/* 16/12/2026 (Brunno): comprar falando com a loja - em 5 dias, 24 pessoas clicaram no
              WhatsApp e so' 12 chegaram ao pagamento. A conversa ja' abre com peca, cor e tamanho. */}
          <a
            href={linkWhatsapp(tamanhoParaWhatsapp)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 block w-full text-center text-[14.5px] py-3 border border-mozz-black text-mozz-black"
          >
            Comprar pelo WhatsApp
          </a>

          <GarantiasCompra marca={produto.marca} relogio={produto.marca === MARCA_RELOGIOS} linhaFrete={linhaFrete} />

          {avisoLimite && <p className="text-[13.5px] mt-3 text-mozz-black">{avisoLimite}</p>}

          {adicionado && (
            <p className="text-[13.5px] mt-3 text-mozz-black">
              Peça na sua sacola.{" "}
              <Link href="/carrinho" className="underline underline-offset-2">
                Finalizar compra
              </Link>
            </p>
          )}

          {/* 16/12/2026 (Brunno): tirada a linha de selos "Enviamos para todo o Brasil · 10x sem juros ·
              Primeira troca grátis" - parcelamento ja' aparece ao lado do preco e o frete no calculo por CEP. */}

          {/* 15/12/2026 (Brunno): prazo de Natal tambem na pagina da peca, logo abaixo do botao -
              mesmo texto da faixa do topo (lib/natal.ts), que muda sozinho conforme a data. */}
          {mensagemNatal() && (
            <p className="mt-3 text-[12.5px] font-medium bg-mozz-black text-white px-3 py-2">{mensagemNatal()}</p>
          )}

          <CalculoFrete quantidadeItens={1} />
          <LinhaFinalConfianca
            relogio={produto.marca === MARCA_RELOGIOS}
            cidades={cidadesAtendidas && cidadesAtendidas.cidades >= 10 ? cidadesAtendidas.cidades : undefined}
            estados={cidadesAtendidas && cidadesAtendidas.cidades >= 10 ? cidadesAtendidas.estados : undefined}
          />
        </div>
      </div>

      {/* barra fixa so' no celular - mantem preco e botao de comprar sempre alcancaveis
          mesmo depois de rolar pra ver descricao/composicao/medidas mais embaixo na pagina.
          Depois de adicionar, a barra vira "Continuar vendo" + "Ver sacola e finalizar" (e
          fica assim ate' mudar cor/tamanho) - antes so' piscava "Adicionado" por 1,5s e nao
          levava a lugar nenhum. */}
      <div className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-black/10 px-4 py-3 z-30">
        {adicionado ? (
          <div>
            <p className="text-[12.5px] text-mozz-gray mb-2">
              {qtdNaSacola} {qtdNaSacola === 1 ? "peça" : "peças"} na sacola
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setUltimoAdicionado(null)}
                className="flex-1 text-[13.5px] py-3 border border-black/30 text-mozz-black"
              >
                Continuar olhando
              </button>
              <Link
                href="/carrinho"
                className="flex-[1.4] text-[13.5px] py-3 bg-mozz-black text-white text-center"
              >
                Finalizar compra
              </Link>
            </div>
          </div>
        ) : (
          <div>
            {avisoLimite && <p className="text-[12.5px] text-mozz-black mb-2">{avisoLimite}</p>}
          <div className="flex items-center gap-2.5">
            <div className="shrink-0 leading-tight">
              <span className="block text-[15px] font-semibold">{formatarPreco(naCor.preco)}</span>
              {precoPix && (
                <span className="block text-[11.5px]" style={{ color: VERDE_PIX }}>
                  {precoPix} no Pix
                </span>
              )}
            </div>
            <a
              href={linkWhatsapp(tamanhoParaWhatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Comprar pelo WhatsApp"
              className="shrink-0 w-11 h-11 border border-black/30 flex items-center justify-center text-[#128C4B]"
            >
              <IconeWhatsappBarra />
            </a>
            <button
              onClick={() => (tamanhoEscolhido ? adicionarAoCarrinho() : setFolhaAberta(true))}
              disabled={!tamanhoEstaDisponivel}
              className="flex-1 h-11 text-[13.5px] bg-mozz-black text-white disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {!tamanhoEstaDisponivel ? "Esgotado" : tamanhoEscolhido ? `Adicionar à sacola · ${tamanho}` : "Escolher tamanho"}
            </button>
          </div>
          </div>
        )}
      </div>

      {folhaAberta && (
        <SeletorTamanhoMobile
          produto={produto}
          cores={cores}
          corIndex={corIndex}
          onTrocarCor={selecionarCor}
          parcelamento={formatarParcelamento(naCor.preco, parcelasMaximasProduto(naCor))}
          onFechar={() => {
            setFolhaAberta(false);
            setConfirmacaoTamanho(null);
          }}
          tamanhoJaAdicionado={confirmacaoTamanho}
          freteGratis={limiarSelo !== null && naCor.preco >= limiarSelo}
          naPaginaDaPeca
          precoPix={precoPix}
          linkWhatsapp={linkWhatsapp}
          onVerMedidas={temTabelaMedidas ? verTabelaDeMedidas : undefined}
          onAdicionado={(t) => {
            setTamanho(t);
            setTamanhoEscolhido(true);
            setPedirTamanho(false);
          }}
        />
      )}

      {telaCheia && fotoAtual && (
        <div className="md:hidden fixed inset-0 z-[110] bg-white flex flex-col" role="dialog" aria-modal="true" aria-label="Foto ampliada">
          <div className="flex items-center justify-between pl-4 pr-1 h-12 shrink-0 border-b border-black/10">
            <span className="text-[13px] text-mozz-gray">
              {corAtual.imagens.length > 1 ? `Foto ${fotoIndex + 1} de ${corAtual.imagens.length} · ` : ""}arraste para ver os detalhes
            </span>
            <button onClick={() => setTelaCheia(false)} aria-label="Fechar foto ampliada" className="w-11 h-11 flex items-center justify-center text-mozz-black">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="22" height="22" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div ref={areaTelaCheiaRef} className="flex-1 overflow-auto bg-mozz-stone">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={fotoAtual} alt={`${produto.marca} ${produto.nome}`} className="block max-w-none w-[200vw]" />
          </div>
          {corAtual.imagens.length > 1 && (
            <div className="shrink-0 grid grid-cols-2 border-t border-black/10">
              <button onClick={fotoAnterior} className="h-12 text-[13.5px] border-r border-black/10">
                Foto anterior
              </button>
              <button onClick={proximaFoto} className="h-12 text-[13.5px]">
                Próxima foto
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
