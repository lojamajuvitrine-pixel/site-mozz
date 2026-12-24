import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { blackNovemberAtiva } from "@/lib/campanha";
import GradeProdutos from "@/components/GradeProdutos";
import ChipsFiltro from "@/components/ChipsFiltro";
import { generoDaMarca, listarOutlet } from "@/lib/produtos";
import { SITE_URL as siteUrl } from "@/lib/site";

// Aba "Outlet" - curadoria manual (feita no painel /admin/produtos) que reune pecas de
// QUALQUER marca ativa num so' lugar, sem tirar elas de suas paginas de marca de origem (uma
// peca marcada como outlet continua aparecendo normal em /marca/reserva, por exemplo - outlet
// e' um recorte extra, nao uma mudanca de catalogo).
export const metadata: Metadata = {
  title: "Outlet",
  description: "Peças selecionadas com condição especial na MOZZ.",
  alternates: { canonical: `${siteUrl}/outlet` }
};

export const revalidate = 30;

// 24/12/2026 (Brunno): filtro Feminino / Masculino no topo (?para=feminino|masculino).
export default async function PaginaOutlet({ searchParams }: { searchParams?: { para?: string } }) {
  // Durante a Black November (ver lib/campanha.ts) o outlet vira a vitrine /black-november -
  // quem chega pelo link antigo e' levado pra la'. Depois de 30/11 esta pagina volta ao normal.
  if (blackNovemberAtiva()) redirect("/black-november");

  const para = searchParams?.para === "feminino" ? "feminino" : searchParams?.para === "masculino" ? "masculino" : null;
  const todos = await listarOutlet();
  const produtos = todos.filter((p) => !para || generoDaMarca(p.marca) === (para === "feminino" ? "Feminino" : "Masculino"));

  return (
    <section className="py-8">
      <h1 className="font-serif text-3xl mb-1">Outlet</h1>
      <p className="text-[14.5px] text-mozz-gray mb-4">
        {produtos.length > 0
          ? `${produtos.length} ${produtos.length === 1 ? "peça" : "peças"} com condição especial`
          : "Nenhuma peça no outlet no momento. Volte em breve."}
      </p>
      {todos.length > 0 && (
        <ChipsFiltro
          ativo={para ?? "todos"}
          opcoes={[
            { chave: "todos", rotulo: "Todos", href: "/outlet" },
            { chave: "feminino", rotulo: "Feminino", href: "/outlet?para=feminino" },
            { chave: "masculino", rotulo: "Masculino", href: "/outlet?para=masculino" }
          ]}
        />
      )}
      {produtos.length > 0 && <GradeProdutos key={para ?? "todos"} produtos={produtos} />}
    </section>
  );
}
