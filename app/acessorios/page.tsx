import type { Metadata } from "next";
import GradeProdutos from "@/components/GradeProdutos";
import { listarProdutos } from "@/lib/produtos";
import { ehAcessorio } from "@/lib/departamentos";
import { SITE_URL as siteUrl } from "@/lib/site";

// Departamento "Acessorios" (29/11/2026): bolsas, cintos, garrafas, meias, cuecas, calcados -
// de qualquer genero. ?departamento=Bolsas (etc.) marca o filtro, como no Feminino/Masculino.
export const metadata: Metadata = {
  title: "Acessórios",
  description: "Bolsas, cintos, garrafas, meias e mais na MOZZ.",
  alternates: { canonical: `${siteUrl}/acessorios` }
};

export const revalidate = 30;

export default async function PaginaAcessorios() {
  const produtos = (await listarProdutos()).filter(ehAcessorio);

  return (
    <section className="py-8">
      <h1 className="font-serif text-3xl mb-6">Acessórios</h1>
      <GradeProdutos produtos={produtos} />
    </section>
  );
}
