import Image from "next/image";
import Link from "next/link";
import type { Joia } from "@/lib/joias";

// Foto quadrada da joia: as fotos de fundo branco entram sobre o marfim da area de joias.
export function FotoJoia({ joia, indice = 0, sizes, prioridade = false }: { joia: Joia; indice?: number; sizes: string; prioridade?: boolean }) {
  const clara = joia.fundoBranco && indice === 0;
  return (
    <div className="relative aspect-square overflow-hidden bg-[#F5F2EA]">
      <Image
        src={joia.fotos[indice]}
        alt={indice === 0 ? joia.nome : `${joia.nome}, outra foto`}
        fill
        sizes={sizes}
        priority={prioridade}
        className={`object-cover ${clara ? "mix-blend-multiply" : ""}`}
      />
    </div>
  );
}

export default function CartaoJoia({ joia }: { joia: Joia }) {
  return (
    <Link href={`/joias/${joia.slug}`} className="flex flex-col gap-1">
      <FotoJoia joia={joia} sizes="(min-width: 1024px) 25vw, 50vw" />
      <span className="mt-2 text-[13px] font-medium text-[#7A5A17]">
        {joia.ouro} · {joia.total}
      </span>
      <span className="text-[15px] leading-snug">{joia.nome}</span>
      <span className="text-[14px] text-mozz-gray">Preço sob consulta</span>
      <span className="text-[14.5px] font-semibold underline underline-offset-4">Ver e cotar</span>
    </Link>
  );
}
