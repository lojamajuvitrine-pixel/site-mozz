import type { Metadata } from "next";
import Image from "next/image";
import InstagramJoias from "@/components/InstagramJoias";
import VitrineJoias from "@/components/VitrineJoias";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Joias em ouro com brilhantes, esmeraldas e safiras",
  description: "Anéis, brincos, colares e pulseiras em ouro com brilhantes e pedras coloridas. Cote pelo WhatsApp da Mozz.",
  alternates: { canonical: `${SITE_URL}/joias` },
  openGraph: {
    title: "Joias | MOZZ",
    description: "Joias em ouro com brilhantes, esmeraldas e safiras.",
    images: [`${SITE_URL}/joias/img/capa-joias.webp`]
  }
};

export default function PaginaJoias() {
  return (
    <div>
      <section className="-mx-6 md:mx-0 md:mt-6 grid md:grid-cols-2 bg-[#F5F2EA]">
        <div className="relative h-[380px] md:h-[600px] md:order-2">
          <Image
            src="/joias/img/capa-joias.webp"
            alt="Colar de safiras e brilhantes no pescoço"
            fill
            priority
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover object-bottom"
          />
        </div>
        <div className="flex flex-col items-start justify-center gap-4 px-6 md:px-14 py-9">
          <h1 className="font-serif text-[36px] md:text-[56px] leading-[1.08]">Joias em ouro com brilhantes e pedras coloridas</h1>
          <p className="text-[16px] leading-relaxed text-[#4c4a45] max-w-[36ch]">
            Anéis, brincos, colares e pulseiras, com o peso do ouro e os quilates das pedras em cada peça.
          </p>
          <a href="#pecas" className="mt-1 bg-mozz-black text-white text-[15px] font-semibold px-8 py-4">
            Ver as peças
          </a>
        </div>
      </section>
      <VitrineJoias />
      <InstagramJoias />
    </div>
  );
}
