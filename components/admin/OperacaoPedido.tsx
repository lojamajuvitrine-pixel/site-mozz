"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ItemOperacao, PedidoOperacao } from "@/lib/operacao";
import LeitorCodigo from "@/components/admin/LeitorCodigo";
import { MOTIVOS_PROBLEMA } from "@/lib/motivosProblema";

const TITULO: Record<string, string> = {
  separar: "Separar pedido",
  embalar: "Embalar pedido",
  postar: "Postar pedido",
  entregar: "Entregar na loja",
  concluido: "Pedido concluído"
};

const INSTRUCAO: Record<string, string> = {
  separar: "Leia a etiqueta Mozz de cada peça.",
  embalar: "Leia o QR da etiqueta interna Mozz e depois cada peça no pacote.",
  postar: "Leia o código de rastreio da etiqueta dos Correios colada no pacote.",
  entregar: "Quando a cliente retirar, toque em \"Entregue na loja\".",
  concluido: "Nada a fazer neste pedido."
};

function vibrar(ms: number | number[]) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* sem vibracao */
  }
}

function hora(iso: string | null) {
  return iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "";
}

function CartaoItem({ item, etapa }: { item: ItemOperacao; etapa: string }) {
  const feitas = etapa === "separar" ? item.separadas : item.embaladas;
  const conferindo = etapa === "separar" || etapa === "embalar";
  const ok = !conferindo || feitas >= item.quantidade;
  return (
    <div className={`flex gap-3 bg-white p-2.5 ${conferindo && ok ? "border-2 border-emerald-700" : "border border-stone-200"}`}>
      {item.imagem ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imagem} alt={item.nome} className="h-[92px] w-[72px] bg-mozz-stone object-cover" />
      ) : (
        <div className="h-[92px] w-[72px] bg-mozz-stone" />
      )}
      <div className="flex flex-1 flex-col gap-0.5">
        <span className="text-sm font-semibold">
          {item.nome}
          {item.marca ? ` · ${item.marca}` : ""}
        </span>
        <span className="text-sm">
          {[item.cor, item.tamanho && `Tamanho ${item.tamanho}`, `${item.quantidade} un.`].filter(Boolean).join(" · ")}
        </span>
        <span className="font-mono text-xs text-mozz-gray">{item.codigo ? `SKU ${item.codigo}` : "Sem código no Bling"}</span>
        {conferindo && (
          <span className={`text-xs font-semibold ${ok ? "text-emerald-800" : "text-amber-800"}`}>
            {ok ? "Conferida" : `Falta conferir${item.quantidade > 1 ? ` (${feitas} de ${item.quantidade})` : ""}`}
          </span>
        )}
      </div>
    </div>
  );
}

