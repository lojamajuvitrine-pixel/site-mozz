"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Cadastro da cobranca de uma cliente do crediario (17/12/2026): grupo (familia, juridico...),
// parcela combinada por mes e observacoes. Grava em /api/admin/crediario/cliente.
export default function FormClienteCrediario({
  chave,
  nome,
  grupo,
  grupos,
  parcelaCombinada,
  observacoes
}: {
  grupos: Array<{ id: string; rotulo: string }>;
  chave: string;
  nome: string;
  grupo: string;
  parcelaCombinada: number | null;
  observacoes: string;
}) {
  const router = useRouter();
  const [g, setG] = useState(grupo);
  const [parcela, setParcela] = useState(parcelaCombinada ? String(parcelaCombinada).replace(".", ",") : "");
  const [obs, setObs] = useState(observacoes);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setAviso(null);
    const valor = parcela.trim() ? Number(parcela.replace(/\./g, "").replace(",", ".")) : null;
    if (valor !== null && (!Number.isFinite(valor) || valor <= 0)) {
      setAviso({ ok: false, texto: "A parcela combinada precisa ser um valor maior que zero." });
      setSalvando(false);
      return;
    }
    try {
      const resposta = await fetch("/api/admin/crediario/cliente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chave, nome, grupo: g || null, parcelaCombinada: valor, observacoes: obs })
      });
      const json = (await resposta.json()) as { ok?: boolean; mensagem?: string };
      setAviso({ ok: !!json.ok, texto: json.ok ? "Salvo." : json.mensagem ?? "Não foi possível salvar." });
      if (json.ok) router.refresh();
    } catch {
      setAviso({ ok: false, texto: "Não foi possível salvar. Tente de novo." });
    }
    setSalvando(false);
  }

  return (
    <form onSubmit={salvar} className="grid gap-4 max-w-xl">
      <label className="block">
        <span className="block text-[13px] text-mozz-gray mb-1">Grupo</span>
        <select value={g} onChange={(e) => setG(e.target.value)} className="border border-black/20 px-3 py-2 text-[14px] w-full bg-white">
          {grupos.map((x) => (
            <option key={x.id} value={x.id}>
              {x.rotulo}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="block text-[13px] text-mozz-gray mb-1">Parcela combinada por mês (R$)</span>
        <input
          value={parcela}
          onChange={(e) => setParcela(e.target.value)}
          inputMode="decimal"
          placeholder="Ex.: 300,00"
          className="border border-black/20 px-3 py-2 text-[14px] w-48"
        />
      </label>
      <label className="block">
        <span className="block text-[13px] text-mozz-gray mb-1">Observações</span>
        <textarea
          value={obs}
          onChange={(e) => setObs(e.target.value)}
          rows={4}
          placeholder="O que foi combinado, melhor dia para cobrar, quem atende..."
          className="border border-black/20 px-3 py-2 text-[14px] w-full"
        />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={salvando} className="text-[14px] px-4 py-2 bg-mozz-black text-white disabled:opacity-50">
          {salvando ? "Salvando..." : "Salvar"}
        </button>
        {aviso && <p className={`text-[13.5px] ${aviso.ok ? "text-green-700" : "text-red-600"}`}>{aviso.texto}</p>}
      </div>
    </form>
  );
}
