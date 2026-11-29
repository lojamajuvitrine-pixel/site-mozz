"use client";

// Criar ou trocar a senha do painel (29/11/2026). Chega aqui depois do codigo por e-mail em
// /admin/entrar (o middleware so' deixa entrar o e-mail admin). Depois de salvar, encerra a
// sessao e volta pro login - a partir dai o painel so' abre com e-mail e senha.
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const campo = "border border-black/20 px-3 py-2.5 text-[14.5px] focus:outline-none focus:border-mozz-black w-full";

export default function PaginaNovaSenha() {
  const [senha, setSenha] = useState("");
  const [repetir, setRepetir] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (senha.length < 10) return setErro("A senha precisa ter pelo menos 10 caracteres.");
    if (senha !== repetir) return setErro("As duas senhas não são iguais.");
    setSalvando(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password: senha });
      if (error) {
        setErro(/weak|short|characters/i.test(error.message) ? "Senha fraca. Use letras, números e símbolos." : "Não foi possível salvar. Peça um código novo e tente de novo.");
        return;
      }
      await supabase.auth.signOut();
      window.location.assign("/admin/entrar?senha=ok");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="py-16 max-w-sm mx-auto">
      <p className="font-serif text-3xl mb-8 text-center">Criar nova senha</p>
      <form onSubmit={salvar} className="flex flex-col gap-3">
        <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Nova senha (mínimo de 10 caracteres)" autoComplete="new-password" className={campo} />
        <input type="password" value={repetir} onChange={(e) => setRepetir(e.target.value)} placeholder="Repita a senha" autoComplete="new-password" className={campo} />
        {erro && <p className="text-[13.5px] text-red-600">{erro}</p>}
        <button type="submit" disabled={salvando} className="text-[14.5px] py-3 bg-mozz-black text-white disabled:opacity-60">
          {salvando ? "Salvando..." : "Salvar senha"}
        </button>
      </form>
    </section>
  );
}
