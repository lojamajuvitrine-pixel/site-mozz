import type { Metadata } from "next";
import GradeProdutos from "@/components/GradeProdutos";
import ChipsFiltro from "@/components/ChipsFiltro";
import { generoDaMarca, listarProdutos } from "@/lib/produtos";
import { SITE_URL as siteUrl } from "@/lib/site";

// Departamento "Novidades" (29/11/2026): pecas da colecao atual (marcadas como novas no sync
// do Bling - colecao VER26). ?genero=feminino|masculino filtra.
export const metadata: Metadata = {
  title: "Novidades",
  description: "As peças que acabaram de chegar na MOZZ - Farm, Animale, NV, Reserva e Foxton.",
  alternates: { canonical: `${siteUrl}/novidades` }
};

export const revalidate = 30;

export default async function PaginaNovidades({ searchParams }: { searchParams?: { genero?: string } }) {
  const genero = searchParams?.genero === "feminino" ? "Feminino" : searchParams?.genero === "masculino" ? "Masculino" : null;
  const produtos = (await listarProdutos()).filter((p) => p.novo && (!genero || generoDaMarca(p.marca) === genero));

  return (
    <section className="py-8">
      <h1 className="font-serif text-3xl mb-4">Novidades</h1>
      <ChipsFiltro
        ativo={genero ?? "todas"}
        opcoes={[
          { chave: "todas", rotulo: "Todas", href: "/novidades" },
          { chave: "Feminino", rotulo: "Feminino", href: "/novidades?genero=feminino" },
          { chave: "Masculino", rotulo: "Masculino", href: "/novidades?genero=masculino" }
        ]}
      />
      <GradeProdutos produtos={produtos} />
    </section>
  );
}
