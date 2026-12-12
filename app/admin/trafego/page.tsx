import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { acessoAdmin, podeVer } from "@/lib/admin";
import { clienteServico } from "@/lib/operacao";

export const dynamic = "force-dynamic";

// Trafego do site (12/12/2026): quantas pessoas entraram, de onde vieram, o que viram e onde
// desistiram. Dados da tabela visitas_site (contagem propria, sem dado pessoal).
type Resumo = {
  visitantes: number;
  sessoes: number;
  paginas: number;
  por_dia: { dia: string; visitantes: number; paginas: number }[];
  origens: { origem: string; visitantes: number }[];
  dispositivos: { dispositivo: string; visitantes: number }[];
  paginas_top: { caminho: string; visitas: number; visitantes: number }[];
  produtos_top: { produto: string; vistas: number; sacola: number }[];
  funil: { tipo: string; visitantes: number }[];
};

const PERIODOS = [
  { dias: 1, rotulo: "Hoje" },
  { dias: 7, rotulo: "7 dias" },
  { dias: 30, rotulo: "30 dias" }
];

const ETAPAS: { tipo: string; rotulo: string }[] = [
  { tipo: "pagina", rotulo: "Entraram no site" },
  { tipo: "ver_peca", rotulo: "Abriram uma peça" },
  { tipo: "sacola", rotulo: "Colocaram na sacola" },
  { tipo: "checkout", rotulo: "Abriram o checkout" },
  { tipo: "compra", rotulo: "Compraram" }
];

function formatarDia(d: string) {
  const [, m, dia] = d.split("-");
  return `${dia}/${m}`;
}

export default async function PaginaTrafego({ searchParams }: { searchParams: { dias?: string } }) {
  const supabaseUsuario = createClient();
  const {
    data: { user }
  } = await supabaseUsuario.auth.getUser();
  if (!user) redirect("/admin/entrar?next=/admin/trafego");
  const acesso = await acessoAdmin(user.email);
  if (!acesso) redirect("/");
  if (!podeVer(acesso, "campanhas")) redirect("/admin");

  const dias = [1, 7, 30].includes(Number(searchParams.dias)) ? Number(searchParams.dias) : 7;
  const supabase = clienteServico();
  const { data } = supabase ? await supabase.rpc("trafego_resumo", { p_dias: dias }) : { data: null };
  const r = (data ?? null) as Resumo | null;
  const funil = new Map((r?.funil ?? []).map((f) => [f.tipo, f.visitantes]));
  const topo = funil.get("pagina") ?? 0;
  const maxDia = Math.max(1, ...(r?.por_dia ?? []).map((d) => d.visitantes));

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <h1 className="font-serif text-3xl">Tráfego do site</h1>
      <p className="mt-1 text-sm text-mozz-gray">Contagem própria, sem dados pessoais. Começou a contar em 12/12/2026.</p>
      <div className="mt-4 flex gap-2">
        {PERIODOS.map((p) => (
          <Link
            key={p.dias}
            href={`/admin/trafego?dias=${p.dias}`}
            className={`px-3 py-2 text-sm ${dias === p.dias ? "bg-mozz-black font-semibold text-white" : "border border-stone-300"}`}
          >
            {p.rotulo}
          </Link>
        ))}
      </div>

      {!r || r.paginas === 0 ? (
        <p className="mt-8 text-sm">Ainda sem visitas registradas neste período.</p>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-3 gap-3">
            {[
              { n: r.visitantes, t: "Pessoas" },
              { n: r.sessoes, t: "Visitas" },
              { n: r.paginas, t: "Páginas abertas" }
            ].map((c) => (
              <div key={c.t} className="border border-stone-200 p-4">
                <p className="text-2xl font-semibold">{c.n}</p>
                <p className="text-xs text-mozz-gray">{c.t}</p>
              </div>
            ))}
          </div>

          <h2 className="mt-8 text-lg font-semibold">Do acesso à compra</h2>
          <ul className="mt-2 space-y-1.5">
            {ETAPAS.map((e) => {
              const n = funil.get(e.tipo) ?? 0;
              const pct = topo ? Math.round((n / topo) * 100) : 0;
              return (
                <li key={e.tipo} className="text-sm">
                  <div className="flex justify-between">
                    <span>{e.rotulo}</span>
                    <span>
                      {n} <span className="text-mozz-gray">({pct}%)</span>
                    </span>
                  </div>
                  <div className="mt-0.5 h-2 bg-stone-100">
                    <div className="h-2 bg-mozz-black" style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>

          <h2 className="mt-8 text-lg font-semibold">Pessoas por dia</h2>
          <ul className="mt-2 space-y-1">
            {r.por_dia.map((d) => (
              <li key={d.dia} className="flex items-center gap-2 text-sm">
                <span className="w-12 text-mozz-gray">{formatarDia(d.dia)}</span>
                <div className="h-3 flex-1 bg-stone-100">
                  <div className="h-3 bg-mozz-black" style={{ width: `${(d.visitantes / maxDia) * 100}%` }} />
                </div>
                <span className="w-10 text-right">{d.visitantes}</span>
              </li>
            ))}
          </ul>

          <div className="mt-8 grid gap-8 md:grid-cols-2">
            <section>
              <h2 className="text-lg font-semibold">De onde vêm</h2>
              <table className="mt-2 w-full text-sm">
                <tbody>
                  {r.origens.map((o) => (
                    <tr key={o.origem} className="border-b border-stone-100">
                      <td className="py-1.5">{o.origem}</td>
                      <td className="py-1.5 text-right">{o.visitantes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-mozz-gray">
                Aparelho: {r.dispositivos.map((d) => `${d.dispositivo} ${d.visitantes}`).join(" · ")}
              </p>
            </section>
            <section>
              <h2 className="text-lg font-semibold">Páginas mais abertas</h2>
              <table className="mt-2 w-full text-sm">
                <tbody>
                  {r.paginas_top.map((p) => (
                    <tr key={p.caminho} className="border-b border-stone-100">
                      <td className="max-w-[16rem] truncate py-1.5">{p.caminho}</td>
                      <td className="py-1.5 text-right">{p.visitas}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          <h2 className="mt-8 text-lg font-semibold">Peças mais vistas</h2>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-mozz-gray">
                <th className="py-1 font-normal">Peça</th>
                <th className="py-1 text-right font-normal">Vistas</th>
                <th className="py-1 text-right font-normal">Na sacola</th>
              </tr>
            </thead>
            <tbody>
              {r.produtos_top.map((p) => (
                <tr key={p.produto} className="border-b border-stone-100">
                  <td className="max-w-[18rem] truncate py-1.5">{p.produto}</td>
                  <td className="py-1.5 text-right">{p.vistas}</td>
                  <td className="py-1.5 text-right">{p.sacola}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
