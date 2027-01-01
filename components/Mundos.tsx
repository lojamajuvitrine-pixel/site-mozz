"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconeInstagram, INSTAGRAM_JOIAS, LINK_INSTAGRAM_JOIAS } from "@/components/InstagramJoias";
import { TIPOS_JOIA } from "@/lib/joias";

// 01/01/2027 (Brunno): cada ambiente tem a sua cara. Em cima, a troca "Joias | Roupas" (desenho do
// prototipo); embaixo dela, o topo e o rodape proprios de cada um. O menu das roupas nao aparece nas
// joias, e vice-versa. Na sacola e no painel a troca nao aparece, para nao tirar a cliente da compra.
export function ehJoias(caminho: string | null): boolean {
  return caminho === "/joias" || !!caminho?.startsWith("/joias/");
}

const MENU_JOIAS = [
  { rotulo: "Anéis", tipo: TIPOS_JOIA[0] },
  { rotulo: "Brincos", tipo: TIPOS_JOIA[1] },
  { rotulo: "Colares", tipo: TIPOS_JOIA[2] },
  { rotulo: "Pulseiras", tipo: TIPOS_JOIA[3] }
];
const linkTipo = (tipo: string) => `/joias?tipo=${encodeURIComponent(tipo)}#pecas`;

const LINK_WHATSAPP = `https://wa.me/5542988351888?text=${encodeURIComponent("Oi! Vim pela página de joias da Mozz e tenho uma dúvida.")}`;

function TrocaMundo({ joias }: { joias: boolean }) {
  const aba = "min-h-[40px] flex items-center justify-center flex-1 md:flex-none px-7 text-[14px] font-semibold";
  const apagada = "text-white hover:bg-white/10";
  return (
    <nav aria-label="Escolher joias ou roupas" className="flex md:shrink-0">
      <Link
        href="/"
        aria-current={!joias ? "true" : undefined}
        // vai direto para a pagina inicial das roupas, sem passar de novo pela tela de escolha
        onClick={() => {
          document.documentElement.dataset.entrada = "vista";
        }}
        className={`${aba} ${joias ? apagada : "bg-white text-mozz-black"}`}
      >
        Roupas
      </Link>
      <Link href="/joias" aria-current={joias ? "true" : undefined} className={`${aba} ${joias ? "bg-[#F5F2EA] text-mozz-black" : apagada}`}>
        Joias
      </Link>
    </nav>
  );
}

