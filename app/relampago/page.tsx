import type { Metadata } from "next";
import { redirect } from "next/navigation";
import GradeProdutos from "@/components/GradeProdutos";
import ChipsFiltro from "@/components/ChipsFiltro";
import ContagemRegressiva from "@/components/black-friday/ContagemRegressiva";
import { generoDaMarca, listarRelampago } from "@/lib/produtos";
import { foxton60Ativa, relampagoAtivo, RELAMPAGO_FIM } from "@/lib/relampago";

// Relampago de 60% (24 e 25/12/2026, aprovada pelo Brunno). Depois do fim manda para o /outlet.
export const metadata: Metadata = {
  title: "Sale de Virada Mozz: 50% off e Reserva com 60% off",
  description: "Farm, NV, Animale e Foxton pela metade do preço e Reserva com 60% off na MOZZ. Só até domingo, 23h59.",
  robots: { index: false }
};

export const dynamic = "force-dynamic";

export default async function PaginaRelampago({ searchParams }: { searchParams?: { para?: string } }) {
  if (!relampagoAtivo()) redirect("/outlet");
  const para = searchParams?.para === "feminino" ? "feminino" : searchParams?.para === "masculino" ? "masculino" : null;
  // 31/12/2026: site inteiro na campanha - as pecas de maior valor primeiro
  const pecas = (await listarRelampago()).sort((a, b) => b.preco - a.preco);
  const mostrar = pecas.filter((p) => !para || generoDaMarca(p.marca) === (para === "feminino" ? "Feminino" : "Masculino"));

  return (
    <section className="py-8">
      <h1 className="font-serif text-3xl mb-1">Sale de Virada</h1>
      <p className="text-[14.5px] text-mozz-gray mb-1">
        {foxton60Ativa()
          ? "Farm, NV e Animale com 50% off e Reserva com 60% off até domingo, 23h59. Foxton com 60% off só até sábado, 12h."
          : "Farm, NV, Animale e Foxton com 50% off. Reserva com 60% off. Só até domingo, 23h59."}
      </p>
      <p className="text-[14.5px] text-mozz-gray mb-3">Pague no Pix ou parcele no cartão: no parcelado, os juros do cartão ficam por conta de quem compra. PAC por R$ 20 para todo o Brasil.</p>
      <p className="inline-block bg-mozz-black text-white text-[14px] px-3 py-2 mb-4">
        Termina em <ContagemRegressiva alvo={RELAMPAGO_FIM} compacta />
      </p>
      <ChipsFiltro
        ativo={para ?? "todos"}
        opcoes={[
          { chave: "todos", rotulo: "Todos", href: "/relampago" },
          { chave: "feminino", rotulo: "Feminino", href: "/relampago?para=feminino" },
          { chave: "masculino", rotulo: "Masculino", href: "/relampago?para=masculino" }
        ]}
      />
      <GradeProdutos key={para ?? "todos"} produtos={mostrar} />
    </section>
  );
}
