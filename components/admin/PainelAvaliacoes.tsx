"use client";

import { useEffect, useState } from "react";
import type { AvaliacaoPainel, PedidoSemConfirmacao } from "@/lib/avaliacoes";
import { notaPorExtenso } from "@/lib/avaliacoesTextos";

// Avaliacoes no painel (30/12/2026) - ver lib/avaliacoes.ts e app/api/admin/avaliacoes.
type Resposta = { ok: boolean; mensagem?: string; lista?: AvaliacaoPainel[]; total?: number; media?: number; semConfirmacao?: PedidoSemConfirmacao[] };

const BOTAO = "h-11 px-4 bg-mozz-black text-white text-[14px] disabled:opacity-40";
const BOTAO_CLARO = "h-11 px-4 border border-black/20 bg-white text-[14px] disabled:opacity-40";
const SITUACAO: Record<AvaliacaoPainel["status"], string> = {
  pendente: "Comentário esperando sua decisão",
  aprovada: "Comentário publicado",
  recusada: "Comentário não publicado"
};

function dataCurta(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export default function PainelAvaliacoes() {
  const [dados, setDados] = useState<Resposta | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [marcando, setMarcando] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");

  async function carregar() {
    const r = await fetch("/api/admin/avaliacoes", { cache: "no-store" });
    setDados((await r.json().catch(() => ({ ok: false, mensagem: "Não consegui carregar." }))) as Resposta);
  }

  useEffect(() => {
    carregar();
  }, []);

  async function decidir(id: number, publicar: boolean) {
    setOcupado(id);
    setAviso("");
    try {
      const r = await fetch("/api/admin/avaliacoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, publicar })
      });
      const resposta = (await r.json().catch(() => ({ ok: false }))) as Resposta;
      if (resposta.lista) setDados(resposta);
      if (!resposta.ok) setAviso(resposta.mensagem ?? "Não consegui gravar. Tente de novo.");
    } finally {
      setOcupado(null);
    }
  }

  async function recebeu(numero: string) {
    setMarcando(numero);
    setAviso("");
    try {
      const r = await fetch("/api/admin/avaliacoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entregue: numero })
      });
      const resposta = (await r.json().catch(() => ({ ok: false }))) as Resposta;
      if (resposta.lista) setDados(resposta);
      if (!resposta.ok) setAviso(resposta.mensagem ?? "Não consegui gravar. Tente de novo.");
    } finally {
      setMarcando(null);
    }
  }

  if (!dados) return <p className="text-[14.5px] text-mozz-gray">Carregando...</p>;
  if (!dados.ok) return <p className="text-[14.5px] text-red-700">{dados.mensagem ?? "Sem permissão."}</p>;
  const lista = dados.lista ?? [];
  const semConfirmacao = dados.semConfirmacao ?? [];

  return (
    <div className="max-w-2xl">
      <p className="text-[15px] mb-4">
        {lista.length === 0
          ? "Nenhuma avaliação recebida ainda."
          : `${dados.total} avaliações recebidas · média ${notaPorExtenso(dados.media ?? 0)} de 5`}
      </p>
      <p className="text-[13.5px] text-red-700 min-h-5" aria-live="polite">
        {aviso}
      </p>
      {lista.map((a) => {
        const temComentario = !!a.comentario?.trim();
        return (
          <div key={a.id} className="border-t border-black/10 py-4">
            <p className="text-[15px]">
              <span className="tracking-[2px]">{"★".repeat(a.nota)}</span>
              <span className="tracking-[2px] text-black/20">{"★".repeat(5 - a.nota)}</span>
              <span className="ml-2 text-mozz-gray text-[13.5px]">
                {[a.nome_publico, a.cidade].filter(Boolean).join(", ")} · {dataCurta(a.criado_em)} · pedido {a.numero_pedido}
              </span>
            </p>
            {a.pecas.length > 0 && <p className="text-[13.5px] text-mozz-gray mt-1">{a.pecas.join(", ")}</p>}
            {temComentario ? (
              <p className="mt-2 text-[14.5px] leading-relaxed">“{a.comentario}”</p>
            ) : (
              <p className="mt-2 text-[13.5px] text-mozz-gray">Só deu a nota, sem comentário.</p>
            )}
            {temComentario && !a.autoriza_publicar && (
              <p className="mt-2 text-[13.5px] text-mozz-gray">A pessoa não autorizou publicar o comentário.</p>
            )}
            {temComentario && a.autoriza_publicar && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" className={BOTAO} disabled={ocupado === a.id || a.status === "aprovada"} onClick={() => decidir(a.id, true)}>
                  Publicar comentário
                </button>
                <button type="button" className={BOTAO_CLARO} disabled={ocupado === a.id || a.status === "recusada"} onClick={() => decidir(a.id, false)}>
                  Não publicar
                </button>
                <span className="text-[13.5px] text-mozz-gray">{SITUACAO[a.status]}</span>
              </div>
            )}
          </div>
        );
      })}

      <h2 className="font-serif text-2xl mt-10 mb-1">Entrega sem confirmação</h2>
      <p className="text-[14px] text-mozz-gray mb-3">
        Pedidos postados há mais de 10 dias que o Melhor Envio não confirmou como entregues. Confira o rastreio e marque quem
        recebeu: o pedido de avaliação só sai depois da entrega.
      </p>
      {semConfirmacao.length === 0 && <p className="text-[14.5px]">Nenhum pedido nessa situação.</p>}
      {semConfirmacao.map((p) => (
        <div key={p.numero} className="border-t border-black/10 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-[220px] flex-1">
            <p className="text-[14.5px]">{p.nome}</p>
            <p className="text-[13.5px] text-mozz-gray">
              Pedido {p.numero} · postado em {dataCurta(p.postadoEm)}
              {p.codigo ? ` · ${p.codigo}` : " · sem código de rastreio"}
            </p>
          </div>
          {p.link && (
            <a href={p.link} target="_blank" rel="noopener noreferrer" className="text-[14px] underline underline-offset-4">
              Ver rastreio
            </a>
          )}
          <button type="button" className={BOTAO_CLARO} disabled={marcando === p.numero} onClick={() => recebeu(p.numero)}>
            Cliente recebeu
          </button>
        </div>
      ))}
    </div>
  );
}
