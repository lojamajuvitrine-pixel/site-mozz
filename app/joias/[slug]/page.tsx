import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CartaoJoia, { FotoJoia } from "@/components/CartaoJoia";
import InstagramJoias from "@/components/InstagramJoias";
import CotarJoia from "@/components/CotarJoia";
import { acharJoia, combinaCom, JOIAS, SOBRE_PEDRAS } from "@/lib/joias";
import { SITE_URL } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return JOIAS.map((j) => ({ slug: j.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const joia = acharJoia(params.slug);
  if (!joia) return {};
  const descricao = `${joia.texto} Cote pelo WhatsApp da Mozz.`;
  return {
    title: `${joia.nome} em ${joia.ouro.toLowerCase()}`,
    description: descricao,
    alternates: { canonical: `${SITE_URL}/joias/${joia.slug}` },
    openGraph: { title: `${joia.nome} | MOZZ`, description: descricao, images: [`${SITE_URL}${joia.fotos[0]}`] }
  };
}

// So' entra aqui o que a lei ja' garante ou o que a loja combina na conversa. Seguro, lacre, entrega
// com assinatura, certificado e garantia ficam de fora ate' o Brunno confirmar cada um.
const SELOS = [
  "Você só paga depois de aprovar o valor",
  "Nota fiscal da compra",
  "Se a joia não chegar, você recebe outra igual ou o dinheiro de volta",
  "7 dias para desistir depois de receber"
];

const PASSOS = [
  ["Você cota", "A mensagem já vai com o nome e a referência. A Mozz responde com o preço do dia e a disponibilidade."],
  ["Você tira as dúvidas", "Pergunte sobre o teor do ouro, as medidas, o certificado e a garantia da peça. Se for anel, conferimos o aro com você."],
  ["Você aprova e paga", "O pagamento só acontece depois que você aceita o valor. A compra sai com nota fiscal."],
  ["Você recebe", "A forma de envio e o prazo para a sua cidade são combinados antes do pagamento, e você acompanha a entrega."]
];

const PERGUNTAS = [
  ["Por que o preço não aparece aqui?", "O ouro muda de preço todo dia, e a joia acompanha. Na cotação você recebe o valor do dia."],
  ["Cotar me obriga a comprar?", "Não. A cotação serve para você saber o valor e tirar dúvidas."],
  ["Posso devolver?", "Sim. Compra pela internet pode ser devolvida em até 7 dias depois do recebimento, com o valor de volta."],
  ["Em quanto tempo chega?", "Depende da peça e da sua cidade. O prazo vai junto na cotação, antes de você pagar."]
];

export default function PaginaJoia({ params }: { params: { slug: string } }) {
  const joia = acharJoia(params.slug);
  if (!joia) notFound();
  const titulo = "font-serif text-2xl md:text-3xl mb-5";
  const ficha: [string, string][] = [
    ["Referência", joia.ref],
    ["Tipo", joia.tipo],
    ["Metal", joia.ouro],
    ["Peso do ouro", joia.peso],
    ...joia.pedras,
    ...(joia.pedras.length > 1 ? ([["Total em pedras", joia.total]] as [string, string][]) : []),
    ["Lapidação", joia.lapidacao]
  ];

  return (
    <div className="pb-16 md:pb-0">
      <div className="md:mt-6 grid md:grid-cols-2 gap-6 md:gap-14 items-start">
        <div className="-mx-6 md:mx-0 flex md:flex-col gap-2 overflow-x-auto snap-x md:sticky md:top-40">
          {joia.fotos.map((f, i) => (
            <div key={f} className={`snap-start shrink-0 md:w-full ${joia.fotos.length > 1 ? "w-[88%]" : "w-full"}`}>
              <FotoJoia joia={joia} indice={i} prioridade={i === 0} sizes="(min-width: 768px) 50vw, 100vw" />
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2.5">
            <nav aria-label="Você está em" className="text-[14px] text-mozz-gray">
              <Link href="/joias" className="underline underline-offset-4">
                Joias
              </Link>{" "}
              / {joia.tipo}
            </nav>
            <h1 className="font-serif text-[32px] md:text-[44px] leading-[1.12]">{joia.nome}</h1>
            <p className="text-[18px] leading-snug text-[#7A5A17]">{joia.frase}</p>
            <p className="text-[16px] leading-relaxed">{joia.texto}</p>
          </div>

          <dl className="grid grid-cols-3 border-y border-black/15 divide-x divide-black/15">
            {[
              ["Metal", joia.ouro],
              ["Peso do ouro", joia.peso],
              ["Total em pedras", joia.total]
            ].map(([rotulo, valor]) => (
              <div key={rotulo} className="py-3.5 px-2 first:pl-0">
                <dt className="text-[13px] text-mozz-gray">{rotulo}</dt>
                <dd className="mt-1 text-[15.5px] font-semibold leading-snug">{valor}</dd>
              </div>
            ))}
          </dl>

          <CotarJoia joia={joia} />

          <ul className="flex flex-col gap-2.5 text-[15px] leading-snug">
            {SELOS.map((s) => (
              <li key={s} className="flex gap-2.5">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#7A5A17" strokeWidth="2" aria-hidden="true" className="shrink-0">
                  <path d="M4 12.5l5 5L20 6.5" />
                </svg>
                {s}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-14 md:mt-20 grid md:grid-cols-2 gap-10 md:gap-14">
        <section>
          <h2 className={titulo}>Ficha da peça</h2>
          <dl className="border-t border-black/15 text-[15px]">
            {ficha.map(([rotulo, valor]) => (
              <div key={rotulo} className="flex gap-4 py-3 border-b border-black/15">
                <dt className="w-[128px] shrink-0 text-mozz-gray">{rotulo}</dt>
                <dd>{valor}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2 className={titulo}>{joia.filtro.length > 1 ? "As pedras desta joia" : "A pedra desta joia"}</h2>
          <div className="border-t border-black/15">
            {[...joia.filtro.map((f) => SOBRE_PEDRAS[f]), { nome: "No dia a dia", texto: "Coloque a joia por último, depois do creme e do perfume. Guarde em separado, para uma peça não riscar a outra." }].map((g) => (
              <div key={g.nome} className="py-4 border-b border-black/15">
                <h3 className="text-[16.5px] font-semibold mb-1.5">{g.nome}</h3>
                <p className="text-[15px] leading-relaxed text-[#4c4a45]">{g.texto}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="mt-14 md:mt-20">
        <h2 className={titulo}>Da cotação até a sua mão</h2>
        <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-7">
          {PASSOS.map(([t, x], i) => (
            <li key={t} className="border-t border-mozz-black pt-3.5">
              <p className="text-[16.5px] font-semibold mb-1.5">
                {i + 1}. {t}
              </p>
              <p className="text-[15px] leading-relaxed text-[#4c4a45]">{x}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-14 md:mt-20 grid md:grid-cols-2 gap-10 md:gap-14">
        <section>
          <h2 className={titulo}>Quem vende para você</h2>
          <p className="text-[16px] leading-relaxed max-w-[58ch]">
            A Mozz é uma loja de Reserva, no Paraná, com endereço, vitrine e equipe. As joias são vendidas só pela internet, com o mesmo
            atendimento.
          </p>
          <Link href="/quem-somos" className="inline-block mt-3 text-[15px] font-semibold underline underline-offset-4">
            Conhecer a loja
          </Link>
        </section>
        <section>
          <h2 className={titulo}>Perguntas de quem vai comprar</h2>
          <div className="border-t border-black/15">
            {PERGUNTAS.map(([p, r]) => (
              <details key={p} className="border-b border-black/15">
                <summary className="py-3.5 text-[15.5px] font-semibold cursor-pointer">{p}</summary>
                <p className="pb-4 text-[15px] leading-relaxed text-[#4c4a45]">{r}</p>
              </details>
            ))}
          </div>
        </section>
      </div>

      <section className="mt-14 md:mt-20">
        <h2 className={titulo}>Combine com</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-7">
          {combinaCom(joia).map((j) => (
            <CartaoJoia key={j.slug} joia={j} />
          ))}
        </div>
      </section>

      <InstagramJoias />
    </div>
  );
}
