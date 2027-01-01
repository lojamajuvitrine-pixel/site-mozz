"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import BarraBusca from "@/components/BarraBusca";
import { caminhoVitrinePromocional, menuEhBlackFriday, rotuloMenuVitrine, reveillonAtivo } from "@/lib/campanha";
import { useFavoritos } from "@/lib/favoritos-context";
import { useCart } from "@/lib/cart-context";

type Marca = { nome: string; slug: string };

const MARCAS_FEMININO: Marca[] = [
  { nome: "Animale", slug: "animale" },
  { nome: "Farm", slug: "farm" },
  { nome: "NV", slug: "nv" }
];
const MARCAS_MASCULINO: Marca[] = [
  { nome: "Reserva", slug: "reserva" },
  { nome: "Foxton", slug: "foxton" }
];
const TODAS_AS_MARCAS = [...MARCAS_FEMININO, ...MARCAS_MASCULINO];

// WhatsApp da loja (mesmo numero do botao flutuante, ver components/BotaoWhatsapp.tsx)
const LINK_WHATSAPP = `https://wa.me/5542988351888?text=${encodeURIComponent(
  "Olá! Vim pelo site da Mozz e gostaria de atendimento."
)}`;

function IconeChevron({ aberto }: { aberto: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      width="11"
      height="11"
      className={`transition-transform ${aberto ? "rotate-180" : ""}`}
    >
      <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconeMenu({ aberto }: { aberto: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" width="24" height="24">
      {aberto ? (
        <path d="M6 6l12 12M6 18L18 6" strokeLinecap="round" />
      ) : (
        <>
          <line x1="4" y1="7" x2="20" y2="7" strokeLinecap="round" />
          <line x1="4" y1="12" x2="20" y2="12" strokeLinecap="round" />
          <line x1="4" y1="17" x2="20" y2="17" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

// Sacola do topo (16/10/2026, pedido do Brunno - "como em todos os sites"): vazia fica so' o
// contorno; com pecas, fica preta com o numero de pecas em branco dentro.
function IconeSacola({ quantidade }: { quantidade: number }) {
  if (quantidade <= 0) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="24" height="24">
        <path d="M6 8h12l-1 12a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 8z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </svg>
    );
  }
  const texto = quantidade > 99 ? "99+" : String(quantidade);
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" className="text-mozz-black">
      <path
        d="M6 8h12l-1 12a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1L6 8z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <text
        x="12"
        y="17.4"
        textAnchor="middle"
        fontSize={texto.length > 1 ? 7 : 8.5}
        fontWeight={600}
        fill="#fff"
        fontFamily="Inter, Arial, sans-serif"
      >
        {texto}
      </text>
    </svg>
  );
}

function IconeConta() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="24" height="24">
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 20c1.2-3.8 4-5.6 7-5.6s5.8 1.8 7 5.6" strokeLinecap="round" />
    </svg>
  );
}

function IconeCoracaoNav() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="24" height="24">
      <path
        d="M12 20.5s-7.5-4.6-10-9.3C.5 8 1.9 4.5 5.3 4c2-.3 3.9.7 4.8 2.4.9-1.7 2.8-2.7 4.8-2.4 3.4.5 4.8 4 3.3 7.2-2.5 4.7-10 9.3-10 9.3z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BadgeContagem({ valor }: { valor: number }) {
  if (valor === 0) return null;
  return (
    <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-mozz-black text-white text-[10px] leading-4 text-center">
      {valor}
    </span>
  );
}

// Painel que abre ao passar o mouse em Feminino / Masculino (menu por departamentos, aprovado
// pelo Brunno em 29/11/2026): ROUPAS (departamentos com peca em estoque), DESTAQUES e MARCAS.
// Os links de departamento usam <a> comum, e nao <Link>, de proposito: a pagina abre do zero e a
// vitrine (GradeProdutos) le ?departamento= da URL ao carregar.
type ItemDestaque = { rotulo: string; href: string };

function linkDepartamento(caminho: string, departamento: string): string {
  return `${caminho}?departamento=${encodeURIComponent(departamento)}`;
}

