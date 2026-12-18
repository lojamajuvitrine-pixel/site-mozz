import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { acessoAdmin, podeVer, type AreaAdmin } from "@/lib/admin";
import { clienteServico, etapaDoPedido, INICIO_OPERACAO } from "@/lib/operacao";

export const dynamic = "force-dynamic";

// Inicio do painel (06/12/2026, pedido do Brunno): resumo do dia + uma area por cartao. Cada
// pessoa ve so' as areas liberadas para ela (ver lib/admin.ts e /admin/acessos).
const AREAS: Array<{ href: string; titulo: string; texto: string; area: AreaAdmin }> = [
  { href: "/admin/operacao", titulo: "Hoje: separação e envio", texto: "Separar, embalar, postar e imprimir etiquetas", area: "operacao" },
  { href: "/admin/pedidos", titulo: "Pedidos", texto: "Lista de pedidos, rastreio e e-mail de envio", area: "pedidos" },
  { href: "/admin/carrinhos-abandonados", titulo: "Carrinhos parados", texto: "Quem não finalizou a compra, para chamar no WhatsApp", area: "carrinhos" },
  { href: "/admin/produtos", titulo: "Produtos, preços e loja", texto: "Preço especial, outlet, preço do site oficial, frete grátis e retirada", area: "produtos" },
  { href: "/admin/black-friday", titulo: "Campanhas", texto: "Black Friday e próximas campanhas", area: "campanhas" },
  { href: "/admin/crediario", titulo: "Crediário e cobrança", texto: "Saldo, pagamentos e situação de cada cliente da ficha financeira", area: "crediario" },
  { href: "/admin/acessos", titulo: "Cadastros e acessos", texto: "Cadastrar pessoas e escolher o que cada uma vê", area: "acessos" }
];

function inicioDeHojeBrasilia(): string {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  return `${hoje}T00:00:00-03:00`;
}

export default async function PaginaInicioAdmin() {
  const supabaseUsuario = createClient();
  const {
    data: { user }
  } = await supabaseUsuario.auth.getUser();
  if (!user) redirect("/admin/entrar?next=/admin");
  const acesso = await acessoAdmin(user.email);
  if (!acesso) redirect("/");

  const contagem = { separar: 0, embalar: 0, postar: 0, atencao: 0, carrinhos: 0 };
  const supabase = clienteServico();
  if (supabase) {
    const hoje = inicioDeHojeBrasilia();
    const [{ data: abertos }, { data: checkouts }, { data: pedidosHoje }] = await Promise.all([
      supabase
        .from("pedidos")
        .select("forma_envio, status_envio, melhor_envio_id, separado_em, embalado_em, postado_em, aguarda_cliente_postar")
        .is("postado_em", null)
        .gte("criado_em", INICIO_OPERACAO),
      supabase.from("checkouts").select("email, numeros_pedido").gte("atualizado_em", hoje),
      supabase.from("pedidos").select("numero_pedido, email").gte("criado_em", hoje)
    ]);
    for (const linha of abertos ?? []) {
      const etapa = etapaDoPedido(linha);
      if (etapa === "separar") contagem.separar++;
      else if (etapa === "embalar") contagem.embalar++;
      else if (etapa === "postar" || etapa === "entregar") contagem.postar++;
      if (linha.status_envio === "falha_etiqueta" || linha.status_envio === "problema" || (linha.forma_envio === "correios" && !linha.melhor_envio_id && linha.separado_em && !linha.aguarda_cliente_postar)) contagem.atencao++;
    }
    const numerosPagos = new Set((pedidosHoje ?? []).map((p) => String(p.numero_pedido)));
    const emailsPagos = new Set((pedidosHoje ?? []).map((p) => String(p.email ?? "").toLowerCase()));
    contagem.carrinhos = (checkouts ?? []).filter(
      (c) =>
        !((c.numeros_pedido as string[] | null) ?? []).some((n) => numerosPagos.has(n)) &&
        !emailsPagos.has(String(c.email ?? "").toLowerCase())
    ).length;
  }

  const resumo: Array<[string, number, string, boolean]> = [
    ["Separar", contagem.separar, "/admin/operacao", false],
    ["Embalar", contagem.embalar, "/admin/operacao", false],
    ["Postar", contagem.postar, "/admin/operacao", false],
    ["Atenção", contagem.atencao, "/admin/operacao", contagem.atencao > 0],
    ["Carrinhos parados hoje", contagem.carrinhos, "/admin/carrinhos-abandonados", false]
  ];

  return (
    <section className="mx-auto max-w-2xl pb-16">
      <header className="flex items-end justify-between border-b border-stone-200 pb-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.25em] text-mozz-gray">MOZZ · PAINEL</p>
          <h1 className="font-serif text-3xl">Olá, {acesso.nome || "equipe"}</h1>
        </div>
        <span className="text-xs text-mozz-gray">{acesso.nivel === "dono" ? "Acesso completo" : "Equipe"}</span>
      </header>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {resumo.map(([rotulo, n, href, alerta]) => (
          <Link
            key={rotulo}
            href={href}
            className={`flex flex-col gap-0.5 border p-3 ${alerta ? "border-red-200 bg-red-50 text-red-900" : "border-stone-200 bg-white"}`}
          >
            <span className="text-2xl font-semibold">{n}</span>
            <span className="text-xs">{rotulo}</span>
          </Link>
        ))}
      </div>

      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {AREAS.filter((area) => podeVer(acesso, area.area)).map((area) => (
          <li key={area.href}>
            <Link href={area.href} className="flex min-h-[88px] flex-col gap-1 border border-stone-200 bg-white p-4 hover:border-mozz-black">
              <span className="font-serif text-lg">{area.titulo}</span>
              <span className="text-sm text-mozz-gray">{area.texto}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
