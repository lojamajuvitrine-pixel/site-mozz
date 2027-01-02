import Image from "next/image";
import { LEVE3_MINIMO, LEVE3_PERCENTUAL, participaLeve3 } from "@/lib/leve3Reserva";
import { percentualDaMarca } from "@/lib/relampago";

// 02/01/2027 (Brunno aprovou a arte, 8h28: "nosso site e' mais minimalista"): banner da oferta no
// topo das paginas da Reserva e da Foxton. Sai sozinho com o sale.
const FOTOS: Record<string, string> = {
  Reserva: "/marketing/leve3/reserva.jpg",
  Foxton: "/marketing/leve3/foxton.jpg"
};

export default function BannerLeve3({ marca }: { marca: string }) {
  const foto = FOTOS[marca];
  if (!foto || !participaLeve3({ marca } as Parameters<typeof participaLeve3>[0])) return null;
  return (
    <div className="-mx-6 md:mx-0 mb-6 md:mb-8 bg-mozz-stone md:grid md:grid-cols-2 md:items-stretch">
      <div className="relative aspect-[2/1] md:order-2 md:aspect-auto md:h-[400px]">
        <Image src={foto} alt={`Três camisetas ${marca}`} fill priority sizes="(max-width: 768px) 100vw, 50vw" className="object-cover object-top" />
      </div>
      <div className="px-6 py-5 md:px-12 flex flex-col justify-center gap-2 md:gap-4">
        <p className="text-[28px] md:text-[46px] font-medium leading-[1.06] tracking-[-0.035em]">
          Leve {LEVE3_MINIMO},
          <br />
          ganhe mais {LEVE3_PERCENTUAL}%
        </p>
        <p className="text-[14.5px] md:text-[16px] text-mozz-gray">
          {marca} com {percentualDaMarca(marca)}% off, até domingo
        </p>
      </div>
    </div>
  );
}
