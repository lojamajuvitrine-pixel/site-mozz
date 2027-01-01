import Link from "next/link";
import { formatarPreco } from "@/lib/formato";
import { freteGratisSuspensoNaBlack } from "@/lib/blackFridayDatas";
import { campanhaSiteInteiroAtiva } from "@/lib/relampago";

// Linha unica no topo da sacola (01/01/2027, pedido do Brunno: tirar o amontoado de quadros).
// Junta o frete e a troca, sem caixa. SEDEX aparece na etapa de entrega e as formas de pagamento
// na etapa de pagamento (ver app/carrinho/page.tsx).
function textoFrete(limiar: number | null, subtotal: number): string {
  if (limiar === null) {
    return campanhaSiteInteiroAtiva() || freteGratisSuspensoNaBlack()
      ? "Frete R$ 20 para todo o Brasil"
      : "Enviamos para todo o Brasil";
  }
  if (subtotal >= limiar) return "Frete grátis";
  return `Faltam ${formatarPreco(limiar - subtotal)} para o frete grátis`;
}

export default function AvisoFreteGratis({ limiar, subtotal }: { limiar: number | null; subtotal: number }) {
  return (
    <p className="text-[13px] text-mozz-gray">
      {textoFrete(limiar, subtotal)} ·{" "}
      <Link href="/trocas" className="underline underline-offset-2">
        Troca em 30 dias
      </Link>
    </p>
  );
}
