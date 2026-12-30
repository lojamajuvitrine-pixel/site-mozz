import Link from "next/link";
import { MINIMO_PARA_MOSTRAR, resumoAvaliacoes, type ComentarioPublico } from "@/lib/avaliacoes";
import { notaPorExtenso } from "@/lib/avaliacoesTextos";

// Bloco "avaliacoes de quem comprou na Mozz" (30/12/2026) - pagina da peca e pagina inicial.
// So' aparece com MINIMO_PARA_MOSTRAR avaliacoes ou mais; antes disso nao mostra nada. A media
// conta todas as notas recebidas; os comentarios sao so' os aprovados no painel.
export function Estrelas({ nota, className = "" }: { nota: number; className?: string }) {
  const cheias = Math.max(0, Math.min(5, Math.round(nota)));
  return (
    <span className={`tracking-[2px] ${className}`} aria-label={`${notaPorExtenso(nota)} de 5 estrelas`}>
      <span className="text-mozz-black">{"★".repeat(cheias)}</span>
      <span className="text-black/20">{"★".repeat(5 - cheias)}</span>
    </span>
  );
}

export function LinhaComentario({ c }: { c: ComentarioPublico }) {
  return (
    <div className="py-3 border-t border-black/10">
      <Estrelas nota={c.nota} className="text-[13px]" />
      <p className="mt-1 text-[14px] leading-relaxed">“{c.comentario}”</p>
      <p className="mt-1 text-[12.5px] text-mozz-gray">
        {[c.nome, c.cidade].filter(Boolean).join(", ")}
        {c.quando ? ` · ${c.quando}` : ""}
      </p>
    </div>
  );
}

export default async function BlocoAvaliacoes({ className = "" }: { className?: string }) {
  const resumo = await resumoAvaliacoes();
  if (resumo.total < MINIMO_PARA_MOSTRAR) return null;
  return (
    <section className={`max-w-xl ${className}`} aria-label="Avaliações de quem comprou na Mozz">
      <div className="flex items-baseline gap-2">
        <Estrelas nota={resumo.media} className="text-[17px]" />
        <span className="text-[15px] font-semibold">{notaPorExtenso(resumo.media)} de 5</span>
      </div>
      <p className="mt-0.5 mb-3 text-[13.5px] text-mozz-gray">{resumo.total} avaliações de quem comprou na Mozz</p>
      {resumo.comentarios.slice(0, 2).map((c, i) => (
        <LinhaComentario key={i} c={c} />
      ))}
      <Link href="/avaliacoes" className="mt-2 inline-block text-[13.5px] underline underline-offset-4">
        Ver todas as avaliações
      </Link>
    </section>
  );
}
