"use client";

import { useState } from "react";

type Aceita = "sim" | "nao" | "nao_perguntado";

// Parte editavel da ficha da cliente no CRM: "aceita receber novidades" e anotacoes livres.
export default function FichaClienteEditar({ contatoId, anotacoes, aceita }: { contatoId: number; anotacoes: string; aceita: Aceita }) {
  const [texto, setTexto] = useState(anotacoes);
  const [opcao, setOpcao] = useState<Aceita>(aceita);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    setSalvando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/clientes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "salvar", contatoId, anotacoes: texto, aceita: opcao })
      });
      const dados = (await r.json().catch(() => ({}))) as { ok?: boolean; mensagem?: string };
      if (r.status === 401) setAviso({ ok: false, texto: "Entre de novo no painel com a senha." });
      else setAviso({ ok: !!dados.ok, texto: dados.mensagem ?? "Não consegui salvar." });
    } catch {
      setAviso({ ok: false, texto: "Sem conexão. Tente de novo." });
    } finally {
      setSalvando(false);
    }
  }

  const opcoes: Array<[Aceita, string]> = [
    ["sim", "Sim"],
    ["nao", "Não"],
    ["nao_perguntado", "Não perguntado"]
  ];

  return (
    <div className="flex flex-col gap-3 border border-stone-200 bg-white p-4">
      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1 font-semibold">Aceita receber novidades?</legend>
        <div className="flex flex-wrap gap-2">
          {opcoes.map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              onClick={() => setOpcao(valor)}
              className={`min-h-10 border px-3 text-xs ${opcao === valor ? "border-mozz-black bg-mozz-black text-white" : "border-stone-300"}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Anotações</span>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={4}
          placeholder="Ex.: prefere vestido longo, não gosta de amarelo"
          className="border border-stone-300 p-2 text-sm"
        />
      </label>
      <button type="button" onClick={salvar} disabled={salvando} className="min-h-11 bg-mozz-black text-sm font-semibold text-white disabled:opacity-40">
        Salvar
      </button>
      {aviso && <p className={`text-sm ${aviso.ok ? "text-emerald-800" : "text-red-800"}`}>{aviso.texto}</p>}
    </div>
  );
}
