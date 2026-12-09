"use client";

import Link from "next/link";
import { useState } from "react";
import type { TarefaHoje } from "@/lib/crm";

// Cartoes da tela "Hoje" do CRM: abrir o WhatsApp com a mensagem pronta e marcar como feito.
// No pos-venda, ao marcar feito a vendedora ja' registra se a cliente quer receber novidades.
export default function TarefasHoje({ tarefas, mostrarVendedora }: { tarefas: TarefaHoje[]; mostrarVendedora: boolean }) {
  const [feitas, setFeitas] = useState<Set<string>>(new Set());
  const [perguntando, setPerguntando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function marcarFeito(t: TarefaHoje, aceita?: "sim" | "nao") {
    const chave = `${t.motivo}|${t.contatoId}|${t.referencia}`;
    setSalvando(true);
    setErro(null);
    try {
      const r = await fetch("/api/admin/clientes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "feito", contatoId: t.contatoId, motivo: t.motivo, referencia: t.referencia, aceita })
      });
      const dados = (await r.json().catch(() => ({}))) as { ok?: boolean; mensagem?: string };
      if (!r.ok || !dados.ok) {
        setErro(r.status === 401 ? "Entre de novo no painel com a senha." : dados.mensagem ?? "Não consegui salvar.");
        return;
      }
      setFeitas((atual) => new Set(atual).add(chave));
      setPerguntando(null);
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <ul className="flex flex-col gap-2">
      {erro && <li className="text-sm text-red-800">{erro}</li>}
      {tarefas.map((t) => {
        const chave = `${t.motivo}|${t.contatoId}|${t.referencia}`;
        if (feitas.has(chave)) return null;
        return (
          <li key={chave} className="flex flex-col gap-2 border border-stone-200 bg-white p-3">
            <div className="flex flex-col">
              <Link href={`/admin/clientes/${t.contatoId}`} className="text-sm font-semibold underline-offset-2 hover:underline">
                {t.nome || "Cliente sem nome"}
              </Link>
              <span className="text-xs text-mozz-gray">{t.detalhe}</span>
              {mostrarVendedora && <span className="text-xs text-mozz-gray">Vendedora: {t.vendedora ?? "sem vendedora"}</span>}
            </div>
            {perguntando === chave ? (
              <div className="flex flex-col gap-2">
                <span className="text-sm">Ela quer receber novidades?</span>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={salvando} onClick={() => marcarFeito(t, "sim")} className="min-h-10 bg-mozz-black px-3 text-xs font-semibold text-white">
                    Sim
                  </button>
                  <button type="button" disabled={salvando} onClick={() => marcarFeito(t, "nao")} className="min-h-10 border border-mozz-black px-3 text-xs font-semibold">
                    Não
                  </button>
                  <button type="button" disabled={salvando} onClick={() => marcarFeito(t)} className="min-h-10 border border-stone-300 px-3 text-xs">
                    Ainda não respondeu
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {t.whatsapp ? (
                  <a href={t.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center bg-mozz-black px-3 text-xs font-semibold text-white">
                    Abrir WhatsApp
                  </a>
                ) : (
                  <span className="inline-flex min-h-10 items-center text-xs text-mozz-gray">Sem telefone no cadastro</span>
                )}
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => (t.motivo === "pos_venda" && t.aceita === "nao_perguntado" ? setPerguntando(chave) : marcarFeito(t))}
                  className="min-h-10 border border-mozz-black px-3 text-xs font-semibold"
                >
                  Feito
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
