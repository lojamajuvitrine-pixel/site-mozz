import Link from "next/link";
import { AmericanExpress, Elo, Mastercard, Pix, Visa } from "react-svg-credit-card-payment-icons/icons/flat-rounded";

// Linhas de confianca na area de compra da pagina da peca (30/12/2026, textos e posicoes
// aprovados pelo Brunno): quem e' a loja abaixo do preco, a troca gratis junto do tamanho, as
// formas de pagamento abaixo dos botoes e as cidades atendidas perto do calculo de frete.
// 83% das visitas so' veem a pagina da peca, e ali nada dizia quem e' a Mozz.
const LINHA = "flex items-start gap-2 text-[13px] leading-snug text-mozz-black";

function Icone({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      width="16"
      height="16"
      className="shrink-0 mt-[1px]"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

// Relogios nao sao revenda oficial de marca de roupa nem divulgam a loja fisica (acordo dos
// relogios): mostram so' o que vale para eles.
export function LinhaLoja({ marca, relogio = false }: { marca: string; relogio?: boolean }) {
  return (
    <p className={`${LINHA} mt-3`}>
      <Icone>
        <path d="M4 9l1-5h14l1 5" />
        <path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9" />
        <path d="M5 11.5V20h14v-8.5" />
        <path d="M10 20v-5h4v5" />
      </Icone>
      <span>{relogio ? "Produto original · com nota fiscal" : `Revenda oficial ${marca} · loja física em Reserva-PR · com nota fiscal`}</span>
    </p>
  );
}

export function LinhaTroca() {
  return (
    <p className={`${LINHA} mb-5`}>
      <Icone>
        <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5" />
        <path d="M20 4v4.5h-4.5" />
        <path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.5" />
        <path d="M4 20v-4.5h4.5" />
      </Icone>
      <span>Não serviu? A primeira troca é grátis, em até 30 dias.</span>
    </p>
  );
}

const BANDEIRAS = [
  { nome: "Pix", Marca: Pix },
  { nome: "Visa", Marca: Visa },
  { nome: "Mastercard", Marca: Mastercard },
  { nome: "Elo", Marca: Elo },
  { nome: "American Express", Marca: AmericanExpress }
];

export function LinhaPagamento() {
  return (
    <div className="mt-4">
      <p className={LINHA}>
        <Icone>
          <rect x="5" y="11" width="14" height="9" rx="1.5" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </Icone>
        <span>Pagamento seguro pelo Mercado Pago</span>
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Formas de pagamento aceitas">
        {BANDEIRAS.map(({ nome, Marca }) => (
          <li key={nome} className="leading-none" title={nome}>
            <Marca width={40} height={26} role="img" aria-label={nome} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LinhaCidades({ cidades, estados }: { cidades: number; estados: number }) {
  return (
    <p className={`${LINHA} mt-3`}>
      <Icone>
        <path d="M12 21s-6.5-5.6-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21z" />
        <circle cx="12" cy="10.5" r="2.3" />
      </Icone>
      <span>
        {cidades} cidades atendidas em {estados} estados
      </span>
    </p>
  );
}

// 31/12/2026 (Brunno: "muita informacao... como deixar mais sucinto, mais confiavel"; estrutura e
// textos aprovados por ele): a pagina da peca tinha 13 linhas de texto em volta do botao, com troca
// e pagamento repetidos. Ficam TRES garantias juntas, logo abaixo dos botoes, e uma linha final.
function Garantia({ children }: { children: React.ReactNode }) {
  return (
    <li className={LINHA}>
      <Icone>
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </Icone>
      <span>{children}</span>
    </li>
  );
}

export function GarantiasCompra({ marca, relogio = false, linhaFrete }: { marca: string; relogio?: boolean; linhaFrete: string }) {
  return (
    <ul className="mt-5 space-y-2">
      <Garantia>{relogio ? "Produto original, com nota fiscal" : `Revenda oficial ${marca}, com nota fiscal`}</Garantia>
      <Garantia>
        <Link href="/trocas" className="underline decoration-black/25 underline-offset-2">
          Primeira troca grátis, em até 30 dias
        </Link>
      </Garantia>
      <Garantia>{linhaFrete}</Garantia>
    </ul>
  );
}

// Linha final, depois do calculo de frete: quem recebe o pagamento, onde a loja fica e quantas
// cidades ja' compraram, com as bandeiras aceitas. Relogio nao divulga a loja fisica.
export function LinhaFinalConfianca({ relogio = false, cidades, estados }: { relogio?: boolean; cidades?: number; estados?: number }) {
  const partes = [
    "Pagamento pelo Mercado Pago",
    ...(relogio ? [] : ["loja física em Reserva-PR"]),
    ...(cidades && estados ? [`${cidades} cidades em ${estados} estados`] : [])
  ];
  return (
    <div className="mt-5 pt-4 border-t border-black/10">
      <p className="text-[12.5px] leading-snug text-mozz-gray">{partes.join(" · ")}</p>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Formas de pagamento aceitas">
        {BANDEIRAS.map(({ nome, Marca }) => (
          <li key={nome} className="leading-none" title={nome}>
            <Marca width={36} height={23} role="img" aria-label={nome} />
          </li>
        ))}
      </ul>
    </div>
  );
}