function PainelMenu({
  marcas,
  departamentos,
  destaques,
  caminho
}: {
  marcas: Marca[];
  departamentos: string[];
  destaques: ItemDestaque[];
  caminho: string;
}) {
  const titulo = "text-[11.5px] font-bold uppercase tracking-widest text-mozz-gray mb-3";
  const item = "text-[14.5px] whitespace-nowrap hover:underline underline-offset-4";
  return (
    <div className="absolute left-0 top-full hidden group-hover:block pt-4 z-30">
      <div className="flex gap-14 bg-white border border-black/10 shadow-lg px-8 py-6 text-mozz-black font-normal">
        {departamentos.length > 0 && (
          <div>
            <p className={titulo}>Roupas</p>
            <ul className="space-y-2.5">
              {departamentos.map((d) => (
                <li key={d}>
                  <a href={linkDepartamento(caminho, d)} className={item}>
                    {d}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <p className={titulo}>Destaques</p>
          <ul className="space-y-2.5">
            {destaques.map((d) => (
              <li key={d.href}>
                <a href={d.href} className={item}>
                  {d.rotulo}
                </a>
              </li>
            ))}
            <li className="pt-1">
              <Link href={caminho} className="text-[14.5px] font-semibold underline underline-offset-4">
                Ver tudo
              </Link>
            </li>
          </ul>
        </div>
        <div className="min-w-[110px]">
          <p className={titulo}>Marcas</p>
          <ul className="space-y-2.5">
            {marcas.map((marca) => (
              <li key={marca.slug}>
                <Link href={`/marca/${marca.slug}`} className={item}>
                  {marca.nome}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function PainelMarcas() {
  return (
    <div className="absolute left-0 top-full hidden group-hover:block pt-4 z-30">
      <div className="bg-white border border-black/10 shadow-lg px-8 py-6 text-mozz-black font-normal min-w-[180px]">
        <ul className="space-y-2.5">
          {TODAS_AS_MARCAS.map((marca) => (
            <li key={marca.slug}>
              <Link href={`/marca/${marca.slug}`} className="text-[14.5px] hover:underline underline-offset-4">
                {marca.nome}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// Secao com sanfona do menu do celular (29/11/2026). Links com <a> comum pelo mesmo motivo do
// painel do computador (a vitrine le ?departamento= ao abrir a pagina).
function SecaoMenuCelular({
  titulo,
  aberta,
  aoAlternar,
  itens,
  aoEscolher,
  classeTitulo
}: {
  titulo: string;
  aberta: boolean;
  aoAlternar: () => void;
  itens: ItemDestaque[];
  aoEscolher: () => void;
  classeTitulo: string;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={aoAlternar}
        aria-expanded={aberta}
        className={`${classeTitulo} w-full flex items-center justify-between text-left`}
      >
        {titulo}
        <IconeChevron aberto={aberta} />
      </button>
      {aberta && (
        <div className="pb-2 pl-3">
          {itens.map((i) => (
            <a key={i.href} href={i.href} onClick={aoEscolher} className="block py-2 text-[14.5px] font-semibold text-mozz-black/80">
              {i.rotulo}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Nav({
  departamentosFeminino = [],
  departamentosMasculino = [],
  departamentosAcessorios = [],
  temModaPraia = false
}: {
  departamentosFeminino?: string[];
  departamentosMasculino?: string[];
  departamentosAcessorios?: string[];
  temModaPraia?: boolean;
}) {
  const [menuAberto, setMenuAberto] = useState(false);
  // Menu do celular: uma secao aberta por vez (Feminino, Masculino, Marcas ou Acessorios)
  const [secaoAberta, setSecaoAberta] = useState<string | null>(null);
  const alternarSecao = (secao: string) => setSecaoAberta((atual) => (atual === secao ? null : secao));

  const destaquesFeminino: ItemDestaque[] = [
    ...(temModaPraia ? [{ rotulo: "Moda praia", href: linkDepartamento("/feminino", "Moda praia") }] : []),
    { rotulo: "Acessórios", href: "/acessorios" },
    { rotulo: "Novidades femininas", href: "/novidades?genero=feminino" }
  ];
  const destaquesMasculino: ItemDestaque[] = [
    { rotulo: "Acessórios", href: "/acessorios" },
    { rotulo: "Novidades masculinas", href: "/novidades?genero=masculino" }
  ];
  const { favoritos } = useFavoritos();
  const { itens } = useCart();
  const pecasNaSacola = itens.reduce((soma, item) => soma + item.quantidade, 0);
  const rotuloSacola = pecasNaSacola > 0 ? `Carrinho com ${pecasNaSacola} ${pecasNaSacola === 1 ? "peça" : "peças"}` : "Carrinho";

  // Menu lateral do celular: com ele aberto, a pagina por tras nao rola, e a tecla Esc fecha.
  useEffect(() => {
    if (!menuAberto) return;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const aoApertarTecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setMenuAberto(false);
    };
    window.addEventListener("keydown", aoApertarTecla);
    return () => {
      document.body.style.overflow = overflowAnterior;
      window.removeEventListener("keydown", aoApertarTecla);
    };
  }, [menuAberto]);

  const fecharMenu = () => setMenuAberto(false);
  const classeItemMenu = "block py-3 text-[15px] font-bold uppercase tracking-wide text-mozz-black";
  const classeItemMenuSecundario = "block py-2 text-[13.5px] font-semibold text-mozz-black/80";

  return (
    <header className="border-b border-black/10">
      {/* --- Desktop --- */}
      <div className="hidden md:flex items-center gap-8 px-6 py-4 max-w-[1600px] mx-auto">
        <Link href="/" className="text-center shrink-0 -ml-2">
          <div className="font-serif text-3xl leading-none">M</div>
          <div className="font-serif text-[14.5px] tracking-widest2">MOZZ</div>
        </Link>

        {/* Menu do topo em preto e negrito (pacote 2, 07/11/2026) - antes era cinza fino. */}
        <nav className="flex items-center gap-7 text-[15px] font-bold text-mozz-black">
          <Link href="/novidades" className="py-1 hover:opacity-70 transition-opacity">
            Novidades
          </Link>

          <div className="relative group">
            <Link href="/feminino" className="block py-1 hover:opacity-70 transition-opacity">
              Feminino
            </Link>
            <PainelMenu
              marcas={MARCAS_FEMININO}
              departamentos={departamentosFeminino}
              destaques={destaquesFeminino}
              caminho="/feminino"
            />
          </div>

          <div className="relative group">
            <Link href="/masculino" className="block py-1 hover:opacity-70 transition-opacity">
              Masculino
            </Link>
            <PainelMenu
              marcas={MARCAS_MASCULINO}
              departamentos={departamentosMasculino}
              destaques={destaquesMasculino}
              caminho="/masculino"
            />
          </div>

          <Link href="/joias" className="py-1 hover:opacity-70 transition-opacity">
            Joias
          </Link>

          <div className="relative group">
            <span className="block py-1 cursor-default">Marcas</span>
            <PainelMarcas />
          </div>

          {reveillonAtivo() && (
            <Link href="/reveillon" className="py-1 hover:opacity-70 transition-opacity">
              Réveillon
            </Link>
          )}
          <Link href="/presentes" className="py-1 hover:opacity-70 transition-opacity">
            Presentes
          </Link>

          <Link
            href={caminhoVitrinePromocional()}
            className="py-1 hover:opacity-70 transition-opacity"
            style={{ color: menuEhBlackFriday() ? "#C9A24B" : "#B42318" }}
          >
            {rotuloMenuVitrine()}
          </Link>
        </nav>

        <div className="flex-1" />

        <div className="flex items-center gap-4 text-mozz-black">
          <div className="w-[240px]">
            <BarraBusca />
          </div>
          <Link href="/conta" aria-label="Minha conta" className="p-1">
            <IconeConta />
          </Link>
          <Link href="/favoritos" aria-label="Favoritos" className="relative p-1">
            <IconeCoracaoNav />
            <BadgeContagem valor={favoritos.length} />
          </Link>
          <Link href="/carrinho" aria-label={rotuloSacola} className="p-1">
            <IconeSacola quantidade={pecasNaSacola} />
          </Link>
        </div>
      </div>

      {/* --- Mobile --- */}
      <div className="md:hidden">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center px-4 py-3">
          <button
            onClick={() => setMenuAberto((v) => !v)}
            aria-label="Abrir menu"
            aria-expanded={menuAberto}
            className="justify-self-start p-1 -ml-1"
          >
            <IconeMenu aberto={false} />
          </button>

          <Link href="/" className="text-center" onClick={fecharMenu}>
            <div className="font-serif text-3xl leading-none">M</div>
            <div className="font-serif text-[14.5px] tracking-widest2">MOZZ</div>
          </Link>

          <div className="flex justify-end items-center gap-2.5 text-mozz-black">
            <Link href="/conta" aria-label="Minha conta" className="p-1">
              <IconeConta />
            </Link>
            <Link href="/favoritos" aria-label="Favoritos" className="relative p-1">
              <IconeCoracaoNav />
              <BadgeContagem valor={favoritos.length} />
            </Link>
            <Link href="/carrinho" aria-label={rotuloSacola} className="p-1 -mr-1">
              <IconeSacola quantidade={pecasNaSacola} />
            </Link>
          </div>
        </div>

        {/* Menu lateral: abre pela esquerda, so' numa faixa da tela (78% da largura, no maximo
            320px) - o resto fica escurecido e tocar nele fecha o menu. */}
        <div
          className={`fixed inset-0 z-[60] ${menuAberto ? "" : "pointer-events-none"}`}
          aria-hidden={!menuAberto}
        >
          <div
            onClick={fecharMenu}
            className={`absolute inset-0 bg-black/40 transition-opacity duration-300 ${
              menuAberto ? "opacity-100" : "opacity-0"
            }`}
          />
          <nav
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className={`absolute left-0 top-0 bottom-0 w-[78%] max-w-[320px] bg-white shadow-xl flex flex-col overflow-y-auto transition-transform duration-300 ease-out ${
              menuAberto ? "translate-x-0" : "-translate-x-full"
            }`}
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <span className="font-serif text-[14.5px] tracking-widest2">MOZZ</span>
              <button onClick={fecharMenu} aria-label="Fechar menu" className="p-1 -mr-1">
                <IconeMenu aberto />
              </button>
            </div>

            <div className="px-5 pb-3" onSubmitCapture={fecharMenu}>
              <BarraBusca />
            </div>

            <div className="px-5 divide-y divide-black/10">
              <Link href="/novidades" onClick={fecharMenu} className={classeItemMenu}>
                Novidades
              </Link>
              <SecaoMenuCelular
                titulo="Feminino"
                aberta={secaoAberta === "feminino"}
                aoAlternar={() => alternarSecao("feminino")}
                itens={[
                  ...departamentosFeminino.map((d) => ({ rotulo: d, href: linkDepartamento("/feminino", d) })),
                  ...destaquesFeminino.filter((d) => d.href !== "/acessorios"),
                  { rotulo: "Ver tudo feminino", href: "/feminino" }
                ]}
                aoEscolher={fecharMenu}
                classeTitulo={classeItemMenu}
              />
              <SecaoMenuCelular
                titulo="Masculino"
                aberta={secaoAberta === "masculino"}
                aoAlternar={() => alternarSecao("masculino")}
                itens={[
                  ...departamentosMasculino.map((d) => ({ rotulo: d, href: linkDepartamento("/masculino", d) })),
                  ...destaquesMasculino.filter((d) => d.href !== "/acessorios"),
                  { rotulo: "Ver tudo masculino", href: "/masculino" }
                ]}
                aoEscolher={fecharMenu}
                classeTitulo={classeItemMenu}
              />
              <Link href="/joias" onClick={fecharMenu} className={classeItemMenu}>
                Joias
              </Link>
              <SecaoMenuCelular
                titulo="Marcas"
                aberta={secaoAberta === "marcas"}
                aoAlternar={() => alternarSecao("marcas")}
                itens={TODAS_AS_MARCAS.map((m) => ({ rotulo: m.nome, href: `/marca/${m.slug}` }))}
                aoEscolher={fecharMenu}
                classeTitulo={classeItemMenu}
              />
              {reveillonAtivo() && (
                <Link href="/reveillon" onClick={fecharMenu} className={classeItemMenu}>
                  Réveillon
                </Link>
              )}
              <Link href="/presentes" onClick={fecharMenu} className={classeItemMenu}>
                Presentes
              </Link>
              <Link
                href={caminhoVitrinePromocional()}
                onClick={fecharMenu}
                className={classeItemMenu}
                style={{ color: menuEhBlackFriday() ? "#C9A24B" : "#B42318" }}
              >
                {rotuloMenuVitrine()}
              </Link>
              <SecaoMenuCelular
                titulo="Acessórios"
                aberta={secaoAberta === "acessorios"}
                aoAlternar={() => alternarSecao("acessorios")}
                itens={[
                  ...departamentosAcessorios.map((d) => ({ rotulo: d, href: linkDepartamento("/acessorios", d) })),
                  { rotulo: "Ver todos os acessórios", href: "/acessorios" }
                ]}
                aoEscolher={fecharMenu}
                classeTitulo={classeItemMenu}
              />
            </div>

            <div className="mt-auto px-5 pt-3 pb-6 border-t border-black/10">
              <Link href="/conta" onClick={fecharMenu} className={classeItemMenuSecundario}>
                Minha conta
              </Link>
              <a href={LINK_WHATSAPP} target="_blank" rel="noopener noreferrer" className={classeItemMenuSecundario}>
                Falar no WhatsApp
              </a>
              <Link href="/quem-somos" onClick={fecharMenu} className={classeItemMenuSecundario}>
                Quem somos
              </Link>
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