export default function OperacaoPedido({ inicial }: { inicial: PedidoOperacao }) {
  const [pedido, setPedido] = useState(inicial);
  const [retorno, setRetorno] = useState<{ ok: boolean; mensagem: string } | null>(null);
  const [operador, setOperador] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [abrirProblema, setAbrirProblema] = useState(false);
  const [itensProblema, setItensProblema] = useState<number[]>([]);
  const [motivo, setMotivo] = useState("");
  const [observacao, setObservacao] = useState("");

  useEffect(() => {
    try {
      setOperador(window.localStorage.getItem("mozz-operador") ?? "");
    } catch {
      /* sem armazenamento */
    }
  }, []);

  function salvarOperador(nome: string) {
    setOperador(nome);
    try {
      window.localStorage.setItem("mozz-operador", nome);
    } catch {
      /* sem armazenamento */
    }
  }

  async function enviar(corpo: Record<string, unknown>) {
    setEnviando(true);
    try {
      const r = await fetch("/api/admin/operacao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...corpo, numero: pedido.numero, operador })
      });
      if (r.status === 401) {
        setRetorno({ ok: false, mensagem: "Entre de novo no painel com a senha de admin." });
        return;
      }
      const dados = (await r.json()) as { ok: boolean; mensagem: string; pedido?: PedidoOperacao };
      setRetorno({ ok: dados.ok, mensagem: dados.mensagem });
      if (dados.pedido) setPedido(dados.pedido);
      vibrar(dados.ok ? 60 : [200, 80, 200]);
    } catch {
      setRetorno({ ok: false, mensagem: "Sem conexão. Tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  const etapa = pedido.etapa;
  const conferindo = etapa === "separar" || etapa === "embalar";
  const feitas = pedido.itens.filter((i) => (etapa === "separar" ? i.separadas : i.embaladas) >= i.quantidade).length;
  const envio = pedido.formaEnvio === "correios" ? (pedido.servico ?? "Correios") : "Retirada na loja";

  return (
    <section className="mx-auto flex max-w-xl flex-col gap-3 pb-16">
      <header className="flex flex-col gap-1 border-b border-stone-200 pb-3">
        <Link href="/admin/operacao" className="py-1 text-sm text-mozz-gray">
          ‹ Hoje
        </Link>
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-serif text-2xl">{TITULO[etapa]}</h1>
          <span className={`px-1.5 py-0.5 text-[11px] font-semibold ${envio.toUpperCase().includes("SEDEX") ? "bg-mozz-black text-white" : "border border-mozz-black"}`}>
            {envio.toUpperCase()}
          </span>
        </div>
        <span className="text-sm text-mozz-gray">
          {pedido.numero} · {pedido.nome} · {pedido.cidade ?? "-"}/{pedido.uf ?? ""}
        </span>
        {pedido.trocaDe && (
          <p className={`mt-1 px-2 py-1.5 text-[13px] border ${pedido.aguardaClientePostar ? "border-amber-600/50 bg-amber-50 text-amber-900" : "border-green-700/40 bg-green-50 text-green-800"}`}>
            <b>Pedido de troca</b> (do pedido {pedido.trocaDe}).{" "}
            {pedido.aguardaClientePostar
              ? "Separe e embale, mas NÃO poste: a etiqueta dos Correios só sai quando a cliente postar a peça que volta."
              : "A cliente já postou a peça que volta: pode enviar."}
          </p>
        )}
      </header>

      <div className="flex items-center gap-2">
        <label htmlFor="operador" className="text-xs text-mozz-gray">
          Quem está conferindo
        </label>
        <input
          id="operador"
          value={operador}
          onChange={(e) => salvarOperador(e.target.value)}
          placeholder="Seu nome"
          className="min-h-9 flex-1 border border-stone-300 px-2 text-sm"
        />
      </div>

      <ol className="grid grid-cols-3 gap-1 text-center text-[11px] font-semibold">
        {[
          ["Separado", pedido.separadoEm, pedido.separadoPor],
          ["Embalado", pedido.embaladoEm, pedido.embaladoPor],
          [pedido.formaEnvio === "correios" ? "Postado" : "Entregue", pedido.postadoEm, null]
        ].map(([rotulo, quando, quem]) => (
          <li key={String(rotulo)} className={`px-1 py-1.5 ${quando ? "bg-emerald-50 text-emerald-900" : "bg-stone-100 text-mozz-gray"}`}>
            {rotulo}
            {quando ? ` ${hora(String(quando))}` : ""}
            {quem ? ` · ${quem}` : ""}
          </li>
        ))}
      </ol>

      <p className="text-sm">{INSTRUCAO[etapa]}</p>
      {etapa === "embalar" && (
        <p className={`text-xs font-semibold ${pedido.qrLido ? "text-emerald-800" : "text-amber-800"}`}>
          {pedido.qrLido ? "Etiqueta interna conferida" : "Falta ler o QR da etiqueta interna"}
        </p>
      )}

      {(conferindo || etapa === "postar") && <LeitorCodigo ativo={!enviando} aoLer={(codigo) => enviar({ acao: "ler", codigo })} />}

      {retorno && (
        <div
          role="status"
          className={`border p-3 text-sm ${retorno.ok ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900"}`}
        >
          <p className="font-semibold">{retorno.ok ? "Certo" : "Atenção"}</p>
          <p>{retorno.mensagem}</p>
        </div>
      )}

      {pedido.problema && (
        <div role="alert" className="border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          <p className="font-semibold">Pedido com problema</p>
          <p>{pedido.problema}</p>
          <p className="mt-1 text-xs">O Brunno está resolvendo com a cliente. Não gere etiqueta nem embale até ele liberar.</p>
        </div>
      )}

      {etapa === "separar" && !pedido.problema && !abrirProblema && (
        <button type="button" disabled={enviando} onClick={() => setAbrirProblema(true)} className="min-h-12 border border-red-700 text-sm font-semibold text-red-800">
          Não encontrei a peça
        </button>
      )}

      {etapa === "separar" && !pedido.problema && abrirProblema && (
        <div className="flex flex-col gap-2 border border-red-300 p-3 text-sm">
          <p className="font-semibold">Qual peça deu problema?</p>
          {pedido.itens.map((i) => (
            <label key={i.indice} className="flex min-h-10 items-center gap-2">
              <input
                type="checkbox"
                checked={itensProblema.includes(i.indice)}
                onChange={(e) => setItensProblema((atual) => (e.target.checked ? [...atual, i.indice] : atual.filter((x) => x !== i.indice)))}
              />
              {[i.nome, i.cor, i.tamanho && `tam. ${i.tamanho}`].filter(Boolean).join(" · ")}
            </label>
          ))}
          <p className="mt-1 font-semibold">O que aconteceu?</p>
          {MOTIVOS_PROBLEMA.map((m) => (
            <label key={m} className="flex min-h-10 items-center gap-2">
              <input type="radio" name="motivo" checked={motivo === m} onChange={() => setMotivo(m)} />
              {m}
            </label>
          ))}
          <textarea
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            placeholder={motivo === "Outro" ? "Escreva o que aconteceu (obrigatório)" : "Observação (opcional). Ex.: tem o M, cliente pediu P"}
            rows={2}
            className="border border-stone-300 p-2"
          />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setAbrirProblema(false)} className="min-h-11 border border-stone-300">
              Voltar
            </button>
            <button
              type="button"
              disabled={enviando || itensProblema.length === 0 || !motivo || (motivo === "Outro" && !observacao.trim())}
              onClick={() => enviar({ acao: "nao-encontrei", itensProblema, motivo, observacao })}
              className="min-h-11 bg-red-800 font-semibold text-white disabled:opacity-40"
            >
              Enviar problema
            </button>
          </div>
        </div>
      )}

      {pedido.escolheEnvio && pedido.separadoEm && !pedido.postadoEm && !pedido.problema && (
        <div className="flex flex-col gap-2 border-2 border-mozz-black p-3 text-sm">
          <p className="text-base font-semibold">Coube na caixa Mini Envios?</p>
          <p>Caixa 24 x 16 x 4 cm, até 300 g já embalado. Seguro de R$ 90.</p>
          {pedido.acimaDoLimiteMini && (
            <p className="border border-amber-600/50 bg-amber-50 px-2 py-1.5 text-[13px] text-amber-900">
              Peça acima do limite do Mini Envios. Se extraviar, a indenização é de no máximo R$ 90.
            </p>
          )}
          <button type="button" disabled={enviando} onClick={() => enviar({ acao: "gerar-etiqueta", envio: "mini" })} className="min-h-12 bg-mozz-black font-semibold text-white disabled:opacity-40">
            Sim, gerar Mini Envios
          </button>
          <button type="button" disabled={enviando} onClick={() => enviar({ acao: "gerar-etiqueta", envio: "pac" })} className="min-h-12 border border-mozz-black font-semibold disabled:opacity-40">
            Não, gerar PAC
          </button>
        </div>
      )}

      {!pedido.escolheEnvio && !pedido.codigoRastreio && pedido.formaEnvio === "correios" && pedido.separadoEm && !pedido.melhorEnvioId && !pedido.postadoEm && (
        <button type="button" disabled={enviando} onClick={() => enviar({ acao: "gerar-etiqueta" })} className="min-h-12 bg-mozz-black text-sm font-semibold text-white">
          Gerar etiqueta dos Correios
        </button>
      )}

      {etapa === "entregar" && (
        <button type="button" onClick={() => enviar({ acao: "entregue-retirada" })} className="min-h-12 bg-mozz-black text-sm font-semibold text-white">
          Entregue na loja
        </button>
      )}

      <h2 className="mt-2 text-xs font-semibold tracking-[0.2em] text-mozz-gray">
        PEÇAS DO PEDIDO{conferindo ? ` · ${feitas} DE ${pedido.itens.length}` : ""}
      </h2>
      {pedido.itens.map((item) => (
        <CartaoItem key={item.indice} item={item} etapa={etapa} />
      ))}

    </section>
  );
}
