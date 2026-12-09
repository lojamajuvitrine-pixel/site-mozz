"use client";

import Link from "next/link";
import { useState } from "react";
import { AREAS_ADMIN } from "@/lib/admin";

// Tela de cadastro e acessos do painel (06/12/2026): o dono cadastra a pessoa e escolhe o que ela
// ve. "Dono" ve tudo; "Equipe" ve so' as areas marcadas.
// vendedora: nome da vendedora no Bling (CRM, 09/12/2026) - define quais clientes a pessoa ve.
export type LinhaAcesso = { email: string; nome: string; nivel: "dono" | "equipe"; areas: string[]; vendedora: string };

const PADRAO_EQUIPE = ["operacao", "pedidos", "carrinhos"];

function rotuloArea(area: string): string {
  return AREAS_ADMIN.find((a) => a.area === area)?.rotulo ?? area;
}

export default function PainelAcessos({ inicial, meuEmail, vendedoras }: { inicial: LinhaAcesso[]; meuEmail: string; vendedoras: string[] }) {
  const [linhas, setLinhas] = useState(inicial);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [nivel, setNivel] = useState<"dono" | "equipe">("equipe");
  const [areas, setAreas] = useState<string[]>(PADRAO_EQUIPE);
  const [vendedora, setVendedora] = useState("");
  const [editando, setEditando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  function limpar() {
    setNome("");
    setEmail("");
    setNivel("equipe");
    setAreas(PADRAO_EQUIPE);
    setVendedora("");
    setEditando(false);
  }

  function editar(l: LinhaAcesso) {
    setNome(l.nome);
    setEmail(l.email);
    setNivel(l.nivel);
    setAreas(l.nivel === "dono" ? PADRAO_EQUIPE : l.areas);
    setVendedora(l.vendedora);
    setEditando(true);
    setAviso(null);
    document.getElementById("form-acesso")?.scrollIntoView({ behavior: "smooth" });
  }

  async function enviar(corpo: Record<string, unknown>) {
    setSalvando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/acessos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo)
      });
      if (r.status === 401) {
        setAviso({ ok: false, texto: "Entre de novo no painel com a senha." });
        return false;
      }
      const dados = (await r.json()) as { ok: boolean; mensagem: string; linhas?: LinhaAcesso[] };
      setAviso({ ok: dados.ok, texto: dados.mensagem });
      if (dados.linhas) setLinhas(dados.linhas);
      return dados.ok;
    } catch {
      setAviso({ ok: false, texto: "Sem conexão. Tente de novo." });
      return false;
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="mx-auto flex max-w-xl flex-col gap-4 pb-16">
      <header className="border-b border-stone-200 pb-3">
        <Link href="/admin" className="text-sm text-mozz-gray">
          ‹ Painel
        </Link>
        <h1 className="font-serif text-3xl">Cadastros e acessos</h1>
        <p className="text-sm text-mozz-gray">Quem entra no painel e o que cada pessoa vê.</p>
      </header>

      <ul className="flex flex-col gap-2">
        {linhas.map((l) => (
          <li key={l.email} className="flex flex-col gap-2 border border-stone-200 bg-white p-3">
            <div className="flex flex-col">
              <span className="text-sm font-semibold">
                {l.nome} · {l.nivel === "dono" ? "Dono (vê tudo)" : "Equipe"}
              </span>
              <span className="text-xs text-mozz-gray">{l.email}</span>
              {l.nivel === "equipe" && <span className="mt-1 text-xs">Vê: {l.areas.map(rotuloArea).join(", ") || "nada"}</span>}
              {l.nivel === "equipe" && l.areas.includes("clientes") && (
                <span className="text-xs">Clientes da vendedora: {l.vendedora || "não ligada (não vê nenhuma cliente)"}</span>
              )}
            </div>
            {l.email !== meuEmail && (
              <div className="flex gap-2">
                <button type="button" disabled={salvando} onClick={() => editar(l)} className="min-h-10 border border-mozz-black px-3 text-xs font-semibold">
                  Editar acessos
                </button>
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => {
                    if (window.confirm(`Tirar o acesso de ${l.nome}?`)) enviar({ acao: "remover", email: l.email });
                  }}
                  className="min-h-10 border border-stone-300 px-3 text-xs"
                >
                  Tirar acesso
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <form
        id="form-acesso"
        className="flex flex-col gap-3 border border-stone-200 bg-white p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await enviar({ acao: "adicionar", nome, email, nivel, areas, vendedora })) limpar();
        }}
      >
        <h2 className="font-serif text-lg">{editando ? `Editar acessos de ${nome}` : "Cadastrar pessoa"}</h2>
        <label className="flex flex-col gap-1 text-sm">
          Nome
          <input value={nome} onChange={(e) => setNome(e.target.value)} required className="min-h-11 border border-stone-300 px-3" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          E-mail
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            readOnly={editando}
            className="min-h-11 border border-stone-300 px-3 read-only:bg-stone-50"
          />
        </label>
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 font-semibold">Nível</legend>
          <label className="flex items-start gap-2">
            <input type="radio" name="nivel" checked={nivel === "dono"} onChange={() => setNivel("dono")} className="mt-1" />
            <span>
              <b>Dono</b>
              <span className="block text-xs text-mozz-gray">Vê tudo, inclusive esta tela de cadastros e acessos</span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="nivel" checked={nivel === "equipe"} onChange={() => setNivel("equipe")} className="mt-1" />
            <span>
              <b>Equipe</b>
              <span className="block text-xs text-mozz-gray">Vê só as áreas marcadas abaixo</span>
            </span>
          </label>
        </fieldset>
        {nivel === "equipe" && (
          <fieldset className="flex flex-col gap-2 text-sm">
            <legend className="mb-1 font-semibold">O que pode ver</legend>
            {AREAS_ADMIN.map(({ area, rotulo }) => (
              <label key={area} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={areas.includes(area)}
                  onChange={(e) => setAreas((atual) => (e.target.checked ? [...atual, area] : atual.filter((a) => a !== area)))}
                />
                {rotulo}
              </label>
            ))}
          </fieldset>
        )}
        {nivel === "equipe" && areas.includes("clientes") && (
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">Vendedora no Bling</span>
            <span className="text-xs text-mozz-gray">A pessoa vê só as clientes que compraram com esta vendedora.</span>
            <select value={vendedora} onChange={(e) => setVendedora(e.target.value)} className="min-h-11 border border-stone-300 bg-white px-2">
              <option value="">Escolha a vendedora</option>
              {[...new Set([...vendedoras, ...(vendedora ? [vendedora] : [])])].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex gap-2">
          <button type="submit" disabled={salvando} className="min-h-12 flex-1 bg-mozz-black text-sm font-semibold text-white disabled:opacity-40">
            {editando ? "Salvar acessos" : "Cadastrar"}
          </button>
          {editando && (
            <button type="button" onClick={limpar} className="min-h-12 border border-stone-300 px-4 text-sm">
              Cancelar
            </button>
          )}
        </div>
        <p className="text-xs text-mozz-gray">
          No primeiro acesso, a pessoa entra em lojamozz.com.br/admin/entrar, recebe um código no e-mail e cria a própria senha.
        </p>
      </form>

      {aviso && <p className={`text-sm ${aviso.ok ? "text-emerald-800" : "text-red-800"}`}>{aviso.texto}</p>}
    </section>
  );
}