function TopoJoias() {
  const caminho = usePathname();
  const [ativo, setAtivo] = useState<string | null>(null);
  // marca no menu o tipo que a vitrine esta' mostrando
  useEffect(() => {
    setAtivo(caminho === "/joias" ? new URLSearchParams(window.location.search).get("tipo") : null);
    const aoEscolher = (evento: Event) => setAtivo((evento as CustomEvent<string | null>).detail);
    window.addEventListener("joias-tipo", aoEscolher);
    return () => window.removeEventListener("joias-tipo", aoEscolher);
  }, [caminho]);
  // ja' na vitrine: filtra na hora, sem recarregar a pagina
  function escolher(evento: React.MouseEvent, tipo: string) {
    if (caminho !== "/joias") return;
    evento.preventDefault();
    window.history.replaceState(null, "", linkTipo(tipo));
    window.dispatchEvent(new CustomEvent("joias-tipo", { detail: tipo }));
    document.getElementById("pecas")?.scrollIntoView({ behavior: "smooth" });
  }
  return (
    <header className="bg-[#F5F2EA] border-b border-[#9A7424]/40">
      <div className="relative max-w-[1600px] mx-auto px-4 md:px-6 flex flex-wrap md:flex-nowrap items-center justify-center md:justify-between md:gap-10">
        <Link href="/joias" aria-label="Mozz Joias, página inicial das joias" className="w-full md:w-auto text-center pt-3 md:pb-3">
          <div className="font-serif text-3xl leading-none">M</div>
          <div className="font-serif text-[14.5px] tracking-widest2 -mr-[0.25em]">MOZZ</div>
          <div className="text-[11px] tracking-[0.3em] -mr-[0.3em] uppercase text-[#7A5A17] font-semibold">Joias</div>
        </Link>
        <nav aria-label="Menu de joias" className="flex justify-center gap-6 md:gap-9 text-[15px] font-semibold">
          {MENU_JOIAS.map((m) => (
            <a key={m.rotulo} href={linkTipo(m.tipo)} onClick={(e) => escolher(e, m.tipo)} aria-current={ativo === m.tipo ? "true" : undefined} className={`min-h-[44px] flex items-center border-b-2 hover:text-[#7A5A17] ${ativo === m.tipo ? "border-[#9A7424] text-[#7A5A17]" : "border-transparent"}`}>
              {m.rotulo}
            </a>
          ))}
        </nav>
        {/* celular: @mozzjoias no canto do topo, ao lado do logo; computador: a direita, com o nome */}
        <a
          href={LINK_INSTAGRAM_JOIAS}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Instagram ${INSTAGRAM_JOIAS}`}
          className="absolute right-3 top-4 flex flex-col items-center gap-1 min-w-[44px] text-[11.5px] font-semibold text-[#7A5A17] md:static md:flex-row md:gap-2 md:min-h-[44px] md:text-[15px] hover:underline underline-offset-4"
        >
          <IconeInstagram />
          {INSTAGRAM_JOIAS}
        </a>
      </div>
    </header>
  );
}

export function TopoMundo({ faixa, roupas }: { faixa: React.ReactNode; roupas: React.ReactNode }) {
  const caminho = usePathname();
  const joias = ehJoias(caminho);
  const semTroca = !!caminho?.startsWith("/admin") || caminho === "/carrinho";
  if (semTroca) {
    return (
      <div className="sticky top-0 z-50 bg-white">
        {faixa}
        {roupas}
      </div>
    );
  }
  // -top-10: no celular a linha das abas (40px) sobe com a rolagem e so' o resto fica fixo
  return (
    <div className="sticky -top-10 md:top-0 z-50 bg-white">
      <div className="bg-mozz-black md:flex md:items-center md:justify-between md:px-6">
        <TrocaMundo joias={joias} />
        {!joias && faixa}
      </div>
      {joias ? <TopoJoias /> : roupas}
    </div>
  );
}

function RodapeJoias() {
  const titulo = "mb-2 text-white text-[14px] font-semibold";
  const link = "block py-1 hover:text-white";
  return (
    <footer className="mt-16 bg-mozz-black text-[#d6d4ce] text-[13.5px] leading-relaxed">
      <div className="max-w-[1600px] mx-auto px-6 py-10 grid sm:grid-cols-2 md:grid-cols-4 gap-8">
        <div>
          <p className="font-serif text-xl text-white mb-2">MOZZ Joias</p>
          <p>Joias em ouro, à venda somente pelo site.</p>
          <p className="mt-2">
            MAJU COMÉRCIO DE ROUPAS E ACESSÓRIOS LTDA
            <br />
            CNPJ 46.763.855/0001-75
          </p>
        </div>
        <div>
          <p className={titulo}>Joias</p>
          {MENU_JOIAS.map((m) => (
            <a key={m.rotulo} href={linkTipo(m.tipo)} className={link}>
              {m.rotulo}
            </a>
          ))}
        </div>
        <div>
          <p className={titulo}>Políticas</p>
          <Link href="/trocas" className={link}>
            Trocas e devoluções
          </Link>
          <Link href="/termos-de-uso" className={link}>
            Termos de uso
          </Link>
          <Link href="/privacidade" className={link}>
            Aviso de privacidade
          </Link>
        </div>
        <div>
          <p className={titulo}>Atendimento</p>
          <a href={LINK_WHATSAPP} target="_blank" rel="noopener noreferrer" className={link}>
            WhatsApp (42) 98835-1888
          </a>
          <a href={LINK_INSTAGRAM_JOIAS} target="_blank" rel="noopener noreferrer" className={link}>
            Instagram {INSTAGRAM_JOIAS}
          </a>
          <p className="py-1">Avenida Coronel Rogério Borba, nº 480, Reserva, PR</p>
          <p className="py-1">Seg a sex 9h às 18h · Sáb 9h às 12h</p>
          <Link href="/quem-somos" className={link}>
            Quem somos
          </Link>
        </div>
      </div>
    </footer>
  );
}

export function RodapeMundo({ roupas }: { roupas: React.ReactNode }) {
  return ehJoias(usePathname()) ? <RodapeJoias /> : <>{roupas}</>;
}
