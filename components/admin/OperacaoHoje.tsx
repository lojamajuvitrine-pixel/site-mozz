"use client";

import Link from "next/link";
import { useState } from "react";
import type { PedidoOperacao } from "@/lib/operacao";

const ROTULO: Record<string, { texto: string; classe: string }> = {
  separar: { texto: "Separar", classe: "bg-amber-50 text-amber-900" },
  embalar: { texto: "Embalar", classe: "bg-sky-50 text-sky-900" },
  postar: { texto: "Postar", classe: "bg-emerald-50 text-emerald-900" },
  entregar: { texto: "Entregar na loja", classe: "bg-emerald-50 text-emerald-900" }
};

function operador(): string {
  try {
    return window.localStorage.getItem("mozz-operador") ?? "";
  } catch {
    return "";
  }
}

export default function OperacaoHoje({ pedidos: iniciais, hoje }: { pedidos: PedidoOperacao[]; hoje: string }) {
  const [pedidos, setPedidos] = useState(iniciais);
  const [aviso, setAviso] = useState<string | null>(null);
  const [imprimindo, setImprimindo] = useState(false);
  const [marcando, setMarcando] = useState<string | null>(null);

  const contar = (etapa: string) => pedidos.filter((p) => p.etapa === etapa).length;
  // Desde 11/12/2026 a etiqueta so' sai depois de separar: sem etiqueta antes disso e' normal.
  const comFalha = pedidos.filter((p) => p.statusEnvio === "problema" || (p.formaEnvio === "correios" && !p.melhorEnvioId && p.etapa !== "separar" && !p.aguardaClientePostar));
  const paraImprimir = pedidos.filter((p) => p.etapa === "separar" || p.etapa === "embalar");
  // Etiqueta dos Correios: todo pedido que ja' tem etiqueta e ainda nao foi postado.
  const comEtiquetaCorreios = pedidos.filter((p) => p.formaEnvio === "correios" && p.melhorEnvioId && p.etapa !== "concluido");

  async function imprimirCorreios() {
    setImprimindo(true);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/operacao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "imprimir-correios", numeros: comEtiquetaCorreios.map((p) => p.numero) })
      });
      const dados = (await r.json()) as { ok: boolean; mensagem: string; url?: string };
      if (dados.ok && dados.url) window.open(dados.url, "_blank");
      else setAviso(r.status === 401 ? "Entre de novo no painel com a senha de admin." : dados.mensagem);
    } finally {
      setImprimindo(false);
    }
  }

  async function jaEnviado(numero: string) {
    if (!window.confirm(`Tirar ${numero} da lista? Use só para pedido que já foi enviado antes do painel.`)) return;
    const r = await fetch("/api/admin/operacao", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "enviado-antigo", numero, operador: operador() })
    });
    if (r.ok) setPedidos((lista) => lista.filter((p) => p.numero !== numero));
    else setAviso(r.status === 401 ? "Entre de novo no painel com a senha de admin." : "Não consegui tirar o pedido da lista.");
  }

  // 18/12/2026: check "Postado" na propria lista - a vendedora marca quando o pacote ja' esta' nos
  // Correios e o pedido sai do "Postar", sem precisar abrir o pedido nem ler a etiqueta.
  async function marcarPostado(numero: string, nome: string) {
    if (marcando) return;
    if (!window.confirm(`O pacote de ${nome} já está nos Correios?`)) return;
    setMarcando(numero);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/operacao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "postado-na-caixa", numero, operador: operador() })
      });
      const dados = (await r.json().catch(() => null)) as { ok: boolean; mensagem: string } | null;
      if (r.ok && dados?.ok) setPedidos((lista) => lista.filter((p) => p.numero !== numero));
      else setAviso(r.status === 401 ? "Entre de novo no painel com a senha de admin." : (dados?.mensagem ?? "Não consegui marcar o pedido como postado."));
    } finally {
      setMarcando(null);
    }
  }

  return (
    <section className="mx-auto max-w-xl pb-16">
      <header className="flex items-end justify-between border-b border-stone-200 pb-3">
        <div>
          <Link href="/admin" className="text-sm text-mozz-gray">
            ‹ Painel
          </Link>
          <p className="text-[11px] font-semibold tracking-[0.25em] text-mozz-gray">MOZZ · OPERAÇÃO</p>
          <h1 className="font-serif text-3xl">Hoje</h1>
        </div>
        <span className="text-sm text-mozz-gray">{hoje}</span>
      </header>

      <div className="mt-4 grid grid-cols-4 gap-2">
        {[
          ["Separar", contar("separar")],
          ["Embalar", contar("embalar")],
          ["Postar", contar("postar") + contar("entregar")]
        ].map(([rotulo, n]) => (
          <div key={rotulo} className="border border-stone-200 bg-white p-2">
            <p className="text-2xl font-semibold">{n}</p>
            <p className="text-xs text-mozz-gray">{rotulo}</p>
          </div>
        ))}
        <div className={`border p-2 ${comFalha.length ? "border-red-200 bg-red-50 text-red-900" : "border-stone-200 bg-white"}`}>
          <p className="text-2xl font-semibold">{comFalha.length}</p>
          <p className="text-xs">Atenção</p>
        </div>
      </div>

      {comFalha.map((p) => (
        <div key={p.numero} className="mt-3 border border-red-200 bg-red-50 p-3 text-sm text-red-900">
          {p.statusEnvio === "problema" ? (
            <>
              <p className="font-semibold">Pedido com problema · {p.numero}</p>
              <p>{p.problema ?? "Peça não encontrada na separação."} O Brunno está resolvendo com a cliente.</p>
            </>
          ) : (
            <>
              <p className="font-semibold">Etiqueta dos Correios não gerada · {p.numero}</p>
              <p>Abra o pedido e toque em &quot;Gerar etiqueta dos Correios&quot;. Se não sair, falta saldo no Melhor Envio.</p>
            </>
          )}
        </div>
      ))}

      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={imprimirCorreios}
          disabled={imprimindo || comEtiquetaCorreios.length === 0}
          className="min-h-12 bg-mozz-black px-4 text-sm font-semibold text-white disabled:opacity-40"
        >
          {imprimindo ? "Gerando PDF..." : `Imprimir etiquetas dos Correios (${comEtiquetaCorreios.length})`}
        </button>
        <Link
          href={`/admin/operacao/etiquetas?p=${encodeURIComponent(paraImprimir.map((p) => p.numero).join(","))}`}
          target="_blank"
          className={`flex min-h-12 items-center justify-center border border-mozz-black px-4 text-sm font-semibold ${paraImprimir.length === 0 ? "pointer-events-none opacity-40" : ""}`}
        >
          Imprimir etiquetas internas Mozz ({paraImprimir.length})
        </Link>
        {aviso && <p className="text-sm text-red-800">{aviso}</p>}
      </div>

      <h2 className="mt-6 text-xs font-semibold tracking-[0.2em] text-mozz-gray">PEDIDOS EM ABERTO</h2>
      {pedidos.length === 0 && <p className="mt-3 text-sm text-mozz-gray">Nenhum pedido em aberto.</p>}
      <ul className="mt-3 flex flex-col gap-3">
        {pedidos.map((p) => {
          const pecas = p.itens.reduce((s, i) => s + i.quantidade, 0);
          const rotulo = ROTULO[p.etapa] ?? { texto: p.etapa, classe: "bg-stone-100" };
          const envio = p.formaEnvio === "correios" ? (p.servico ?? "Correios") : "Retirada";
          return (
            <li key={p.numero} className="border border-stone-200 bg-white">
              <div className="flex">
              <Link href={`/admin/operacao/${encodeURIComponent(p.numero)}`} className="flex min-w-0 flex-1 gap-3 p-3">
                {p.itens[0]?.imagem ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.itens[0].imagem} alt="" className="h-[72px] w-14 bg-mozz-stone object-cover" />
                ) : (
                  <div className="h-[72px] w-14 bg-mozz-stone" />
                )}
                <div className="flex flex-1 flex-col gap-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {p.nome.split(" ")[0]} {p.nome.split(" ").slice(-1)[0]?.charAt(0)}. · {p.cidade ?? "-"}/{p.uf ?? ""}
                    </span>
                    <span className={`self-start px-1.5 py-0.5 text-[11px] font-semibold ${envio.toUpperCase().includes("SEDEX") ? "bg-mozz-black text-white" : "border border-mozz-black"}`}>
                      {envio.toUpperCase()}
                    </span>
                  </div>
                  <span className="text-xs text-mozz-gray">
                    {p.numero} · {pecas} {pecas === 1 ? "peça" : "peças"}
                  </span>
                  {p.trocaDe && (
                    <span className={`self-start px-1.5 py-0.5 text-xs font-semibold ${p.aguardaClientePostar ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-800"}`}>
                      Troca · {p.aguardaClientePostar ? "aguardando a cliente postar" : "liberada para envio"}
                    </span>
                  )}
                  <span className={`self-start px-1.5 py-0.5 text-xs font-semibold ${rotulo.classe}`}>{rotulo.texto}</span>
                </div>
              </Link>
              {p.etapa === "postar" && p.melhorEnvioId && (
                <button
                  type="button"
                  onClick={() => marcarPostado(p.numero, p.nome.split(" ")[0])}
                  disabled={marcando === p.numero}
                  aria-label={`Marcar o pedido de ${p.nome.split(" ")[0]} como postado`}
                  className="flex w-[76px] shrink-0 flex-col items-center justify-center gap-1 border-l border-stone-200 text-[11px] font-semibold disabled:opacity-50"
                >
                  <span className={`flex h-7 w-7 items-center justify-center border-2 border-mozz-black text-base leading-none ${marcando === p.numero ? "bg-mozz-black text-white" : "bg-white"}`}>
                    {marcando === p.numero ? "✓" : ""}
                  </span>
                  Postado
                </button>
              )}
              </div>
              {!p.separadoEm && (
                <button type="button" onClick={() => jaEnviado(p.numero)} className="w-full border-t border-stone-100 py-2 text-xs text-mozz-gray">
                  Já foi enviado antes do painel
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
