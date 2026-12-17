"use client";

import { useState } from "react";
import { mascararCelular } from "@/lib/celular";

// Bloco de cadastro da home (17/12/2026, pedido do Brunno): e-mail + WhatsApp em troca do
// cupom de 15% da primeira compra. O codigo aparece na hora, sem depender de e-mail chegar.
export default function CadastroCupom() {
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [cupom, setCupom] = useState<string | null>(null);

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const resposta = await fetch("/api/cadastro-cupom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, whatsapp })
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) setErro(dados?.erro ?? "Não foi possível concluir o cadastro. Tente de novo.");
      else setCupom(dados?.cupom ?? "PRIMEIRACOMPRA");
    } catch {
      setErro("Não foi possível concluir o cadastro. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="-mx-6 mt-12 bg-[#F4F1EC] px-6 py-10">
      <div className="max-w-md mx-auto">
        <h2 className="font-serif text-2xl md:text-3xl">Ganhe 15% na primeira compra</h2>
        {cupom ? (
          <div className="mt-4">
            <p className="text-[14.5px] text-mozz-black">Pronto! Use este cupom na sacola:</p>
            <p className="mt-3 inline-block border border-mozz-black px-5 py-3 text-[17px] font-semibold tracking-[0.2em]">{cupom}</p>
            <p className="mt-3 text-[12.5px] text-mozz-gray">Vale uma vez por CPF, na primeira compra. Não vale para peças em promoção.</p>
          </div>
        ) : (
          <form onSubmit={enviar} className="mt-3 flex flex-col gap-3">
            <p className="text-[14.5px] text-mozz-gray">Cadastre-se e receba o cupom na hora, além das novidades da Mozz.</p>
            <label className="text-[12.5px] text-mozz-gray" htmlFor="cadastro-email">
              Seu e-mail
            </label>
            <input
              id="cadastro-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@email.com"
              className="border border-black/25 bg-white px-3 py-3 text-[16px]"
            />
            <label className="text-[12.5px] text-mozz-gray" htmlFor="cadastro-whatsapp">
              Seu WhatsApp
            </label>
            <input
              id="cadastro-whatsapp"
              type="tel"
              required
              autoComplete="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(mascararCelular(e.target.value))}
              placeholder="(42) 90000-0000"
              className="border border-black/25 bg-white px-3 py-3 text-[16px]"
            />
            {erro && <p className="text-[13.5px] text-red-700">{erro}</p>}
            <button type="submit" disabled={enviando} className="mt-1 bg-mozz-black text-white py-3.5 text-[14.5px] font-semibold disabled:opacity-50">
              {enviando ? "Enviando..." : "Quero meu cupom"}
            </button>
            <p className="text-[11.5px] text-mozz-gray">Ao se cadastrar, você aceita receber ofertas da Mozz por e-mail e WhatsApp. Pode sair quando quiser.</p>
          </form>
        )}
      </div>
    </section>
  );
}
