"use client";

import Link from "next/link";
import { useState } from "react";

export type LinhaAcesso = { email: string; nome: string; nivel: "dono" | "equipe" };

const TEXTO_NIVEL = {
  dono: "Vê tudo: preços, campanhas, configurações e acessos",
  equipe: "Vê só Hoje (separação e envio), Pedidos e Carrinhos parados"
};

export default function PainelAcessos({ inicial, meuEmail }: { inicial: LinhaAcesso[]; meuEmail: string }) {
  const [linhas, setLinhas] = useState(inicial);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [nivel, setNivel] = useState<"dono" | "equipe">("equipe");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function enviar(corpo: Record<string, string>) {
    setSalvando(true);
    setAviso(null);
    try {
      const r = await fetch("/api/admin/acessos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo)
      });
      const dados = (await r.json()) as { ok: boolean; mensagem: string; linhas?: LinhaAcesso[] };
      if (r.status === 401) {
        setAviso({ ok: false, texto: "Entre de novo no painel com a senha." });
        return false;
      }
      setAviso({ ok: dados.ok, texto: dados.mensagem });
      if (dados.linhas) setLinhas(dados.linhas);
      return dados.ok;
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
        <h1 className="font-serif text-3xl">Acessos</h1>
        <p className="text-sm text-mozz-gray">Quem entra no painel e o que cada pessoa vê.</p>
      </header>

      <ul className="flex flex-col gap-2">
        {linhas.map((l) => (
          <li key={l.email} className="flex items-center justify-between gap-3 border border-stone-200 bg-white p-3">
            <div className="flex flex-col">
              <span className="text-sm font-semibold">
                {l.nome} · {l.nivel === "dono" ? "Dono" : "Equipe"}
              </span>
              <span className="text-xs text-mozz-gray">{l.email}</span>
            </div>
            {l.email !== meuEmail && (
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
            )}
          </li>
        ))}
      </ul>

      <form
        className="flex flex-col gap-3 border border-stone-200 bg-white p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await enviar({ acao: "adicionar", nome, email, nivel })) {
            setNome("");
            setEmail("");
            setNivel("equipe");
          }
        }}
      >
        <h2 className="font-serif text-lg">Dar acesso a alguém</h2>
        <label className="flex flex-col gap-1 text-sm">
          Nome
          <input value={nome} onChange={(e) => setNome(e.target.value)} required className="min-h-11 border border-stone-300 px-3" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="min-h-11 border border-stone-300 px-3" />
        </label>
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1">Nível</legend>
          {(["equipe", "dono"] as const).map((n) => (
            <label key={n} className="flex items-start gap-2">
              <input type="radio" name="nivel" checked={nivel === n} onChange={() => setNivel(n)} className="mt-1" />
              <span>
                <b>{n === "dono" ? "Dono" : "Equipe"}</b>
                <span className="block text-xs text-mozz-gray">{TEXTO_NIVEL[n]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <button type="submit" disabled={salvando} className="min-h-12 bg-mozz-black text-sm font-semibold text-white disabled:opacity-40">
          Dar acesso
        </button>
        <p className="text-xs text-mozz-gray">
          No primeiro acesso, a pessoa entra em lojamozz.com.br/admin/entrar, recebe um código no e-mail e cria a própria senha.
        </p>
      </form>

      {aviso && <p className={`text-sm ${aviso.ok ? "text-emerald-800" : "text-red-800"}`}>{aviso.texto}</p>}
    </section>
  );
}
