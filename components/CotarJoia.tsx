"use client";

import { useEffect, useState } from "react";
import { linkCotacao, type Joia } from "@/lib/joias";
import { registrarVisita } from "@/lib/trafego";

const AROS = [12, 14, 16, 18, 20, 22];

// Escolha do aro (so' anel), bloco da cotacao e barra fixa do celular. O clique no WhatsApp ja' e'
// contado pelo vigia geral (components/RastreioWhatsapp.tsx).
export default function CotarJoia({ joia }: { joia: Joia }) {
  const anel = joia.tipo === "Anéis e alianças";
  const [aro, setAro] = useState<number | null>(null);
  const [guia, setGuia] = useState(false);
  const link = linkCotacao(joia, anel ? aro : null);

  useEffect(() => {
    registrarVisita("ver_peca", joia.nome);
  }, [joia.nome]);

  return (
    <>
      {anel && (
        <div>
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-[15px] font-semibold">{aro ? `Aro ${aro}` : "Qual é o seu aro?"}</span>
            <button type="button" aria-expanded={guia} onClick={() => setGuia(!guia)} className="min-h-[44px] text-[14px] underline underline-offset-4">
              Não sei meu aro
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {AROS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={aro === n}
                onClick={() => setAro(aro === n ? null : n)}
                className={`w-12 h-12 border text-[15px] ${aro === n ? "bg-mozz-black text-white border-mozz-black" : "border-black/30"}`}
              >
                {n}
              </button>
            ))}
          </div>
          {guia && (
            <div className="mt-4 bg-[#F5F2EA] px-5 py-4 text-[14px] leading-relaxed">
              <p className="mb-2">
                Passe um barbante em volta do dedo, marque onde as pontas se encontram e meça com uma régua. O aro é essa medida em
                milímetros, menos 40.
              </p>
              {AROS.map((n) => (
                <p key={n} className="flex justify-between border-t border-black/10 py-1.5">
                  <span>Aro {n}</span>
                  <span>{n + 40} mm de volta</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="bg-[#F5F2EA] p-5 flex flex-col gap-3.5">
        <div>
          <p className="text-[20px] font-semibold">Preço sob consulta</p>
          <p className="mt-1 text-[15px] leading-relaxed text-[#4c4a45]">
            O valor acompanha a cotação do ouro. Você recebe o preço do dia no WhatsApp, sem compromisso.
          </p>
        </div>
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[56px] flex items-center justify-center bg-mozz-black text-white text-[16px] font-semibold"
        >
          Cotar esta joia no WhatsApp
        </a>
        <p aria-live="polite" className="text-[14px] leading-relaxed text-[#4c4a45]">
          {anel && !aro
            ? "Se já souber o aro, escolha antes: ele vai junto na mensagem. A disponibilidade do aro é confirmada na cotação."
            : "A mensagem já vai com o nome e a referência da peça."}
        </p>
      </div>

      <div className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-black/10 px-4 py-2.5 z-30">
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[50px] flex items-center justify-center bg-mozz-black text-white text-[16px] font-semibold"
        >
          Cotar esta joia
        </a>
      </div>
    </>
  );
}
