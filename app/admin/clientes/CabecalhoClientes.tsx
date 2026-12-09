import Link from "next/link";

// Cabecalho comum das telas de clientes: volta pro painel + abas "Hoje" e "Todas as clientes".
export default function CabecalhoClientes({ aba, subtitulo }: { aba: "hoje" | "lista" | "ficha"; subtitulo: string }) {
  const classe = (ativa: boolean) =>
    `min-h-10 px-4 inline-flex items-center text-sm border ${ativa ? "bg-mozz-black text-white border-mozz-black" : "border-stone-300 bg-white"}`;
  return (
    <header className="flex flex-col gap-3 border-b border-stone-200 pb-3">
      <Link href="/admin" className="text-sm text-mozz-gray">
        ‹ Painel
      </Link>
      <h1 className="font-serif text-3xl">Clientes</h1>
      <p className="text-sm text-mozz-gray">{subtitulo}</p>
      <nav className="flex gap-2">
        <Link href="/admin/clientes" className={classe(aba === "hoje")}>
          Hoje
        </Link>
        <Link href="/admin/clientes/lista" className={classe(aba === "lista")}>
          Todas as clientes
        </Link>
      </nav>
    </header>
  );
}
