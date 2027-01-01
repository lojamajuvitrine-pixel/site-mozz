"use client";

import { useEffect, useState } from "react";
import CartaoJoia, { FotoJoia } from "@/components/CartaoJoia";
import { JOIAS, PEDRAS_JOIA, TIPOS_JOIA, type Joia } from "@/lib/joias";

// foto de cada tipo: a primeira joia do tipo na ordem da vitrine
const CAPA_DO_TIPO: [string, Joia | undefined][] = TIPOS_JOIA.map((tipo) => [tipo, JOIAS.find((j) => j.tipo === tipo)]);

export default function VitrineJoias() {
  const [tipo, setTipo] = useState<string | null>(null);
  const [pedra, setPedra] = useState<string | null>(null);

  // /joias?tipo=Brincos abre ja' filtrado
  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search).get("tipo");
    if (pedido && TIPOS_JOIA.includes(pedido)) setTipo(pedido);
    // menu do topo das joias (components/Mundos.tsx), com a vitrine ja' aberta
    const aoEscolher = (evento: Event) => {
      setTipo((evento as CustomEvent<string>).detail);
      setPedra(null);
    };
    window.addEventListener("joias-tipo", aoEscolher);
    return () => window.removeEventListener("joias-tipo", aoEscolher);
  }, []);

  const pecas = JOIAS.filter((j) => (!tipo || j.tipo === tipo) && (!pedra || j.filtro.includes(pedra)));
  const resumo = [tipo, pedra, pecas.length === 1 ? "1 peça" : `${pecas.length} peças`].filter(Boolean).join(" · ");

  return (
    <>
      <section className="mt-10 md:mt-14">
        <h2 className="font-serif text-2xl md:text-3xl mb-5">Compre por tipo</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {CAPA_DO_TIPO.map(([nome, capa]) => (
            <button
              key={nome}
              type="button"
              aria-pressed={tipo === nome}
              onClick={() => setTipo(tipo === nome ? null : nome)}
              className={`bg-[#F5F2EA] pb-4 ${tipo === nome ? "ring-2 ring-[#9A7424]" : ""}`}
            >
              {capa && <FotoJoia joia={capa} sizes="(min-width: 768px) 25vw, 50vw" />}
              <span className="block mt-3.5 px-2 text-[15px] font-semibold leading-snug">{nome}</span>
            </button>
          ))}
        </div>
      </section>

      <section id="pecas" className="mt-10 md:mt-16 scroll-mt-48">
        <h2 className="font-serif text-2xl md:text-3xl">Peças</h2>
        <div role="group" aria-label="Filtrar por pedra" className="flex flex-wrap gap-2 mt-4">
          {PEDRAS_JOIA.map((nome) => (
            <button
              key={nome}
              type="button"
              aria-pressed={pedra === nome}
              onClick={() => setPedra(pedra === nome ? null : nome)}
              className={`min-h-[44px] px-4 border text-[14.5px] ${
                pedra === nome ? "bg-mozz-black text-white border-mozz-black" : "border-black/30"
              }`}
            >
              {nome}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 min-h-[44px] mt-2 mb-3 text-[14.5px]">
          <span aria-live="polite" className="text-mozz-gray">
            {resumo}
          </span>
          {(tipo || pedra) && (
            <button
              type="button"
              onClick={() => {
                setTipo(null);
                setPedra(null);
              }}
              className="min-h-[44px] font-semibold underline underline-offset-4"
            >
              Ver todas as peças
            </button>
          )}
        </div>
        {pecas.length === 0 ? (
          <p className="py-10 text-[16px]">Nenhuma peça com essa combinação. Tente outro tipo ou outra pedra.</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-3 gap-y-7">
            {pecas.map((j) => (
              <CartaoJoia key={j.slug} joia={j} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
