import type { Metadata } from "next";
import GradeProdutos from "@/components/GradeProdutos";
import ChipsFiltro from "@/components/ChipsFiltro";
import { generoDaMarca, listarReveillon } from "@/lib/produtos";
import { SITE_URL as siteUrl } from "@/lib/site";

// Pagina do Reveillon (20/12/2026, aprovada pelo Brunno): pecas brancas e de festa, Para ela e
// Para ele. ?para=ela|ele filtra um bloco so'.
export const metadata: Metadata = {
  title: "Réveillon",
  description: "Branco para a virada: peças NV, Animale, Farm, Foxton e Reserva na MOZZ, revenda oficial.",
  alternates: { canonical: `${siteUrl}/reveillon` }
};

export const revalidate = 30;

export default async function PaginaReveillon({ searchParams }: { searchParams?: { para?: string } }) {
  const para = searchParams?.para === "ela" ? "ela" : searchParams?.para === "ele" ? "ele" : null;
  const pecas = await listarReveillon();
  const ela = pecas.filter((p) => generoDaMarca(p.marca) === "Feminino");
  const ele = pecas.filter((p) => generoDaMarca(p.marca) === "Masculino");

  return (
    <section className="py-8">
      <h1 className="font-serif text-3xl mb-1">Branco para a virada</h1>
      <p className="text-[14.5px] text-mozz-gray mb-4">Peças brancas para o Réveillon. Retire na loja em Reserva até 30/12.</p>
      <ChipsFiltro
        ativo={para ?? "todos"}
        opcoes={[
          { chave: "todos", rotulo: "Todos", href: "/reveillon" },
          { chave: "ela", rotulo: "Para ela", href: "/reveillon?para=ela" },
          { chave: "ele", rotulo: "Para ele", href: "/reveillon?para=ele" }
        ]}
      />
      {para !== "ele" && ela.length > 0 && (
        <div className="mb-10">
          <h2 className="font-serif text-2xl mb-3">Para ela</h2>
          <GradeProdutos produtos={ela} />
        </div>
      )}
      {para !== "ela" && ele.length > 0 && (
        <div>
          <h2 className="font-serif text-2xl mb-3">Para ele</h2>
          <GradeProdutos produtos={ele} />
        </div>
      )}
    </section>
  );
}
