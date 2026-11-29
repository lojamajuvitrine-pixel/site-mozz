"use client";

// Login do painel administrativo com E-MAIL E SENHA (29/11/2026, pedido do Brunno). O login
// das clientes (/conta/entrar, por codigo) continua igual e NAO abre o painel - o middleware
// exige sessao aberta por senha em /admin. "Esqueci minha senha" usa o mesmo codigo de 6+
// digitos por e-mail das clientes (link nao serve: o Safe Links do Hotmail consome o link antes
// do clique - ver app/conta/entrar/page.tsx) e leva pra /admin/nova-senha.
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const campo = "border border-black/20 px-3 py-2.5 text-[14.5px] focus:outline-none focus:border-mozz-black w-full";
const botao = "text-[14.5px] py-3 bg-mozz-black text-white disabled:opacity-60";

function FormularioAdmin() {
  const params = useSearchParams();
  const router = useRouter();
  const next = params.get("next")?.startsWith("/admin") ? params.get("next")! : "/admin";
  const [etapa, setEtapa] = useState<"senha" | "esqueci" | "codigo">("senha");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(
    params.get("senha") === "ok" ? "Senha salva. Entre com seu e-mail e a nova senha." : null
  );

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const { error } = await createClient().auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha });
      if (error) {
        setErro(/rate|too many/i.test(error.message) ? "Muitas tentativas. Aguarde alguns minutos." : "E-mail ou senha incorretos.");
        return;
      }
      router.push(next);
      router.refresh();
    } finally {
      setEnviando(false);
    }
  }

  async function pedirCodigo(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      // shouldCreateUser: false - o codigo so' sai pra e-mail que ja existe
      await createClient().auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false } });
      setEtapa("codigo");
    } finally {
      setEnviando(false);
    }
  }

  async function confirmarCodigo(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const { error } = await createClient().auth.verifyOtp({ email: email.trim().toLowerCase(), token: codigo.trim(), type: "email" });
      if (error) {
        setErro("Código inválido ou expirado. Peça um código novo.");
        return;
      }
      router.push("/admin/nova-senha");
      router.refresh();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="py-16 max-w-sm mx-auto">
      <p className="font-serif text-3xl mb-1 text-center">Acesso administrativo</p>

      {etapa === "senha" && (
        <form onSubmit={entrar} className="flex flex-col gap-3 mt-8">
          {aviso && <p className="text-[13.5px] text-green-700">{aviso}</p>}
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" autoComplete="username" className={campo} />
          <div className="relative">
            <input
              type={mostrar ? "text" : "password"}
              required
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Senha"
              autoComplete="current-password"
              className={`${campo} pr-20`}
            />
            <button type="button" onClick={() => setMostrar((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[12.5px] text-mozz-gray underline">
              {mostrar ? "Ocultar" : "Mostrar"}
            </button>
          </div>
          {erro && <p className="text-[13.5px] text-red-600">{erro}</p>}
          <button type="submit" disabled={enviando} className={botao}>
            {enviando ? "Entrando..." : "Entrar"}
          </button>
          <button
            type="button"
            onClick={() => {
              setEtapa("esqueci");
              setErro(null);
              setAviso(null);
            }}
            className="text-[13px] text-mozz-gray underline"
          >
            Esqueci minha senha
          </button>
        </form>
      )}

      {etapa === "esqueci" && (
        <form onSubmit={pedirCodigo} className="flex flex-col gap-3 mt-8">
          <p className="text-[14.5px] text-mozz-gray">Digite seu e-mail. Se ele tiver acesso, enviamos um código para criar uma nova senha.</p>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-mail" className={campo} />
          <button type="submit" disabled={enviando} className={botao}>
            {enviando ? "Enviando..." : "Enviar código"}
          </button>
          <button type="button" onClick={() => setEtapa("senha")} className="text-[13px] text-mozz-gray underline">
            Voltar
          </button>
        </form>
      )}

      {etapa === "codigo" && (
        <form onSubmit={confirmarCodigo} className="flex flex-col gap-3 mt-8">
          <p className="text-[14.5px] text-mozz-gray">Se o e-mail tiver acesso, chegou um código em <strong>{email}</strong>.</p>
          <input
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 10))}
            placeholder="Código recebido por e-mail"
            inputMode="numeric"
            autoFocus
            className={`${campo} text-[20px] tracking-[0.3em] text-center`}
          />
          {erro && <p className="text-[13.5px] text-red-600">{erro}</p>}
          <button type="submit" disabled={enviando || codigo.length < 6} className={botao}>
            {enviando ? "Conferindo..." : "Continuar"}
          </button>
        </form>
      )}
    </section>
  );
}

export default function PaginaEntrarAdmin() {
  return (
    <Suspense>
      <FormularioAdmin />
    </Suspense>
  );
}
