import type { Metadata } from "next";
import GradeProdutos from "@/components/GradeProdutos";
import ChipsFiltro from "@/components/ChipsFiltro";
import { MARCA_RELOGIOS, generoDaMarca, listarProdutos } from "@/lib/produtos";
import { SITE_URL as siteUrl } from "@/lib/site";
import { avisoNatal, natalAtivo } from "@/lib/campanha";

// Departamento "Presentes" (29/11/2026, para o Natal): por faixa de preco e por genero.
// ?faixa=ate-200|ate-400|especiais  ?para=ela|ele
export const metadata: Metadata = {
  title: "Presentes",
  description: "Ideias de presente na MOZZ por faixa de preço - para ela e para ele.",
  alternates: { canonical: `${siteUrl}/presentes` }
};

export const revalidate = 30;

const FAIXAS: Record<string, { rotulo: string; cabe: (preco: number) => boolean }> = {
  "ate-200": { rotulo: "Até R$ 200", cabe: (p) => p <= 200 },
  "ate-400": { rotulo: "Até R$ 400", cabe: (p) => p > 200 && p <= 400 },
  especiais: { rotulo: "Especiais", cabe: (p) => p > 400 }
};

export default async function PaginaPresentes({ searchParams }: { searchParams?: { faixa?: string; para?: string } }) {
  const faixa = searchParams?.faixa && FAIXAS[searchParams.faixa] ? searchParams.faixa : null;
  const para = searchParams?.para === "ela" ? "Feminino" : searchParams?.para === "ele" ? "Masculino" : null;
  const produtos = (await listarProdutos()).filter(
    (p) => p.marca !== MARCA_RELOGIOS && (!faixa || FAIXAS[faixa].cabe(p.preco)) && (!para || generoDaMarca(p.marca) === para)
  );
  const chaveAtiva = faixa ?? (para === "Feminino" ? "ela" : para === "Masculino" ? "ele" : "todos");

  return (
    <section className="py-8">
      <h1 className="font-serif text-3xl mb-1">Presentes</h1>
      <p className="text-[14.5px] text-mozz-gray mb-4">Escolha pelo valor ou por quem vai ganhar.</p>
      {natalAtivo() && <p className="text-[13px] text-mozz-black mb-4 border border-black/15 px-3 py-2 inline-block">{avisoNatal()}</p>}
      <ChipsFiltro
        ativo={chaveAtiva}
        opcoes={[
          { chave: "todos", rotulo: "Todos", href: "/presentes" },
          { chave: "ate-200", rotulo: "Até R$ 200", href: "/presentes?faixa=ate-200" },
          { chave: "ate-400", rotulo: "Até R$ 400", href: "/presentes?faixa=ate-400" },
          { chave: "especiais", rotulo: "Especiais", href: "/presentes?faixa=especiais" },
          { chave: "ela", rotulo: "Para ela", href: "/presentes?para=ela" },
          { chave: "ele", rotulo: "Para ele", href: "/presentes?para=ele" }
        ]}
      />
      <GradeProdutos produtos={produtos} />
    </section>
  );
}
