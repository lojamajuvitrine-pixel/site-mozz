"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { PecaParecida, Produto } from "@/lib/produtos";
import { coresDoProduto, estoqueDaVariante, tamanhosDisponiveisDoColor } from "@/lib/produtos";
import { calcularDescontoPix, entraNoDescontoPix, formatarParcelamento, formatarPreco, parcelasMaximasProduto, PERCENTUAL_DESCONTO_PIX } from "@/lib/formato";
import { useCart } from "@/lib/cart-context";
import { corAproximada } from "@/lib/cor";
import { nomeDaCorParaExibir } from "@/lib/coresFiltro";
import CalculoFrete from "@/components/CalculoFrete";
import AvisoEstoque from "@/components/AvisoEstoque";
import AvisoFreteGratis from "@/components/AvisoFreteGratis";
import CompraSegura from "@/components/CompraSegura";
import { rastrearVisualizarProduto } from "@/lib/tracking";
import { mensagemNatal } from "@/lib/natal";
import { limiarFreteGratis } from "@/lib/campanha";
import { freteGratisSuspensoNaBlack } from "@/lib/blackFridayDatas";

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
    ? "Só temos 1 unidade desse tamanho, e ela já está no seu carrinho."
    : `Só temos ${quantidade} unidades desse tamanho, e elas já estão no seu carrinho.`;
}

const NUMERO_WHATSAPP_LOJA = "5542988351888";

