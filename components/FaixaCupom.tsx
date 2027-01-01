"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { formatarPreco, PERCENTUAL_DESCONTO_PIX } from "@/lib/formato";
import { freteGratisSuspensoNaBlack } from "@/lib/blackFridayDatas";
import { mensagemNatal } from "@/lib/natal";
import { foxton60Ativa, relampagoAtivo, RELAMPAGO_FAIXA, RELAMPAGO_FAIXA_FOXTON } from "@/lib/relampago";

// Faixa fina no topo de todas as paginas da loja. 22/11/2026 (Brunno): sem cupom. Mostra o frete
// gratis (valor do painel) ate' a Black; durante a Black (frete pago) mostra "Enviamos para todo o
// Brasil". Mais o Pix em todas as pecas. Sempre em UMA linha so' (pedido do Brunno, 19/10/2026).
export default function FaixaCupom() {
  const pathname = usePathname();
  const [freteGratis, setFreteGratis] = useState<number | null>(null);

  useEffect(() => {
    if (freteGratisSuspensoNaBlack()) return;
    fetch("/api/config-loja")
      .then((r) => r.json())
      .then((config) => setFreteGratis(config?.freteGratisAcimaDe ?? null))
      .catch(() => {});
  }, []);

  if (pathname?.startsWith("/admin")) return null;
  // 01/01/2027 (Brunno): a faixa fala do sale das roupas, entao nao aparece na area de joias.
  if (pathname === "/joias" || pathname?.startsWith("/joias/")) return null;

  const naBlack = freteGratisSuspensoNaBlack();
  const frete = naBlack
    ? "Frete R$ 20 para todo o Brasil"
    : freteGratis === 0
      ? "Frete grátis para todo o Brasil"
      : freteGratis
      ? `Frete grátis acima de ${formatarPreco(freteGratis)}`
      : "Enviamos para todo o Brasil";

  // Relampago (24 e 25/12/2026): a faixa vira o link da pagina, e sai sozinha no fim.
  if (relampagoAtivo()) {
    return (
      <Link href="/relampago" className="block bg-mozz-black text-white text-center px-2 py-2 leading-snug whitespace-nowrap overflow-hidden text-[11px] sm:text-[12.5px]">
        {foxton60Ativa() ? RELAMPAGO_FAIXA_FOXTON : RELAMPAGO_FAIXA}
      </Link>
    );
  }

  // Natal 2026 (09/12/2026): ate' 17/12 a faixa avisa o prazo do SEDEX; depois volta ao normal.
  const natal = mensagemNatal();
  if (natal) {
    return (
      <div className="bg-mozz-black text-white text-center px-2 py-2 leading-snug whitespace-nowrap overflow-hidden">
        <span className="sm:hidden text-[11px]">{natal}</span>
        <span className="hidden sm:inline text-[12.5px]">
          {natal}
          <span className="mx-2 opacity-60">·</span>
          {frete}
        </span>
      </div>
    );
  }

  return (
    <div className="bg-mozz-black text-white text-center px-2 py-2 leading-snug whitespace-nowrap overflow-hidden">
      <span className="sm:hidden text-[11px]">
        {frete}
        <span className="mx-1.5 opacity-60">·</span>
        Pix {PERCENTUAL_DESCONTO_PIX}% OFF{naBlack ? " exceto Black" : ""}
      </span>
      <span className="hidden sm:inline text-[12.5px]">
        {frete}
        <span className="mx-2 opacity-60">·</span>
        {naBlack
          ? `Pix: ${PERCENTUAL_DESCONTO_PIX}% OFF, exceto peças da Black Friday`
          : `Pix: ${PERCENTUAL_DESCONTO_PIX}% OFF em todas as peças`}
      </span>
    </div>
  );
}
