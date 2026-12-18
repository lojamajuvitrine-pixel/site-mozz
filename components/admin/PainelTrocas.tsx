"use client";

import { useEffect, useState } from "react";
import { formatarPreco } from "@/lib/formato";
import {
  ATENDENTES_TROCA,
  ETAPAS_TROCA,
  FORMAS_DE_VOLTA,
  MOTIVOS_TROCA,
  PRAZO_TROCA_DIAS,
  TIPOS_TROCA,
  ehTroca,
  type OpcaoPeca,
  type PedidoParaTroca,
  type Troca
} from "@/lib/trocas";

// Trocas e devolucoes (18/12/2026, pedido do Brunno) - ver lib/trocas.ts e app/api/admin/trocas.
// Uma fila so': o caso mais antigo primeiro, com o proximo passo de cada um na propria linha.

type Resposta = { ok: boolean; mensagem?: string; abertas?: Troca[]; encerradas?: Troca[]; pedidos?: PedidoParaTroca[]; opcoes?: OpcaoPeca[] };

const CAMPO = "w-full h-11 px-3 border border-black/20 bg-white text-[14.5px]";
const BOTAO = "h-11 px-4 bg-mozz-black text-white text-[14px] disabled:opacity-40";
const BOTAO_CLARO = "h-11 px-4 border border-black/20 bg-white text-[14px]";

function dias(iso: string | null): number {
  if (!iso) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
}

function data(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
}

function rotuloTipo(tipo: string): string {
  return TIPOS_TROCA.find((t) => t.valor === tipo)?.rotulo ?? tipo;
}

