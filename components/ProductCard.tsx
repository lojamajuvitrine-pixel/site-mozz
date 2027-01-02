"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Produto } from "@/lib/produtos";
import { coresDoProduto, tamanhosDisponiveisDoColor } from "@/lib/produtos";
import { corAproximada, corEhConhecida } from "@/lib/cor";
import { nomeDaCorParaExibir } from "@/lib/coresFiltro";
import { formatarParcelamento, formatarPreco, parcelasMaximasProduto } from "@/lib/formato";
import { useCart } from "@/lib/cart-context";
import { useFavoritos } from "@/lib/favoritos-context";
import SeletorTamanhoMobile from "@/components/SeletorTamanhoMobile";

function IconeCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="13" height="13">
      <path d="M5 12l5 5L20 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Flechas do mosaico sem a bolinha branca de fundo (pedido do Brunno em 12/10/2026 - a bolinha
// tampava a foto): so' a flecha, um pouco maior, com sombra branca suave pra aparecer em foto
// clara ou escura. Area de clique continua 32px (invisivel), pra acertar facil no celular.
function IconeSeta({ direcao }: { direcao: "esquerda" | "direita" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" width="20" height="20">
      <path
        d={direcao === "esquerda" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconeCoracao({ preenchido }: { preenchido: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={preenchido ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      width="16"
      height="16"
    >
      <path
        d="M12 20.5s-7.5-4.6-10-9.3C.5 8 1.9 4.5 5.3 4c2-.3 3.9.7 4.8 2.4.9-1.7 2.8-2.7 4.8-2.4 3.4.5 4.8 4 3.3 7.2-2.5 4.7-10 9.3-10 9.3z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Card de produto do mosaico/grade - usado na home, no catalogo (/produtos), nas paginas de
// marca e em "quem viu tambem gostou". No estilo das grandes lojas de moda (ex: Foxton): da'
// pra escolher cor e tamanho e adicionar direto na sacola sem sair do mosaico - so' entra na
// pagina do produto quem quiser ver mais detalhe (fotos extras, medidas, composicao...).
export default function ProductCard({
  produto,
  mostrarCarrosselFoto = true,
  mostrarFavorito = true,
  corInicial
}: {
  produto: Produto;
  // Desliga so' as setinhas de trocar foto dentro do card (nao mexe nas bolinhas de cor
  // abaixo) - pedido do Brunno em 27/09/2026 pra nao ter esse carrossel dentro de cada peca
  // nos blocos "vitrine por marca" da home (ja tem seta pra navegar o carrossel inteiro la',
  // ficava carrossel dentro de carrossel). Continua ligado por padrao no catalogo, nas
  // paginas de marca e em "quem viu tambem gostou" - so' a home passa false explicitamente
  // (ver VitrineDeMarca.tsx).
  mostrarCarrosselFoto?: boolean;
  // Desliga o coracao de favoritar - pedido do Brunno em 27/09/2026 ("tire o coracao das fotos
  // das pecas apenas da pagina inicial"). So' a home passa false - catalogo, paginas de marca e
  // "quem viu tambem gostou" continuam com o coracao normalmente.
  mostrarFavorito?: boolean;
  // Cor que o card ja' abre mostrando - a vitrine passa a cor que bateu com o filtro de cor
  // (ex.: filtro "Preto" mostra a foto preta da peca, e nao a primeira cor dela). 08/11/2026.
  corInicial?: string;
}) {
  const router = useRouter();
  const { adicionar } = useCart();
  const { ehFavorito, alternarFavorito } = useFavoritos();
  const favoritado = ehFavorito(produto.id);
  const cores = coresDoProduto(produto);
  const [corIndex, setCorIndex] = useState(() =>
    corInicial ? Math.max(0, cores.findIndex((cor) => cor.cor === corInicial)) : 0
  );
  const [adicionado, setAdicionado] = useState<string | null>(null); // guarda o tamanho adicionado, pra feedback
  // Barra de tamanhos do celular (24/11/2026) - ver SeletorTamanhoMobile.tsx
  const [seletorAberto, setSeletorAberto] = useState(false);
  const corAtual = cores[corIndex];
  // Carrossel direto no card do mosaico, com setinha - pra rodar as fotos da peca sem precisar
  // abrir a pagina do produto (pedido do Brunno em 24/08/2026).
  const [fotoIndex, setFotoIndex] = useState(0);
  // 01/01/2027 (Brunno: "aparece uma foto errada ao lado" na busca do Google): o card entrega so' a
  // primeira foto; as outras entram quando o cliente encosta no card (dedo ou mouse). Antes a pagina
  // de uma peca levava dezenas de fotos de outras pecas, e o Google podia escolher uma delas.
  const [todasAsFotos, setTodasAsFotos] = useState(false);
  // Sem fallback pra produto.imagem aqui: isso mostrava a foto de OUTRA cor quando a
  // selecionada nao tinha foto propria (ex: "Azul Claro" sem foto mostrava a camisa Militar) -
  // bug reportado pelo Brunno em 24/08/2026. Cor sem foto agora cai no aviso honesto "foto do
  // produto" (mesmo comportamento ja usado na pagina do produto, ver SeletorProduto.tsx) em
  // vez de uma foto que nao e' da cor escolhida. Na carga inicial (corIndex 0) isso raramente
  // muda algo, ja que o sync poe cor com foto primeiro.
  // Peca em promocao: ate 3x sem juros (09/11/2026)
  const parcelamento = formatarParcelamento(produto.preco, parcelasMaximasProduto(produto));
  // Celular (17/12/2026): parcela em uma linha so', ao lado do preco ("7x R$ 64,14").
  const parcelamentoCurto = parcelamento
    ? parcelamento.replace(/^ou /, "").replace(" de ", " ").replace(" sem juros", "")
    : null;
  const disponiveisAtual = tamanhosDisponiveisDoColor(corAtual);
  // % de desconto pra mostrar na badge da foto - calculado em cima do preco original vs o
  // preco especial (cadastrados no painel /admin/produtos), arredondado pro inteiro mais
  // proximo (ex: 19,6% -> "-20%") pra ficar com cara de vitrine, nao de planilha.
  // preco por cor (19/12/2026): quando as cores tem precos diferentes a vitrine mostra
  // "a partir de" o menor, sem o "de" riscado nem a badge de % (que so' vale para uma das cores).
  const precoDe = produto.precoOriginal && !produto.precoAPartirDe ? produto.precoOriginal : null;
  const percentualDesconto = precoDe
    ? Math.round((1 - produto.preco / precoDe) * 100)
    : null;

  function alternarFavoritoClick(evento: React.MouseEvent) {
    evento.preventDefault();
    evento.stopPropagation();
    alternarFavorito(produto.id);
  }

  function selecionarCor(evento: React.MouseEvent, index: number) {
    evento.preventDefault();
    evento.stopPropagation();
    setCorIndex(index);
    setFotoIndex(0);
    setAdicionado(null);
  }

  function fotoAnterior(evento: React.MouseEvent) {
    evento.preventDefault();
    evento.stopPropagation();
    setFotoIndex((i) => (i === 0 ? corAtual.imagens.length - 1 : i - 1));
  }

  function proximaFoto(evento: React.MouseEvent) {
    evento.preventDefault();
    evento.stopPropagation();
    setFotoIndex((i) => (i === corAtual.imagens.length - 1 ? 0 : i + 1));
  }

  // Celular (17/12/2026, Brunno aprovou o desenho): as setas saem da foto e a troca e' arrastando o
  // dedo de lado; as bolinhas mostram em qual foto esta'. Rolagem pra cima/baixo continua normal.
  const inicioToque = useRef<{ x: number; y: number } | null>(null);
  const arrastou = useRef(false);
  const trocaPorDedo = mostrarCarrosselFoto && corAtual.imagens.length > 1;

  function aoTocarNaFoto(evento: React.TouchEvent) {
    if (!trocaPorDedo) return;
    arrastou.current = false;
    inicioToque.current = { x: evento.touches[0].clientX, y: evento.touches[0].clientY };
  }

  function aoSoltarNaFoto(evento: React.TouchEvent) {
    if (!trocaPorDedo || !inicioToque.current) return;
    const dx = evento.changedTouches[0].clientX - inicioToque.current.x;
    const dy = evento.changedTouches[0].clientY - inicioToque.current.y;
    inicioToque.current = null;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
    arrastou.current = true;
    setFotoIndex((i) => {
      const total = corAtual.imagens.length;
      return dx < 0 ? (i === total - 1 ? 0 : i + 1) : i === 0 ? total - 1 : i - 1;
    });
  }

  function aoClicarNoCard(evento: React.MouseEvent) {
    // o arrasto que trocou a foto nao pode abrir a pagina da peca
    if (arrastou.current) {
      evento.preventDefault();
      arrastou.current = false;
    }
  }

  function selecionarTamanho(evento: React.MouseEvent, tamanho: string) {
    evento.preventDefault();
    evento.stopPropagation();
    if (!disponiveisAtual.includes(tamanho)) return;
    adicionar(produto, corAtual.cor, tamanho);
    setAdicionado(tamanho);
    // fica 5s com o aviso "Adicionado · Ver sacola" (antes era so' um check por 1,5s e a cliente
    // nao sabia como chegar no carrinho - 17/10/2026).
    setTimeout(() => setAdicionado(null), 5000);
  }

  function abrirSeletor(evento: React.MouseEvent) {
    evento.preventDefault();
    evento.stopPropagation();
    setSeletorAberto(true);
  }

  function irParaSacola(evento: React.MouseEvent) {
    evento.preventDefault();
    evento.stopPropagation();
    router.push("/carrinho");
  }

  return (
    <div className="group">
      <Link href={`/produto/${produto.id}`} className="block" onClick={aoClicarNoCard}>
        <div
          className={`relative aspect-[3/4] bg-mozz-stone flex items-center justify-center overflow-hidden ${trocaPorDedo ? "touch-pan-y" : ""}`}
          onTouchStart={(evento) => {
            setTodasAsFotos(true);
            aoTocarNaFoto(evento);
          }}
          onMouseEnter={() => setTodasAsFotos(true)}
          onTouchEnd={aoSoltarNaFoto}
        >
          <div className="absolute top-2 left-2 z-10 flex flex-col gap-1 items-start">
            {/* Etiqueta "NOVIDADE" removida em 28/09/2026 (pedido do Brunno: "vamos tirar esse
                simbolo de novidade de toda as fotos") - antes so' tinha sumido da home, agora
                fica fora em todas as paginas (catalogo, marca, quem viu tambem gostou). */}
            {percentualDesconto !== null && percentualDesconto > 0 && (
              <span className="text-[11.5px] bg-mozz-black text-white px-2 py-0.5">-{percentualDesconto}%</span>
            )}
          </div>

          {mostrarFavorito && (
            <button
              onClick={alternarFavoritoClick}
              aria-label={favoritado ? "Remover dos favoritos" : "Adicionar aos favoritos"}
              className="absolute top-2 right-2 z-20 w-8 h-8 md:w-7 md:h-7 rounded-full bg-white/90 flex items-center justify-center hover:bg-white transition-colors"
            >
              <span className={favoritado ? "text-mozz-black" : "text-mozz-gray"}>
                <IconeCoracao preenchido={favoritado} />
              </span>
            </button>
          )}

          {corAtual.imagens.length > 0 ? (
            (todasAsFotos || fotoIndex > 0 ? corAtual.imagens : corAtual.imagens.slice(0, 1)).map((imagem, i) => (
              <Image
                key={imagem}
                src={imagem}
                alt={`${produto.marca} ${produto.nome}`}
                fill
                sizes="(max-width: 768px) 50vw, 25vw"
                quality={60}
                className={`object-cover transition-all duration-300 ${
                  // a primeira fica por baixo, para o card nao piscar enquanto a proxima carrega
                  i === fotoIndex ? "opacity-100 group-hover:scale-105" : i === 0 ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              />
            ))
          ) : (
            <span className="text-mozz-gray text-xs">foto do produto</span>
          )}

          {mostrarCarrosselFoto && corAtual.imagens.length > 1 && (
            <>
              <button
                onClick={fotoAnterior}
                aria-label="Foto anterior"
                className="absolute left-0.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 text-mozz-black hidden md:flex items-center justify-center opacity-80 hover:opacity-100 transition-opacity [filter:drop-shadow(0_0_2px_rgba(255,255,255,0.9))]"
              >
                <IconeSeta direcao="esquerda" />
              </button>
              <button
                onClick={proximaFoto}
                aria-label="Próxima foto"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 text-mozz-black hidden md:flex items-center justify-center opacity-80 hover:opacity-100 transition-opacity [filter:drop-shadow(0_0_2px_rgba(255,255,255,0.9))]"
              >
                <IconeSeta direcao="direita" />
              </button>
              <span className="md:hidden absolute bottom-3 inset-x-0 z-10 flex justify-center gap-1 pointer-events-none" aria-hidden>
                {corAtual.imagens.slice(0, 6).map((imagem, i) => (
                  <span
                    key={imagem}
                    className={`w-1.5 h-1.5 rounded-full ${i === Math.min(fotoIndex, 5) ? "bg-mozz-black" : "bg-white/90"}`}
                  />
                ))}
              </span>
            </>
          )}

          {/* Celular: "+" no canto da foto abre a barra de tamanhos (24/11/2026) */}
          {cores.some((c) => tamanhosDisponiveisDoColor(c).length > 0) ? (
            <button
              onClick={abrirSeletor}
              aria-label="Escolher tamanho"
              className="md:hidden absolute bottom-2 right-2 z-20 w-9 h-9 rounded-full bg-white/95 shadow flex items-center justify-center text-mozz-black"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                <path d="M12 5v14M5 12h14" strokeLinecap="round" />
              </svg>
            </button>
          ) : (
            <span className="md:hidden absolute bottom-2 right-2 z-20 text-[11.5px] bg-white/90 text-mozz-gray px-2 py-0.5">
              Esgotado
            </span>
          )}

          {corAtual.tamanhos.length > 0 && (
            <div className={`hidden md:flex absolute inset-x-0 bottom-0 p-2 flex-wrap gap-1 justify-center bg-gradient-to-t from-black/40 to-transparent transition-opacity ${adicionado !== null ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
              {adicionado !== null ? (
                <button
                  onClick={irParaSacola}
                  className="text-[12.5px] bg-white text-mozz-black px-3 py-1.5 flex items-center gap-1.5 hover:bg-mozz-black hover:text-white"
                >
                  <IconeCheck />
                  Adicionado · Ver sacola
                </button>
              ) : disponiveisAtual.length === 0 ? (
                <span className="text-[12.5px] bg-white/90 text-mozz-gray px-2 py-1">Esgotado</span>
              ) : (
                corAtual.tamanhos.map((tamanho) => {
                  const disponivel = disponiveisAtual.includes(tamanho);
                  return (
                    <button
                      key={tamanho}
                      onClick={(e) => selecionarTamanho(e, tamanho)}
                      disabled={!disponivel}
                      aria-label={disponivel ? `Adicionar tamanho ${tamanho} à sacola` : `Tamanho ${tamanho} esgotado`}
                      className={`min-w-[28px] h-7 px-1.5 text-[12.5px] flex items-center justify-center ${
                        disponivel
                          ? "bg-white/95 text-mozz-black hover:bg-mozz-black hover:text-white"
                          : "bg-white/50 text-mozz-gray/60 line-through cursor-not-allowed"
                      }`}
                    >
                      {tamanho}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </Link>

      {seletorAberto && (
        <SeletorTamanhoMobile
          produto={produto}
          cores={cores}
          corIndex={corIndex}
          onTrocarCor={(i) => {
            setCorIndex(i);
            setFotoIndex(0);
          }}
          parcelamento={parcelamento}
          onFechar={() => setSeletorAberto(false)}
        />
      )}

      {/* Bolinhas de cor sempre ocupam a mesma linha (24/11/2026): peca de uma cor so' mostra a
          bolinha dela quando a cor e' conhecida; sem cor identificavel ("Unico"), fica um espaco
          vazio da mesma altura, pra marca/nome/preco ficarem alinhados com os cards vizinhos. */}
      {cores.length === 1 && (
        <div className="flex gap-1.5 mt-2 h-4">
          {corEhConhecida(nomeDaCorParaExibir(cores[0].cor, produto.marca)) && (
            <span
              title={nomeDaCorParaExibir(cores[0].cor, produto.marca)}
              aria-label={nomeDaCorParaExibir(cores[0].cor, produto.marca)}
              className="w-4 h-4 rounded-full border border-mozz-black"
              style={{ padding: 1.5 }}
            >
              <span
                className="block w-full h-full rounded-full"
                style={{ background: corAproximada(nomeDaCorParaExibir(cores[0].cor, produto.marca)) }}
              />
            </span>
          )}
        </div>
      )}

      {cores.length > 1 && (
        <div className="flex gap-1.5 mt-2">
          {cores.map((c, i) => (
            <button
              key={c.cor}
              onClick={(e) => selecionarCor(e, i)}
              aria-label={nomeDaCorParaExibir(c.cor, produto.marca)}
              title={nomeDaCorParaExibir(c.cor, produto.marca)}
              className={`w-4 h-4 rounded-full border ${i === corIndex ? "border-mozz-black" : "border-black/15"}`}
              style={{ padding: 1.5 }}
            >
              <span className="block w-full h-full rounded-full" style={{ background: corAproximada(nomeDaCorParaExibir(c.cor, produto.marca)) }} />
            </button>
          ))}
        </div>
      )}

      <Link href={`/produto/${produto.id}`} className="block">
        {/* marca em cima do nome, em maiusculas e negrito (07/11/2026, pedido do Brunno) */}
        <p className="text-[13px] mt-2 font-bold uppercase tracking-wide text-mozz-black">{produto.marca}</p>
        <p className="text-[14px]">{produto.nome}</p>
        {precoDe ? (
          <p className="text-[14px]">
            <span className="whitespace-nowrap">
              <span className="text-mozz-gray/50 line-through mr-1.5">{formatarPreco(precoDe)}</span>
              <span className="font-semibold md:font-normal">{formatarPreco(produto.preco)}</span>
            </span>{" "}
            {parcelamentoCurto && <span className="md:hidden text-[12px] text-mozz-gray whitespace-nowrap">{parcelamentoCurto}</span>}
          </p>
        ) : (
          <p className="text-[14px]">
            <span className="whitespace-nowrap">
              {produto.precoAPartirDe && <span className="text-[12px] text-mozz-gray mr-1">a partir de</span>}
              <span className="font-semibold md:font-normal">{formatarPreco(produto.preco)}</span>
            </span>{" "}
            {parcelamentoCurto && !produto.precoAPartirDe && <span className="md:hidden text-[12px] text-mozz-gray whitespace-nowrap">{parcelamentoCurto}</span>}
          </p>
        )}
        {parcelamento && <p className="hidden md:block text-[12.5px] text-mozz-gray/80">{parcelamento}</p>}
        {/* Celular: tamanhos com estoque embaixo do preco - com grade quebrada, a cliente ve se tem o
            dela antes de tocar (no computador eles ja' aparecem ao passar o mouse na foto). */}
        {disponiveisAtual.length > 0 && (
          <span className="md:hidden flex flex-wrap gap-1 mt-1.5" aria-label={`Tamanhos disponíveis: ${disponiveisAtual.join(", ")}`}>
            {disponiveisAtual.map((t) => (
              <span key={t} className="min-w-[26px] h-6 px-1.5 border border-black/20 text-[11.5px] leading-[22px] text-center text-mozz-black/80">
                {t}
              </span>
            ))}
          </span>
        )}
      </Link>
    </div>
  );
}
