import Link from "next/link";

// Fileira de atalhos no topo das paginas de departamento (Novidades, Presentes) - 29/11/2026.
export default function ChipsFiltro({ opcoes, ativo }: { opcoes: Array<{ rotulo: string; href: string; chave: string }>; ativo: string }) {
  return (
    <div className="flex flex-wrap gap-2 mb-6">
      {opcoes.map((o) => (
        <Link
          key={o.chave}
          href={o.href}
          className={`px-4 py-2 rounded-full border text-[13.5px] ${
            o.chave === ativo ? "bg-mozz-black text-white border-mozz-black" : "border-black/20 text-mozz-black hover:border-black/50"
          }`}
        >
          {o.rotulo}
        </Link>
      ))}
    </div>
  );
}