export default function PainelTrocas() {
  const [abertas, setAbertas] = useState<Troca[]>([]);
  const [encerradas, setEncerradas] = useState<Troca[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [verEncerradas, setVerEncerradas] = useState(false);

  // abrir um caso
  const [abrindo, setAbrindo] = useState(false);
  const [busca, setBusca] = useState("");
  const [pedidos, setPedidos] = useState<PedidoParaTroca[]>([]);
  const [pedido, setPedido] = useState<PedidoParaTroca | null>(null);
  const [indices, setIndices] = useState<number[]>([]);
  const [tipo, setTipo] = useState("");
  const [motivo, setMotivo] = useState("");
  const [atendente, setAtendente] = useState("");
  const [observacoes, setObservacoes] = useState("");
  // peca que vai no lugar: tamanhos do mesmo modelo ou outra peca achada pelo nome
  const [opcoes, setOpcoes] = useState<OpcaoPeca[]>([]);
  const [pecaNovaId, setPecaNovaId] = useState<number | null>(null);
  const [buscaPeca, setBuscaPeca] = useState("");

  // proximo passo de cada caso (um rascunho por caso)
  const [rascunho, setRascunho] = useState<Record<string, Record<string, string | boolean>>>({});
  const campo = (id: string, chave: string) => rascunho[id]?.[chave];
  const escrever = (id: string, chave: string, valor: string | boolean) =>
    setRascunho((r) => ({ ...r, [id]: { ...(r[id] ?? {}), [chave]: valor } }));

  async function chamar(corpo: Record<string, unknown> | null): Promise<Resposta> {
    setOcupado(true);
    try {
      const resposta = await fetch("/api/admin/trocas", corpo ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } : undefined);
      const dados = (await resposta.json()) as Resposta;
      if (dados.abertas) setAbertas(dados.abertas);
      if (dados.encerradas) setEncerradas(dados.encerradas);
      if (dados.mensagem) setAviso({ ok: dados.ok, texto: dados.mensagem });
      return dados;
    } catch {
      setAviso({ ok: false, texto: "Sem conexão. Tente de novo." });
      return { ok: false };
    } finally {
      setOcupado(false);
    }
  }

  useEffect(() => {
    chamar(null).finally(() => setCarregando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function limparFormulario() {
    setAbrindo(false);
    setBusca("");
    setPedidos([]);
    setPedido(null);
    setIndices([]);
    setTipo("");
    setMotivo("");
    setAtendente("");
    setObservacoes("");
    setOpcoes([]);
    setPecaNovaId(null);
    setBuscaPeca("");
  }

  async function carregarTamanhos(idPeca: number | string | null) {
    setPecaNovaId(null);
    if (!idPeca) return setOpcoes([]);
    const r = await chamar({ acao: "opcoes-peca", idPeca });
    setOpcoes(r.opcoes ?? []);
  }

  async function buscarOutraPeca() {
    setPecaNovaId(null);
    const r = await chamar({ acao: "buscar-peca", busca: buscaPeca });
    setOpcoes(r.opcoes ?? []);
  }

  async function buscarPedidos() {
    setPedido(null);
    const r = await chamar({ acao: "buscar-pedidos", busca });
    setPedidos(r.pedidos ?? []);
  }

  function escolherPedido(p: PedidoParaTroca) {
    setPedido(p);
    setIndices(p.itens.length === 1 ? [0] : []);
    setAviso(null);
    setOpcoes([]);
    setPecaNovaId(null);
    if (p.itens.length === 1) carregarTamanhos(p.itens[0].id);
  }

  function marcarPeca(i: number, marcada: boolean) {
    if (!pedido) return;
    const novos = marcada ? [...indices, i] : indices.filter((x) => x !== i);
    setIndices(novos);
    if (novos.length === 1) carregarTamanhos(pedido.itens[novos[0]].id);
    else {
      setOpcoes([]);
      setPecaNovaId(null);
    }
  }

  async function abrirCaso() {
    if (!pedido) return;
    const r = await chamar({ acao: "abrir", numero: pedido.numero, indices, tipo, motivo, atendente, pecaNovaId, observacoes });
    if (r.ok) limparFormulario();
  }

  const tipoEhTroca = tipo === "troca_tamanho" || tipo === "troca_peca";

  return (
    <div>
      {aviso && (
        <p className={`mb-4 px-3 py-2.5 text-[14px] border ${aviso.ok ? "border-green-700/40 bg-green-50 text-green-800" : "border-red-600/40 bg-red-50 text-red-700"}`} role="status">
          {aviso.texto}
        </p>
      )}

      {!abrindo ? (
        <button type="button" onClick={() => setAbrindo(true)} className={`${BOTAO} mb-6`}>
          Abrir troca ou devolução
        </button>
      ) : (
        <div className="mb-8 border border-black/15 p-4 max-w-2xl">
          <p className="font-serif text-xl mb-3">Novo caso</p>

          <label className="block text-[13.5px] text-mozz-gray mb-1" htmlFor="troca-busca">
            1. Ache o pedido pelo nome da cliente ou pelo número
          </label>
          <div className="flex gap-2 mb-3">
            <input id="troca-busca" value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => e.key === "Enter" && buscarPedidos()} placeholder="Ex.: Roberta ou MOZZ-1797" className={CAMPO} />
            <button type="button" onClick={buscarPedidos} disabled={ocupado || busca.trim().length < 3} className={BOTAO}>
              Buscar
            </button>
          </div>

          {!pedido && pedidos.length > 0 && (
            <div className="divide-y divide-black/10 border-y border-black/10 mb-3">
              {pedidos.map((p) => (
                <button key={p.numero} type="button" onClick={() => escolherPedido(p)} className="w-full text-left py-2.5 hover:bg-black/[0.03]">
                  <span className="block text-[14.5px]">
                    {p.nome} · {formatarPreco(p.total)}
                  </span>
                  <span className="block text-[13px] text-mozz-gray">
                    {p.numero} · {data(p.criadoEm)} · {p.itens.map((i) => i.nome).join("; ")}
                  </span>
                  {p.trocaAberta && <span className="block text-[12.5px] text-red-700">Já tem um caso em aberto para este pedido</span>}
                </button>
              ))}
            </div>
          )}

          {pedido && (
            <div className="grid gap-3">
              <div className="bg-mozz-stone/60 px-3 py-2.5 text-[13.5px]">
                <p>
                  <b>{pedido.nome}</b> · {pedido.numero} · {data(pedido.criadoEm)}
                </p>
                {dias(pedido.criadoEm) > PRAZO_TROCA_DIAS && (
                  <p className="text-red-700 mt-1">
                    Pedido de {dias(pedido.criadoEm)} dias atrás: fora do prazo de {PRAZO_TROCA_DIAS} dias. Só abra se o Brunno autorizou.
                  </p>
                )}
                <button type="button" onClick={() => setPedido(null)} className="underline underline-offset-2 mt-1">
                  Escolher outro pedido
                </button>
              </div>

              <fieldset>
                <legend className="text-[13.5px] text-mozz-gray mb-1">2. Qual peça vai voltar</legend>
                {pedido.itens.map((item, i) => (
                  <label key={i} className="flex items-center gap-2 py-1.5 text-[14.5px]">
                    <input type="checkbox" className="w-5 h-5" checked={indices.includes(i)} onChange={(e) => marcarPeca(i, e.target.checked)} />
                    {item.qtd > 1 ? `${item.qtd}x ` : ""}
                    {item.nome}
                    {item.valor != null ? ` · ${formatarPreco(item.valor)}` : ""}
                  </label>
                ))}
              </fieldset>

              <div className="grid gap-3 md:grid-cols-3">
                <label className="text-[13.5px] text-mozz-gray">
                  3. O que a cliente quer
                  <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={`${CAMPO} mt-1 text-mozz-black`}>
                    <option value="">Escolha</option>
                    {TIPOS_TROCA.map((t) => (
                      <option key={t.valor} value={t.valor}>
                        {t.rotulo}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[13.5px] text-mozz-gray">
                  4. Motivo
                  <select value={motivo} onChange={(e) => setMotivo(e.target.value)} className={`${CAMPO} mt-1 text-mozz-black`}>
                    <option value="">Escolha</option>
                    {MOTIVOS_TROCA.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[13.5px] text-mozz-gray">
                  5. Quem está atendendo
                  <select value={atendente} onChange={(e) => setAtendente(e.target.value)} className={`${CAMPO} mt-1 text-mozz-black`}>
                    <option value="">Escolha</option>
                    {ATENDENTES_TROCA.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {tipoEhTroca && (
                <div>
                  <p className="text-[13.5px] text-mozz-gray mb-1">6. Peça que vai no lugar (toque na peça certa)</p>
                  {opcoes.length === 0 && <p className="text-[13.5px] text-mozz-gray">Marque uma peça acima para ver os tamanhos do mesmo modelo, ou procure outra peça pelo nome.</p>}
                  <div className="grid gap-1.5">
                    {opcoes.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        disabled={o.saldo <= 0}
                        onClick={() => setPecaNovaId(o.id)}
                        aria-pressed={pecaNovaId === o.id}
                        className={`text-left px-3 py-2.5 border text-[14px] ${pecaNovaId === o.id ? "border-mozz-black bg-mozz-black text-white" : "border-black/20 bg-white"} disabled:opacity-40`}
                      >
                        {o.nome} · {o.saldo > 0 ? `${o.saldo} em estoque` : "sem estoque"}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 mt-2">
                    <input value={buscaPeca} onChange={(e) => setBuscaPeca(e.target.value)} onKeyDown={(e) => e.key === "Enter" && buscarOutraPeca()} placeholder="Outra peça: digite o nome" className={CAMPO} />
                    <button type="button" onClick={buscarOutraPeca} disabled={ocupado || buscaPeca.trim().length < 3} className={BOTAO_CLARO}>
                      Procurar
                    </button>
                  </div>
                </div>
              )}
              <label className="text-[13.5px] text-mozz-gray">
                Observações
                <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} className="w-full px-3 py-2 border border-black/20 bg-white text-[14.5px] mt-1 text-mozz-black" />
              </label>
            </div>
          )}

          <div className="flex gap-2 mt-4">
            {pedido && (
              <button type="button" onClick={abrirCaso} disabled={ocupado} className={BOTAO}>
                Abrir caso
              </button>
            )}
            <button type="button" onClick={limparFormulario} className={BOTAO_CLARO}>
              Fechar
            </button>
          </div>
        </div>
      )}

      <p className="font-serif text-xl mb-2">Em andamento ({abertas.length})</p>
      {carregando ? (
        <p className="text-[14.5px] text-mozz-gray py-6">Carregando...</p>
      ) : abertas.length === 0 ? (
        <p className="text-[14.5px] text-mozz-gray py-6">Nenhuma troca ou devolução em andamento.</p>
      ) : (
        <div className="divide-y divide-black/10 border-y border-black/10">
          {abertas.map((t) => {
            const parado = dias(t.atualizado_em);
            const etapaAtual = ETAPAS_TROCA.findIndex((e) => e.etapa === t.etapa);
            const foraDoPrazo = t.pedido_em ? Math.floor((new Date(t.criado_em).getTime() - new Date(t.pedido_em).getTime()) / 86400000) > PRAZO_TROCA_DIAS : false;
            return (
              <div key={t.id} className="py-4 grid gap-3">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="text-[15.5px] font-medium">{t.cliente_nome ?? "Cliente"}</p>
                  <p className="text-[13px] text-mozz-gray">
                    {t.numero_pedido} · aberto em {data(t.criado_em)} · {t.atendente ?? "sem atendente"}
                  </p>
                  <p className={`text-[13px] ${parado >= 3 ? "text-red-700 font-medium" : "text-mozz-gray"}`}>{parado === 0 ? "movimentado hoje" : `parado há ${parado} ${parado === 1 ? "dia" : "dias"}`}</p>
                </div>
                <div className="text-[13.5px] leading-relaxed">
                  <p>
                    <span className="text-mozz-gray">{rotuloTipo(t.tipo)} · </span>
                    {t.itens.map((i) => `${i.qtd > 1 ? `${i.qtd}x ` : ""}${i.nome}`).join("; ")}
                    <span className="text-mozz-gray"> · motivo: {t.motivo}</span>
                  </p>
                  {t.peca_nova && (
                    <p>
                      <span className="text-mozz-gray">Quer no lugar: </span>
                      {t.peca_nova}
                    </p>
                  )}
                  {t.observacoes && (
                    <p>
                      <span className="text-mozz-gray">Obs.: </span>
                      {t.observacoes}
                    </p>
                  )}
                  {t.cliente_telefone && <p className="text-mozz-gray">WhatsApp: {t.cliente_telefone}</p>}
                  {t.como_volta && (
                    <p>
                      <span className="text-mozz-gray">Volta: </span>
                      {t.como_volta}
                      {t.codigo_postagem ? ` · código ${t.codigo_postagem}` : ""}
                    </p>
                  )}
                  {t.pedido_troca && (
                    <p className={t.cliente_postou_em ? "text-green-800" : "text-amber-800"}>
                      Pedido de troca {t.pedido_troca} em Separar e enviar:{" "}
                      {t.cliente_postou_em ? `liberado para envio em ${data(t.cliente_postou_em)}.` : "pode separar e embalar; só envia quando a cliente postar a peça que volta."}
                    </p>
                  )}
                  {t.etapa === "recebida" && (
                    <p className={t.estoque_devolvido_em ? "text-green-800" : "text-red-700"}>
                      {t.estoque_devolvido_em
                        ? `Peça de volta ao estoque do Bling em ${data(t.estoque_devolvido_em)}.`
                        : t.peca_em_condicao === false
                          ? `Peça com problema, não voltou ao estoque: ${t.conferencia_obs ?? ""}`
                          : "Atenção: o estoque NÃO voltou no Bling. Dê a entrada à mão."}
                    </p>
                  )}
                  {foraDoPrazo && <p className="text-red-700">Aberto fora do prazo de {PRAZO_TROCA_DIAS} dias.</p>}
                </div>

                <ol className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]">
                  {ETAPAS_TROCA.map((e, i) => (
                    <li key={e.etapa} className={i <= etapaAtual ? "text-mozz-black font-medium" : "text-mozz-gray"}>
                      {i + 1}. {e.rotulo}
                      {i <= etapaAtual ? " ✓" : ""}
                    </li>
                  ))}
                </ol>

                <div className="bg-mozz-stone/60 p-3 grid gap-2 max-w-2xl">
                  {t.etapa === "solicitada" && (
                    <>
                      <p className="text-[13.5px] font-medium">Próximo passo: combinar como a peça volta</p>
                      <select value={String(campo(t.id, "comoVolta") ?? "")} onChange={(e) => escrever(t.id, "comoVolta", e.target.value)} className={CAMPO}>
                        <option value="">Como a peça vai voltar</option>
                        {FORMAS_DE_VOLTA.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                      {String(campo(t.id, "comoVolta") ?? "").startsWith("Correios") && (
                        <input value={String(campo(t.id, "codigoPostagem") ?? "")} onChange={(e) => escrever(t.id, "codigoPostagem", e.target.value)} placeholder="Código de postagem enviado para a cliente" className={CAMPO} />
                      )}
                      <button type="button" disabled={ocupado} onClick={() => chamar({ acao: "codigo-enviado", id: t.id, comoVolta: campo(t.id, "comoVolta"), codigoPostagem: campo(t.id, "codigoPostagem") })} className={BOTAO}>
                        Registrar
                      </button>
                    </>
                  )}

                  {t.etapa === "codigo_enviado" && t.pedido_troca && !t.cliente_postou_em && (
                    <div className="pb-3 mb-1 border-b border-black/10 grid gap-2">
                      <p className="text-[13.5px] font-medium">A cliente já postou a peça que volta?</p>
                      <p className="text-[13px] text-mozz-gray">Marque quando ela mandar o comprovante ou o rastreio mostrar a postagem. Isso libera o envio da peça nova.</p>
                      <button type="button" disabled={ocupado} onClick={() => chamar({ acao: "cliente-postou", id: t.id })} className={BOTAO}>
                        Cliente postou a peça
                      </button>
                    </div>
                  )}
                  {t.etapa === "codigo_enviado" && (
                    <>
                      <p className="text-[13.5px] font-medium">Próximo passo: a peça chegou? Confira antes de confirmar</p>
                      <label className="flex items-center gap-2 text-[14px]">
                        <input type="radio" className="w-5 h-5" name={`cond-${t.id}`} checked={campo(t.id, "emCondicao") === true} onChange={() => escrever(t.id, "emCondicao", true)} />
                        Está perfeita, com etiqueta: volta ao estoque
                      </label>
                      <label className="flex items-center gap-2 text-[14px]">
                        <input type="radio" className="w-5 h-5" name={`cond-${t.id}`} checked={campo(t.id, "emCondicao") === false} onChange={() => escrever(t.id, "emCondicao", false)} />
                        Tem problema: não volta ao estoque
                      </label>
                      <input value={String(campo(t.id, "conferenciaObs") ?? "")} onChange={(e) => escrever(t.id, "conferenciaObs", e.target.value)} placeholder="O que você viu na conferência" className={CAMPO} />
                      <button type="button" disabled={ocupado || typeof campo(t.id, "emCondicao") !== "boolean"} onClick={() => chamar({ acao: "receber", id: t.id, emCondicao: campo(t.id, "emCondicao"), conferenciaObs: campo(t.id, "conferenciaObs") })} className={BOTAO}>
                        Confirmar recebimento
                      </button>
                    </>
                  )}

                  {t.etapa === "recebida" && (
                    <>
                      <p className="text-[13.5px] font-medium">{ehTroca(t.tipo) ? "Próximo passo: enviar a peça nova" : "Próximo passo: devolver o valor"}</p>
                      <input value={String(campo(t.id, "resolucao") ?? "")} onChange={(e) => escrever(t.id, "resolucao", e.target.value)} placeholder={ehTroca(t.tipo) ? "Rastreio da peça nova, ou \"retirou na loja\"" : t.tipo === "devolucao_credito" ? "Onde o crédito foi lançado" : "Como foi o reembolso (Pix, estorno no cartão...)"} className={CAMPO} />
                      {!ehTroca(t.tipo) && (
                        <input value={String(campo(t.id, "valorDevolvido") ?? "")} onChange={(e) => escrever(t.id, "valorDevolvido", e.target.value)} inputMode="decimal" placeholder="Valor devolvido (ex.: 349,00)" className={CAMPO} />
                      )}
                      {ehTroca(t.tipo) && !t.peca_reservada_em && (
                        <label className="flex items-center gap-2 text-[14px]">
                          <input type="checkbox" className="w-5 h-5" checked={campo(t.id, "baixaPecaNova") === true} onChange={(e) => escrever(t.id, "baixaPecaNova", e.target.checked)} />
                          A peça nova já saiu do estoque no Bling
                        </label>
                      )}
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() =>
                          chamar({
                            acao: "concluir",
                            id: t.id,
                            resolucao: campo(t.id, "resolucao"),
                            baixaPecaNova: campo(t.id, "baixaPecaNova") === true,
                            valorDevolvido: ehTroca(t.tipo) ? null : Number(String(campo(t.id, "valorDevolvido") ?? "").replace(/\./g, "").replace(",", "."))
                          })
                        }
                        className={BOTAO}
                      >
                        Concluir caso
                      </button>
                    </>
                  )}

                  {t.etapa !== "recebida" && (
                    <details className="text-[13px]">
                      <summary className="cursor-pointer text-mozz-gray">Cancelar este caso</summary>
                      <div className="flex gap-2 mt-2">
                        <input value={String(campo(t.id, "motivoCancelamento") ?? "")} onChange={(e) => escrever(t.id, "motivoCancelamento", e.target.value)} placeholder="Por que foi cancelado" className={CAMPO} />
                        <button type="button" disabled={ocupado} onClick={() => chamar({ acao: "cancelar", id: t.id, motivoCancelamento: campo(t.id, "motivoCancelamento") })} className={BOTAO_CLARO}>
                          Cancelar
                        </button>
                      </div>
                    </details>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <button type="button" onClick={() => setVerEncerradas((v) => !v)} className="mt-8 text-[14px] underline underline-offset-2">
        {verEncerradas ? "Esconder" : "Ver"} encerradas nos últimos 30 dias ({encerradas.length})
      </button>
      {verEncerradas && (
        <div className="mt-3 divide-y divide-black/10 border-y border-black/10">
          {encerradas.length === 0 && <p className="text-[14px] text-mozz-gray py-4">Nenhuma ainda.</p>}
          {encerradas.map((t) => (
            <div key={t.id} className="py-3 text-[13.5px]">
              <p>
                <b>{t.cliente_nome ?? "Cliente"}</b> · {t.numero_pedido} · {rotuloTipo(t.tipo)} · {t.etapa === "cancelada" ? "cancelada" : "concluída"} em {data(t.concluida_em ?? t.cancelada_em)}
              </p>
              <p className="text-mozz-gray">
                {t.itens.map((i) => i.nome).join("; ")} · motivo: {t.motivo}
                {t.etapa === "cancelada" ? ` · ${t.cancelada_motivo ?? ""}` : ` · ${t.resolucao ?? ""}${t.valor_devolvido ? ` · ${formatarPreco(Number(t.valor_devolvido))}` : ""}`}
                {t.etapa === "concluida" ? (t.estoque_devolvido_em ? " · peça voltou ao estoque" : " · peça não voltou ao estoque") : ""}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
