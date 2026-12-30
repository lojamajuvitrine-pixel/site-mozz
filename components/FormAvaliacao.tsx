"use client";

import { useState } from "react";
import { LINK_AVALIAR_NO_GOOGLE } from "@/lib/avaliacoesTextos";

// Formulario de avaliacao da compra (30/12/2026) - textos aprovados pelo Brunno.
// Depois de enviar, o botao "Avaliar no Google" aparece para todo mundo, qualquer que seja a nota.
type Props = { token: string; primeiroNome: string; pecas: string[]; jaAvaliou: boolean; exemplo: boolean };

const ROTULOS = ["", "1 estrela", "2 estrelas", "3 estrelas", "4 estrelas", "5 estrelas"];

function Obrigada({ jaTinha }: { jaTinha: boolean }) {
  return (
    <div className="text-center">
      <p className="font-serif text-3xl mb-3">Obrigada!</p>
      <p className="text-[14.5px] text-mozz-gray mb-6">
        {jaTinha ? "Você já avaliou esta compra. " : ""}Se puder, avalie também a loja no Google.
      </p>
      <a
        href={LINK_AVALIAR_NO_GOOGLE}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block bg-mozz-black text-white text-[14.5px] font-semibold px-7 py-3.5"
      >
        Avaliar no Google
      </a>
      <p className="mt-6">
        <a href="/" className="text-[14px] underline underline-offset-4">
          Voltar para a loja
        </a>
      </p>
    </div>
  );
}

export default function FormAvaliacao({ token, primeiroNome, pecas, jaAvaliou, exemplo }: Props) {
  const [nota, setNota] = useState(0);
  const [comentario, setComentario] = useState("");
  const [autoriza, setAutoriza] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [concluido, setConcluido] = useState(false);

  if (jaAvaliou) return <Obrigada jaTinha />;
  if (concluido) return <Obrigada jaTinha={false} />;

  async function enviar() {
    if (nota < 1) {
      setErro("Toque nas estrelas para dar sua nota.");
      return;
    }
    setErro("");
    setEnviando(true);
    try {
      const resposta = await fetch("/api/avaliacao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, nota, comentario, autoriza })
      });
      const dados = (await resposta.json().catch(() => null)) as { ok?: boolean; mensagem?: string } | null;
      if (dados?.ok) setConcluido(true);
      else setErro(dados?.mensagem ?? "Não consegui gravar agora. Tente de novo em instantes.");
    } catch {
      setErro("Não consegui gravar agora. Tente de novo em instantes.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div>
      {exemplo && (
        <p className="mb-6 border border-black/20 px-3 py-2 text-[13px] text-mozz-gray">Página de exemplo: nada é gravado.</p>
      )}
      <h1 className="font-serif text-3xl mb-2">Como foi sua compra?</h1>
      <p className="text-[14.5px] text-mozz-gray mb-6">
        {primeiroNome ? `Oi, ${primeiroNome}! ` : ""}
        {pecas.length > 0 ? `Você comprou: ${pecas.join(", ")}.` : ""}
      </p>

      <div role="radiogroup" aria-label="Sua nota, de 1 a 5 estrelas" className="flex gap-1 mb-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={nota === n}
            aria-label={ROTULOS[n]}
            onClick={() => {
              setNota(n);
              setErro("");
            }}
            className={`h-12 w-12 text-[34px] leading-none ${n <= nota ? "text-mozz-black" : "text-black/20"}`}
          >
            ★
          </button>
        ))}
      </div>
      <p className="text-[13px] text-mozz-gray mb-6 h-5" aria-live="polite">
        {nota > 0 ? ROTULOS[nota] : ""}
      </p>

      <label htmlFor="comentario-avaliacao" className="block text-[14.5px] mb-2">
        Quer contar mais? (opcional)
      </label>
      <textarea
        id="comentario-avaliacao"
        value={comentario}
        onChange={(e) => setComentario(e.target.value.slice(0, 600))}
        rows={4}
        className="w-full px-3 py-2.5 border border-black/20 bg-white text-[14.5px] mb-4"
      />

      <label className="flex items-start gap-3 text-[14px] leading-snug mb-6">
        <input type="checkbox" checked={autoriza} onChange={(e) => setAutoriza(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
        <span>Autorizo a Mozz a publicar minha avaliação com meu primeiro nome e cidade</span>
      </label>

      <p className="text-[13.5px] text-red-700 min-h-5 mb-2" aria-live="polite">
        {erro}
      </p>
      <button
        type="button"
        onClick={enviar}
        disabled={enviando}
        className="w-full h-12 bg-mozz-black text-white text-[15px] font-semibold disabled:opacity-60"
      >
        {enviando ? "Enviando..." : "Enviar avaliação"}
      </button>
    </div>
  );
}
