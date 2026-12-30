import type { Metadata } from "next";
import { MINIMO_PARA_MOSTRAR, resumoAvaliacoes } from "@/lib/avaliacoes";
import { notaPorExtenso } from "@/lib/avaliacoesTextos";
import { Estrelas, LinhaComentario } from "@/components/BlocoAvaliacoes";

// Todas as avaliacoes de quem comprou (30/12/2026) - ver lib/avaliacoes.ts.
export const revalidate = 300;
export const metadata: Metadata = {
  title: "Avaliações de quem comprou | Mozz",
  description: "O que dizem as pessoas que compraram na Mozz, revenda oficial de Farm, NV, Animale, Foxton e Reserva."
};

export default async function PaginaAvaliacoes() {
  const resumo = await resumoAvaliacoes();
  return (
    <section className="py-10 max-w-xl mx-auto">
      <h1 className="font-serif text-3xl mb-3">Avaliações de quem comprou</h1>
      {resumo.total < MINIMO_PARA_MOSTRAR ? (
        <p className="text-[14.5px] text-mozz-gray">Ainda estamos reunindo as primeiras avaliações de quem comprou na Mozz.</p>
      ) : (
        <>
          <div className="flex items-baseline gap-2">
            <Estrelas nota={resumo.media} className="text-[19px]" />
            <span className="text-[16px] font-semibold">{notaPorExtenso(resumo.media)} de 5</span>
          </div>
          <p className="mt-0.5 mb-2 text-[14px] text-mozz-gray">
            {resumo.total} avaliações. A nota conta todas as avaliações recebidas; cada pessoa avalia depois de receber o pedido.
          </p>
          {resumo.comentarios.map((c, i) => (
            <LinhaComentario key={i} c={c} />
          ))}
        </>
      )}
    </section>
  );
}
