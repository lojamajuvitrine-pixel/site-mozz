import type { Produto } from "@/lib/produtos";
import { produtosRelacionados } from "@/lib/produtos";
import ProductCard from "@/components/ProductCard";

export default async function ProdutosRelacionados({ produto }: { produto: Produto }) {
  const relacionados = await produtosRelacionados(produto);
  if (relacionados.length === 0) return null;

  return (
    <section className="mt-14 pt-8 border-t border-black/10">
      <p className="text-[14.5px] text-mozz-gray mb-4">Você também pode gostar</p>
      <div className="grid grid-cols-2 md:grid-cols-4 -mx-3 md:mx-0 gap-x-2.5 gap-y-7 md:gap-6">
        {relacionados.map((p) => (
          <ProductCard key={p.id} produto={p} />
        ))}
      </div>
    </section>
  );
}
