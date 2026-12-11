"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Barra de botoes do painel: rola para o lado no celular e fica presa no topo ao descer a pagina.
export default function MenuAdmin({ itens, nome }: { itens: Array<{ href: string; rotulo: string }>; nome: string }) {
  const caminho = usePathname() ?? "";
  const ativo = (href: string) => (href === "/admin" ? caminho === "/admin" : caminho.startsWith(href));

  return (
    <nav aria-label="Menu do painel" className="sticky top-0 z-30 mb-4 border-b border-stone-200 bg-white/95 px-4 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-2 py-2">
        <ul className="flex flex-1 gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">
          {itens.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={ativo(item.href) ? "page" : undefined}
                className={`inline-flex min-h-10 items-center px-3 text-sm ${
                  ativo(item.href) ? "bg-mozz-black font-semibold text-white" : "border border-stone-300 text-mozz-black hover:border-mozz-black"
                }`}
              >
                {item.rotulo}
              </Link>
            </li>
          ))}
        </ul>
        <span className="hidden text-xs text-mozz-gray sm:inline">{nome}</span>
        <Link href="/" className="hidden min-h-10 items-center px-2 text-xs underline sm:inline-flex">
          Ver site
        </Link>
        <form action="/auth/sair" method="post">
          <button type="submit" className="inline-flex min-h-10 items-center px-2 text-xs underline">
            Sair
          </button>
        </form>
      </div>
    </nav>
  );
}
