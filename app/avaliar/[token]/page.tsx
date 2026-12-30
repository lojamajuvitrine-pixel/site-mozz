import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FormAvaliacao from "@/components/FormAvaliacao";
import { pedidoDoToken } from "@/lib/avaliacoes";

// Pagina onde a cliente avalia a compra (30/12/2026) - ver lib/avaliacoes.ts. O endereco vai no
// e-mail que sai depois da entrega confirmada. /avaliar/exemplo mostra a pagina sem gravar nada.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Avaliar minha compra | Mozz", robots: { index: false, follow: false } };

export default async function PaginaAvaliar({ params }: { params: { token: string } }) {
  const pedido = await pedidoDoToken(params.token);
  if (!pedido) notFound();
  return (
    <section className="py-10 md:py-16 max-w-md mx-auto">
      <FormAvaliacao
        token={params.token}
        primeiroNome={pedido.primeiroNome}
        pecas={pedido.pecas}
        jaAvaliou={pedido.jaAvaliou}
        exemplo={pedido.exemplo}
      />
    </section>
  );
}
