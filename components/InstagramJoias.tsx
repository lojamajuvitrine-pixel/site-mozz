// Instagram proprio das joias (01/01/2027, pedido do Brunno: deixar em evidencia).
export const INSTAGRAM_JOIAS = "@mozzjoias";
export const LINK_INSTAGRAM_JOIAS = "https://instagram.com/mozzjoias";

export function IconeInstagram({ tamanho = 22 }: { tamanho?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="16.9" cy="7.1" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

// Bloco no fim da vitrine e de cada joia
export default function InstagramJoias() {
  return (
    <section className="-mx-6 md:mx-0 mt-14 md:mt-20 bg-[#F5F2EA] border-y md:border border-[#9A7424]/40 px-6 py-10 md:py-14 flex flex-col items-center gap-3 text-center">
      <span className="text-[#7A5A17]">
        <IconeInstagram tamanho={34} />
      </span>
      <h2 className="font-serif text-[32px] md:text-[44px] leading-tight">{INSTAGRAM_JOIAS}</h2>
      <p className="text-[15.5px] leading-relaxed text-[#4c4a45]">Acompanhe as joias da Mozz no Instagram</p>
      <a
        href={LINK_INSTAGRAM_JOIAS}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 min-h-[50px] inline-flex items-center bg-mozz-black text-white text-[15px] font-semibold px-8"
      >
        Seguir no Instagram
      </a>
    </section>
  );
}
