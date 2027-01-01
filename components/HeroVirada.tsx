import Image from "next/image";
import Link from "next/link";
import ContagemRegressiva from "@/components/black-friday/ContagemRegressiva";
import { formatarPreco } from "@/lib/formato";
import type { Produto } from "@/lib/produtos";
import { foxton60Ativa, percentualDaMarca, RELAMPAGO_FIM, RELAMPAGO_PERCENTUAL } from "@/lib/relampago";

// 31/12/2026 (Brunno: "melhore bem esse banner" e "a Reserva esta' com 60%, ali esta' tudo pela
// metade"): banner proprio da Virada Mozz na pagina inicial. Mostra os DOIS descontos com o mesmo
// peso (50% nas quatro marcas, 60% na Reserva), a contagem ate' o fim e pecas de verdade com o
// de/por. So' aparece enquanto a campanha de site inteiro estiver no ar (app/page.tsx).
// Preco sem centavos quando o valor e' inteiro (Brunno: "nao quero centavos") - cabe no cartao estreito.
function precoCurto(valor: number): string {
  return Number.isInteger(valor) ? `R$ ${valor.toLocaleString("pt-BR")}` : formatarPreco(valor);
}

export default function HeroVirada({ pecas }: { pecas: Produto[] }) {
  const foxton60 = foxton60Ativa();
  const blocos = [
    { percentual: RELAMPAGO_PERCENTUAL, marcas: foxton60 ? "Farm, NV e Animale" : "Farm, NV, Animale e Foxton", href: "/relampago" },
    { percentual: percentualDaMarca("Reserva"), marcas: foxton60 ? "Reserva, leve 3 e ganhe mais 15%. Foxton até sábado, 12h" : "Toda a Reserva, leve 3 e ganhe mais 15%", href: foxton60 ? "/relampago?para=masculino" : "/marca/reserva" }
  ];

  return (
    <section className="-mx-6 md:mx-0 md:mt-6 bg-mozz-black text-white overflow-hidden md:grid md:grid-cols-[5fr_7fr] md:items-center">
      <div className="px-5 pt-9 pb-6 md:px-12 md:py-14 flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <p className="text-[12px] md:text-[13px] tracking-[0.3em] uppercase text-[#E3C98C]">Só até domingo, 23h59</p>
          <h1 className="font-serif text-[44px] leading-[1.02] md:text-[58px]">
            {/* 31/12/2026 (Brunno): "onde estiver liquidacao vamos usar sale" */}
            Sale de Virada
          </h1>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {blocos.map((b) => (
            <Link key={b.marcas} href={b.href} className="border border-[#E3C98C]/45 bg-white/[0.04] px-4 pt-3 pb-4 flex flex-col gap-2 md:gap-4">
              <p className="flex items-stretch gap-1.5 text-[#E3C98C]">
                <span className="font-serif font-semibold text-[68px] md:text-[88px] leading-[0.9]">{b.percentual}</span>
                <span className="flex flex-col justify-between pt-1 pb-1.5 md:pt-2 md:pb-2.5">
                  <span className="font-serif font-semibold text-[30px] md:text-[38px] leading-none">%</span>
                  <span className="text-[11px] md:text-[12px] font-semibold tracking-[0.2em] uppercase">off</span>
                </span>
              </p>
              <p className="text-[13.5px] md:text-[15px] leading-snug text-white/90">{b.marcas}</p>
            </Link>
          ))}
        </div>

        <Link href="/relampago" className="bg-white text-mozz-black text-center text-[15px] font-semibold px-6 py-4">
          Ver todas as peças
        </Link>

        <div className="flex flex-col gap-2">
          <p className="text-[11.5px] tracking-[0.25em] uppercase text-white/60">Termina em</p>
          <ContagemRegressiva alvo={RELAMPAGO_FIM} />
        </div>
        <p className="text-[12.5px] leading-relaxed text-white/65 text-center md:text-left">
          <span className="block">No Pix ou parcelado no cartão, com os juros do cartão</span>
          <span className="block">PAC R$ 20 para todo o Brasil</span>
        </p>
      </div>

      {pecas.length > 0 && (
        <div className="pb-8 md:pb-0 md:pr-10 flex flex-col gap-3">
          <p className="px-5 md:px-0 text-[11.5px] tracking-[0.25em] uppercase text-white/60">Destaques do sale</p>
          <ul className="flex md:grid md:grid-cols-3 gap-3 md:gap-4 overflow-x-auto md:overflow-visible px-5 md:px-0 snap-x scroll-pl-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {pecas.map((p, i) => (
              <li key={p.id} className={`w-[156px] md:w-auto shrink-0 snap-start ${i >= 3 ? "md:hidden" : ""}`}>
                <Link href={`/produto/${p.id}`} className="block">
                  <div className="relative aspect-[3/4] bg-neutral-800">
                    {p.imagem && (
                      <Image src={p.imagem} alt={p.nome} fill sizes="(min-width: 768px) 18vw, 156px" className="object-cover object-top" />
                    )}
                    <span className="absolute left-0 top-0 bg-[#E3C98C] text-mozz-black text-[11px] font-bold tracking-wide px-2 py-1">
                      {percentualDaMarca(p.marca)}% OFF
                    </span>
                  </div>
                  <p className="mt-2 text-[10.5px] tracking-[0.2em] uppercase text-[#E3C98C]">{p.marca}</p>
                  <p className="text-[13px] text-white/90 truncate">{p.nome}</p>
                  <p className="mt-0.5 flex items-baseline gap-2 whitespace-nowrap">
                    {p.precoOriginal && <span className="text-[12px] text-white/55 line-through">{precoCurto(p.precoOriginal)}</span>}
                    <span className="text-[16px] font-semibold">{precoCurto(p.preco)}</span>
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