export default function SeletorProduto({ produto, parecidas = [] }: { produto: Produto; parecidas?: PecaParecida[] }) {
  const cores = coresDoProduto(produto);
  const [corIndex, setCorIndex] = useState(0);
  const corAtual = cores[corIndex];
  const disponiveisAtual = tamanhosDisponiveisDoColor(corAtual);
  // comeca no primeiro tamanho que ainda tem estoque - so' cai pro primeiro tamanho
  // qualquer (que vai aparecer esgotado) se a cor inteira estiver sem nenhum tamanho.
  const [tamanho, setTamanho] = useState(disponiveisAtual[0] ?? corAtual.tamanhos[0]);
  // 16/12/2026 (Brunno): tamanho esgotado que a cliente tocou - mostra "parecidas no seu tamanho"
  // ali mesmo, em vez de ela ir embora. null = nao tocou em nenhum esgotado.
  const [tamanhoDesejado, setTamanhoDesejado] = useState<string | null>(null);
  const parecidasNoTamanho = tamanhoDesejado ? parecidas.filter((p) => p.tamanhos.includes(tamanhoDesejado)).slice(0, 4) : [];
  // Guarda QUAL combinacao (cor + tamanho) acabou de ir pra sacola - o aviso "Adicionado" + o
  // botao "Ver sacola e finalizar" ficam na tela ate' a cliente mudar de cor/tamanho (antes
  // sumiam em 1,5s e a cliente ficava sem saber como chegar no carrinho - 17/10/2026, pedido do
  // Brunno depois de 189 "adicionar ao carrinho" no Meta e quase nenhum carrinho aberto).
  const [ultimoAdicionado, setUltimoAdicionado] = useState<string | null>(null);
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
  const parcelasSelo = parcelasMaximasProduto(produto);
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
    setFotoIndex(0);
  }

  function adicionarAoCarrinho() {
    if (!adicionar(produto, corAtual.cor, tamanho)) {
      setUltimoAdicionado(null);
      setLimiteAtingido(chaveAtual);
      return;
    }
    setLimiteAtingido(null);
    setUltimoAdicionado(chaveAtual);
  }

  function irParaTamanhos() {
    tamanhosRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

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
    <section className="py-8 grid md:grid-cols-2 gap-10">
      <div>
        <div
          className={`relative aspect-[3/4] bg-mozz-stone flex items-center justify-center overflow-hidden touch-pan-y ${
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
              <span className="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-white/90 text-mozz-black flex items-center justify-center pointer-events-none">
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
                    className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-mozz-black flex items-center justify-center hover:bg-white"
                  >
                    <IconeSeta direcao="esquerda" />
                  </button>
                  <button
                    onClick={(evento) => {
                      evento.stopPropagation();
                      proximaFoto();
                    }}
                    aria-label="Proxima foto"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-mozz-black flex items-center justify-center hover:bg-white"
                  >
                    <IconeSeta direcao="direita" />
                  </button>
                  <span className="absolute top-3 right-3 text-[12.5px] bg-black/60 text-white px-2 py-0.5 rounded-full pointer-events-none">
                    {fotoIndex + 1}/{corAtual.imagens.length}
                  </span>
                </>
              )}
            </>
          ) : (
            <span className="text-mozz-gray text-xs">foto do produto</span>
          )}
        </div>

        {corAtual.imagens.length > 1 && (
          <div className="flex gap-2 mt-3 flex-wrap">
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
        <p className="text-[13.5px] text-mozz-gray">{produto.marca}</p>
        <h1 className="font-serif text-3xl mt-1">{produto.nome}</h1>
        {produto.precoOriginal ? (
          <p className="mt-2">
            <span className="text-[14px] text-mozz-gray/60 line-through mr-2">{formatarPreco(produto.precoOriginal)}</span>
            <span className="text-[19px]">{formatarPreco(produto.preco)}</span>
          </p>
        ) : (
          <p className="text-[17px] mt-2">{formatarPreco(produto.preco)}</p>
        )}
        {/* Peca em promocao: ate 5x sem juros (04/12/2026; era 3x) */}
        {formatarParcelamento(produto.preco, parcelasMaximasProduto(produto)) && (
          <p className="text-[13.5px] text-mozz-gray mt-1">
            {formatarParcelamento(produto.preco, parcelasMaximasProduto(produto))}
          </p>
        )}
        {produto.blackFriday && (
          <p className="text-[13px] text-mozz-gray mt-1">Preço de Black: o valor já é o mesmo no Pix e no cartão.</p>
        )}
        {entraNoDescontoPix(produto) && (
          <p className="text-[13.5px] text-mozz-black mt-1">
            {formatarPreco(produto.preco - calcularDescontoPix(produto.preco))} no Pix{" "}
            <span className="text-mozz-gray">({PERCENTUAL_DESCONTO_PIX}% OFF)</span>
          </p>
        )}
        <AvisoFreteGratis limiar={limiarFreteGratis(freteGratisAcimaDe, !!produto.outlet)} subtotal={produto.preco} />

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

          <p ref={tamanhosRef} className="text-[13.5px] text-mozz-gray mb-2">Tamanho</p>
          <div className="flex gap-2 mb-6 flex-wrap">
            {corAtual.tamanhos.map((t) => {
              const disponivel = disponiveisAtual.includes(t);
              return (
                <button
                  key={t}
                  onClick={() => {
                    if (disponivel) {
                      setTamanho(t);
                      setTamanhoDesejado(null);
                    } else {
                      setTamanhoDesejado(t);
                    }
                  }}
                  aria-disabled={!disponivel}
                  title={disponivel ? undefined : "Esgotado - toque para ver parecidas neste tamanho"}
                  className={`relative w-9 h-9 text-[13.5px] border ${
                    tamanho === t && disponivel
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
          {tamanhoEstaDisponivel && estoqueDoTamanho !== null && estoqueDoTamanho > 0 && estoqueDoTamanho <= 2 && (
            <p className="text-[13.5px] font-medium text-[#A8873E] mb-2">
              {estoqueDoTamanho === 1 ? "Última peça neste tamanho" : "Últimas 2 peças neste tamanho"}
            </p>
          )}

          <button
            onClick={adicionarAoCarrinho}
            disabled={!tamanhoEstaDisponivel}
            className="w-full text-[14.5px] py-3 bg-mozz-black text-white disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {!tamanhoEstaDisponivel ? "Esgotado" : adicionado ? "Adicionado" : "Adicionar ao carrinho"}
          </button>

          {/* 16/12/2026 (Brunno): comprar falando com a loja - em 5 dias, 24 pessoas clicaram no
              WhatsApp e so' 12 chegaram ao pagamento. A conversa ja' abre com peca, cor e tamanho. */}
          <a
            href={`https://wa.me/${NUMERO_WHATSAPP_LOJA}?text=${encodeURIComponent(
              `Oi! Quero comprar esta peça pelo WhatsApp: ${produto.nome} (${produto.marca})` +
                (cores.length > 1 ? `, cor ${nomeDaCorParaExibir(corAtual.cor, produto.marca)}` : "") +
                `, tamanho ${tamanhoDesejado ?? tamanho}. https://lojamozz.com.br/produto/${produto.id}`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 block w-full text-center text-[14.5px] py-3 border border-mozz-black text-mozz-black"
          >
            Comprar pelo WhatsApp
          </a>
          <p className="text-[12.5px] text-mozz-gray mt-1 text-center">
            Fale com uma vendedora da loja e pague por Pix ou link de cartão.
          </p>

          {avisoLimite && <p className="text-[13.5px] mt-3 text-mozz-black">{avisoLimite}</p>}

          {adicionado && (
            <p className="text-[13.5px] mt-3 text-mozz-black">
              Peça adicionada à sacola.{" "}
              <Link href="/carrinho" className="underline underline-offset-2">
                Ver sacola e finalizar
              </Link>
            </p>
          )}

          {/* Selos abaixo do botao (28/11/2026, pedido do Brunno) - quem chega pelo Google entra direto na peca */}
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-mozz-gray mt-3">
            <span>{textoSeloFrete}</span>
            {parcelasSelo > 1 && <span>· {parcelasSelo}x sem juros</span>}
            <span>· Primeira troca grátis</span>
          </p>

          {/* 15/12/2026 (Brunno): prazo de Natal tambem na pagina da peca, logo abaixo do botao -
              mesmo texto da faixa do topo (lib/natal.ts), que muda sozinho conforme a data. */}
          {mensagemNatal() && (
            <p className="mt-3 text-[12.5px] font-medium bg-mozz-black text-white px-3 py-2">{mensagemNatal()}</p>
          )}

          <CalculoFrete quantidadeItens={1} />

          <CompraSegura />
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
                Continuar vendo
              </button>
              <Link
                href="/carrinho"
                className="flex-[1.4] text-[13.5px] py-3 bg-mozz-black text-white text-center"
              >
                Ver sacola e finalizar
              </Link>
            </div>
          </div>
        ) : (
          <div>
            {avisoLimite && <p className="text-[12.5px] text-mozz-black mb-2">{avisoLimite}</p>}
          <div className="flex items-center gap-3">
            <button onClick={irParaTamanhos} className="shrink-0 text-left" aria-label="Escolher tamanho">
              <span className="block text-[15px]">{formatarPreco(produto.preco)}</span>
              <span className="block text-[12px] text-mozz-gray underline underline-offset-2">Tam. {tamanho}</span>
            </button>
            <button
              onClick={adicionarAoCarrinho}
              disabled={!tamanhoEstaDisponivel}
              className="flex-1 text-[13.5px] py-3 bg-mozz-black text-white disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {!tamanhoEstaDisponivel ? "Esgotado" : "Adicionar ao carrinho"}
            </button>
          </div>
          </div>
        )}
      </div>
    </section>
  );
}
