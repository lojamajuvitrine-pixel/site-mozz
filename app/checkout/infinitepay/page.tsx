"use client";

// Pagina para onde a InfinitePay devolve a cliente depois do pagamento (redirect_url em
// lib/infinitepay.ts) - 01/01/2027. Ela chega com ?order_nsu=MOZZ-...&slug=...&transaction_nsu=...
// &receipt_url=...&capture_method=... Esses dados NAO provam o pagamento: a pagina pede ao servidor
// para conferir direto na InfinitePay (/api/infinitepay/conferir) e so' entao confirma o pedido.
// O aviso automatico (/api/infinitepay/webhook) faz a mesma conferencia; o que chegar primeiro
// cria o pedido, o outro so' confirma.

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useCart } from "@/lib/cart-context";
import { idVarianteProduto } from "@/lib/produtos";
import { rastrearCompra } from "@/lib/tracking";

const TENTATIVAS = 10;
const INTERVALO_MS = 3000;

function Conteudo() {
  const params = useSearchParams();
  const { itens, limpar } = useCart();
  const orderNsu = params.get("order_nsu") ?? "";
  const slug = params.get("slug") ?? "";
  const transactionNsu = params.get("transaction_nsu") ?? "";
  const reciboUrl = params.get("receipt_url") ?? "";
  const temDados = Boolean(orderNsu && slug && transactionNsu);

  const [situacao, setSituacao] = useState<"conferindo" | "pago" | "sem_confirmacao">(temDados ? "conferindo" : "sem_confirmacao");
  const jaFinalizou = useRef(false);
  // os itens no momento em que a pagina abriu - depois do limpar() nao teria mais o que rastrear
  const itensRef = useRef(itens);
  itensRef.current = itens;

  useEffect(() => {
    if (!temDados) return;
    let cancelado = false;
    let tentativa = 0;

    async function conferir() {
      tentativa += 1;
      let resultado = "erro";
      try {
        const resposta = await fetch("/api/infinitepay/conferir", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderNsu, slug, transactionNsu, reciboUrl })
        });
        const dados = await resposta.json();
        resultado = typeof dados.situacao === "string" ? dados.situacao : "erro";
      } catch {
        resultado = "erro";
      }
      if (cancelado) return;

      if (resultado === "pago") {
        if (!jaFinalizou.current) {
          jaFinalizou.current = true;
          const atuais = itensRef.current;
          if (atuais.length > 0) {
            rastrearCompra(
              orderNsu,
              atuais.map((i) => ({
                id: idVarianteProduto(i.produto.id, i.cor, i.tamanho),
                nome: i.produto.nome,
                marca: i.produto.marca,
                preco: i.produto.preco,
                quantidade: i.quantidade
              }))
            );
          }
          limpar();
        }
        setSituacao("pago");
        return;
      }
      if (resultado === "desconhecido" || tentativa >= TENTATIVAS) {
        setSituacao("sem_confirmacao");
        return;
      }
      setTimeout(conferir, INTERVALO_MS);
    }

    conferir();
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (situacao === "conferindo") {
    return (
      <section className="py-16 max-w-md mx-auto text-center">
        <p className="font-serif text-3xl mb-3">Confirmando seu pagamento…</p>
        <p className="text-[14.5px] text-mozz-gray">Isso leva alguns segundos. Não feche esta página.</p>
      </section>
    );
  }

  if (situacao === "pago") {
    return (
      <section className="py-16 max-w-md mx-auto text-center">
        <p className="font-serif text-3xl mb-3">Pedido confirmado</p>
        <p className="text-[14.5px] text-mozz-gray mb-1">Seu pagamento foi aprovado.</p>
        <p className="text-[14.5px] text-mozz-gray mb-1">Número do pedido: {orderNsu}</p>
        <p className="text-[14.5px] text-mozz-gray mb-6">A confirmação também vai para o seu e-mail.</p>
        <a href="/" className="inline-block text-[14.5px] underline mt-4">
          Voltar para a loja
        </a>
      </section>
    );
  }

  return (
    <section className="py-16 max-w-md mx-auto text-center">
      <p className="font-serif text-3xl mb-3">Ainda não recebemos a confirmação</p>
      <p className="text-[14.5px] text-mozz-gray mb-1">
        Se você já pagou, a confirmação chega no seu e-mail em instantes.
      </p>
      <p className="text-[14.5px] text-mozz-gray mb-6">Se não concluiu o pagamento, sua sacola continua guardada.</p>
      <a href="/carrinho" className="inline-block text-[14.5px] py-3 px-6 bg-mozz-black text-white">
        Voltar para a sacola
      </a>
      <p className="text-[13.5px] text-mozz-gray mt-5">
        Ficou com dúvida?{" "}
        <a
          href={`https://wa.me/5542988351888?text=${encodeURIComponent(
            `Oi! Paguei no site da Mozz e quero confirmar meu pedido${orderNsu ? ` ${orderNsu}` : ""}.`
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          Fale com a loja no WhatsApp
        </a>
        .
      </p>
    </section>
  );
}

export default function PaginaCheckoutInfinitePay() {
  return (
    <Suspense fallback={null}>
      <Conteudo />
    </Suspense>
  );
}
