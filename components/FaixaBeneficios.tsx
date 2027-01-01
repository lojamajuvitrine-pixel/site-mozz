"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { formatarPreco, MAX_PARCELAS_PROMOCAO, MAX_PARCELAS_SEM_JUROS, PERCENTUAL_DESCONTO_PIX } from "@/lib/formato";
import { campanhaSiteInteiroAtiva, foxton60Ativa } from "@/lib/relampago";
import { freteGratisSuspensoNaBlack } from "@/lib/blackFridayDatas";

// Faixa de beneficios logo abaixo do cabecalho, em todas as paginas da loja (pedido do Brunno em
// 19/10/2026 - mostrar parcelamento, troca, frete gratis e compra segura logo de cara, pra dar
// confianca a quem chega sem conhecer a loja). O valor do frete gratis vem da configuracao da
// loja (/admin/produtos) - comeca com o valor atual e atualiza sozinho se a configuracao mudar.
const FRETE_GRATIS_PADRAO = 199;

export default function FaixaBeneficios() {
  const pathname = usePathname();
  const [freteGratisAcimaDe, setFreteGratisAcimaDe] = useState<number | null>(freteGratisSuspensoNaBlack() ? null : FRETE_GRATIS_PADRAO);

  useEffect(() => {
    fetch("/api/config-loja")
      .then((r) => r.json())
      .then((config) => setFreteGratisAcimaDe(freteGratisSuspensoNaBlack() ? null : config?.freteGratisAcimaDe ?? null))
      .catch(() => {});
  }, []);

  if (pathname?.startsWith("/admin")) return null;

  // 31/12/2026 (Brunno): campanha de site inteiro (lib/relampago.ts) - metade do preco, Pix ou
  // cartao com juros por conta da cliente, PAC fixo de R$ 20.
  const itensCampanha = [
    { titulo: "Metade do preço até domingo", detalhe: foxton60Ativa() ? "Reserva e Foxton com 60% off" : "Reserva com 60% off", destaque: true },
    { titulo: "Troca em 30 dias", detalhe: "1ª troca grátis", destaque: true },
    { titulo: "PAC R$ 20", detalhe: "para todo o Brasil", destaque: true },
    { titulo: "Pix ou cartão", detalhe: "parcelas com os juros do cartão", destaque: false }
  ];
  const itensPadrao = [
    // 26/11/2026 (Brunno): durante a Black, pecas da Black so' Pix ou cartao a vista.
    freteGratisSuspensoNaBlack()
      ? { titulo: "Black: até 3x sem juros", detalhe: "frete R$ 20 para todo o Brasil", destaque: true }
      : { titulo: `Até ${MAX_PARCELAS_SEM_JUROS}x sem juros`, detalhe: `${PERCENTUAL_DESCONTO_PIX}% OFF no Pix · promoções: até ${MAX_PARCELAS_PROMOCAO}x`, destaque: true },
    { titulo: "Troca em 30 dias", detalhe: "1ª troca grátis", destaque: true },
    // 28/11/2026 (Brunno): na Black, lembra que o Pix segue com 10% fora das pecas da Black
    freteGratisSuspensoNaBlack()
      ? { titulo: `${PERCENTUAL_DESCONTO_PIX}% OFF no Pix`, detalhe: "exceto peças da Black Friday", destaque: false }
      : freteGratisAcimaDe === 0
        ? { titulo: "Frete grátis", detalhe: "para todo o Brasil", destaque: true }
        : freteGratisAcimaDe
        ? { titulo: "Frete grátis", detalhe: `acima de ${formatarPreco(freteGratisAcimaDe)}`, destaque: false }
        : { titulo: "Enviamos para todo o Brasil", detalhe: "calcule o frete pelo CEP", destaque: false },
    { titulo: "Compra segura", detalhe: "pagamento pelo Mercado Pago", destaque: false }
  ];
  const itens = campanhaSiteInteiroAtiva() ? itensCampanha : itensPadrao;

  return (
    <div className="bg-mozz-stone border-b border-black/10">
      <div className="max-w-[1600px] mx-auto px-4 md:px-6 py-3 grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-3 text-center">
        {itens.map((item) => (
          <div key={item.titulo}>
            <p className={`text-mozz-black ${item.destaque ? "text-[14px] font-semibold" : "text-[13.5px] font-medium"}`}>
              {item.titulo}
            </p>
            <p className="text-[12px] text-mozz-gray">{item.detalhe}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
