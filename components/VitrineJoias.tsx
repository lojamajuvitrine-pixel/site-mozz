"use client";

import { useEffect, useState } from "react";
import CartaoJoia from "@/components/CartaoJoia";
import { JOIAS, PEDRAS_JOIA, TIPOS_JOIA } from "@/lib/joias";

// 01/01/2027 (Brunno): sem o bloco "Compre por tipo" - o tipo ja' se escolhe no menu do topo.
export default function VitrineJoias() {
  const [tipo, setTipo] = useState<string | null>(null);
  const [pedra, setPedra] = useState<string | null>(null);

  // /joias?tipo=Brincos abre ja' filtrado
  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search).get("tipo");
    if (pedido && TIPOS_JOIA.includes(pedido)) setTipo(pedido);
    // menu do topo das joias (components/Mundos.tsx), com a vitrine ja' aberta
    const aoEscolher = (evento: Event) => {
      setTipo((evento as CustomEvent<string | null>).detail);
      setPedra(null);
    };
    window.addEventListener("joias-tipo", aoEscolher);
    return () => window.removeEventListener("joias-tipo", aoEscolher);
  }, []);

  const pecas = JOIAS.filter((j) => (!tipo || j.tipo === tipo) && (!pedra || j.filtro.includes(pedra)));
  const resumo = [tipo, pedra, pecas.length === 1 ? "1 peça" : `${pecas.length} peças`].filter(Boolean).join(" · ");

  return (
    <>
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
                window.history.replaceState(null, "", "/joias");
                // avisa a vitrine e o menu do topo ao mesmo tempo
                window.dispatchEvent(new CustomEvent("joias-tipo", { detail: null }));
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
