"use client";

import { useEffect } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";

// Tela de entrada da pagina inicial (01/01/2027, pedido do Brunno): ao entrar no lojamozz.com.br a
// cliente escolhe entre Roupas e Joias. Aparece uma vez por visita (aba) e so' na pagina inicial -
// quem chega direto numa peca, pelo Google ou pelo anuncio, nao passa por ela. A pagina inicial fica
// inteira por baixo, entao o Google continua lendo tudo.
const CHAVE = "mozz_entrada";

function marcarVista(esconder = true) {
  if (esconder) document.documentElement.dataset.entrada = "vista";
  try {
    sessionStorage.setItem(CHAVE, "1");
  } catch {
    /* sem armazenamento: vale so' ate' recarregar a pagina */
  }
}

// Fica no layout: abriu qualquer outra pagina, a visita ja' comecou e a escolha nao aparece mais.
export function MarcaEntrada() {
  const caminho = usePathname();
  useEffect(() => {
    if (caminho !== "/") marcarVista();
  }, [caminho]);
  return null;
}

export default function EntradaMozz({ apoioRoupas }: { apoioRoupas: string }) {
  function escolher(opcao: "roupas" | "joias") {
    (window as unknown as { gtag?: (...a: unknown[]) => void }).gtag?.("event", "escolha_entrada", { opcao });
    marcarVista(opcao === "roupas");
  }

  const lado = "relative flex flex-row md:flex-col flex-1 min-h-0 text-left";
  const foto = "relative flex-1 min-w-0 min-h-0";
  const texto = "flex-1 md:flex-none min-w-0 flex flex-col items-start justify-center md:justify-end gap-2.5 px-5 py-5 md:px-14 md:pt-8 md:pb-11";
  const titulo = "font-serif text-[36px] md:text-[64px] leading-[1.05]";
  const botao = "mt-2 inline-flex items-center min-h-[48px] px-6 md:px-8 text-[15px] font-semibold";

  return (
    <>
      {/* roda antes de desenhar: quem ja' escolheu nesta visita nao ve a tela piscar */}
      <script
        dangerouslySetInnerHTML={{
          __html: `try{if(sessionStorage.getItem("${CHAVE}"))document.documentElement.dataset.entrada="vista"}catch(e){}`
        }}
      />
      <noscript>
        <style>{`.entrada-mozz{display:none!important}html{overflow:auto!important}`}</style>
      </noscript>
      <div role="dialog" aria-modal="true" aria-label="Escolha roupas ou joias" className="entrada-mozz fixed inset-0 z-[80] bg-white text-mozz-black flex flex-col overflow-y-auto">
        <div className="text-center py-3 shrink-0">
          <div className="font-serif text-3xl leading-none">M</div>
          <div className="font-serif text-[14.5px] tracking-widest2">MOZZ</div>
        </div>
        <div className="flex-1 min-h-[440px] flex flex-col md:flex-row">
          <button type="button" onClick={() => escolher("roupas")} className={`${lado} bg-mozz-black text-white`}>
            <span className={foto}>
              <Image src="/capa-animale.jpg" alt="" fill priority sizes="50vw" className="object-cover object-top" />
            </span>
            <span className={texto}>
              <span className={titulo}>Roupas</span>
              <span className="text-[14px] md:text-[17px] leading-relaxed text-white/85">{apoioRoupas}</span>
              <span className={`${botao} bg-white text-mozz-black`}>Ver roupas</span>
            </span>
          </button>
          {/* <a> comum: a pagina de joias abre do zero, sem a tela de entrada sumir antes */}
          <a href="/joias" onClick={() => escolher("joias")} className={`${lado} bg-[#F5F2EA]`}>
            <span className={foto}>
              <Image src="/joias/img/capa-joias.webp" alt="" fill priority sizes="50vw" className="object-cover object-bottom" />
            </span>
            <span className={texto}>
              <span className={titulo}>Joias</span>
              <span className="text-[14px] md:text-[17px] leading-relaxed text-[#4c4a45]">Ouro com brilhantes, esmeraldas e safiras</span>
              <span className={`${botao} bg-mozz-black text-white`}>Ver joias</span>
            </span>
          </a>
        </div>
      </div>
    </>
  );
}
