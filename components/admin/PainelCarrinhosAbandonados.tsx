"use client";

import { useMemo, useState } from "react";
import { formatarPreco } from "@/lib/formato";
import { createClient } from "@/lib/supabase/client";

type ItemCheckout = {
  nome: string | null;
  marca: string | null;
  cor: string | null;
  tamanho: string | null;
  quantidade: number;
  preco: number | null;
  imagem: string | null;
};

export type LinhaCheckout = {
  id: string;
  criado_em: string;
  atualizado_em: string;
  etapa: "dados" | "entrega" | "pagamento";
  nome: string | null;
  whatsapp: string | null;
  email: string | null;
  aceita_marketing: boolean;
  cpf: string | null;
  endereco: {
    rua?: string | null;
    numero?: string | null;
    complemento?: string | null;
    bairro?: string | null;
    cidade?: string | null;
    uf?: string | null;
    cep?: string | null;
  } | null;
  frete: { transportadora?: string | null; servico?: string | null; preco?: number | null } | null;
  itens: ItemCheckout[] | null;
  subtotal: number | null;
  total: number | null;
  pago: boolean;
  origem?: string | null;
  atendente?: string | null;
};

// Quem pode estar atendendo a cliente (17/12/2026, pedido do Brunno). A mesma lista e' conferida
// no banco pela funcao definir_atendente_checkout - incluir um nome novo nos dois lugares.
const ATENDENTES = ["Brunno", "Eloísa", "Fernanda", "Izabella"];

type Filtro = "abertos" | "pagos" | "todos";

const NOME_ETAPA: Record<LinhaCheckout["etapa"], string> = {
  dados: "Dados",
  entrega: "Entrega",
  pagamento: "Pagamento"
};

// Quem manda a mensagem - trocar aqui se outra vendedora for cuidar dos carrinhos.
const QUEM_CHAMA = "Eloísa";

function ha(dataIso: string): string {
  const minutos = Math.max(0, Math.round((Date.now() - new Date(dataIso).getTime()) / 60000));
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `${horas} h`;
  const dias = Math.round(horas / 24);
  return dias === 1 ? "1 dia" : `${dias} dias`;
}

function primeiroNome(nome: string | null): string {
  const p = (nome ?? "").trim().split(/\s+/)[0] ?? "";
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : "";
}

function descricaoItem(i: ItemCheckout): string {
  const detalhes = [i.cor && i.cor !== "Único" ? i.cor : null, i.tamanho ? `tam. ${i.tamanho}` : null]
    .filter(Boolean)
    .join(", ");
  return `${i.nome ?? "peça"}${detalhes ? ` (${detalhes})` : ""}`;
}

function resumoPecas(itens: ItemCheckout[]): string {
  if (itens.length === 0) return "algumas peças";
  const qtd = itens.reduce((s, i) => s + (i.quantidade || 1), 0);
  if (itens.length === 1) {
    const i = itens[0];
    return `${i.quantidade > 1 ? `${i.quantidade}x ` : ""}${descricaoItem(i)}`;
  }
  const nomes = itens.slice(0, 3).map(descricaoItem);
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}` : nomes[0];
  return `${qtd} peças: ${lista}${itens.length > 3 ? " e mais" : ""}`;
}

// Dados completos de cada carrinho (17/12/2026, pedido do Brunno): tudo o que a cliente ja'
// preencheu aparece na linha, sem precisar abrir outro lugar. O que ela ainda nao informou
// aparece como "ainda não informou" - quem parou na etapa de dados nao tem CPF nem endereco.
const NAO_INFORMOU = "ainda não informou";

function enderecoCompleto(e: LinhaCheckout["endereco"]): string {
  if (!e || !(e.rua || e.cep || e.cidade)) return NAO_INFORMOU;
  const rua = [e.rua, e.numero].filter(Boolean).join(", ") + (e.complemento ? ` (${e.complemento})` : "");
  return [rua, e.bairro, [e.cidade, e.uf].filter(Boolean).join("/"), e.cep ? `CEP ${e.cep}` : null].filter(Boolean).join(" · ");
}

function freteEscolhido(f: LinhaCheckout["frete"]): string {
  if (!f || !(f.servico || f.transportadora)) return NAO_INFORMOU;
  const nome = [f.transportadora, f.servico].filter(Boolean).join(" ");
  return f.preco == null ? nome : `${nome} · ${Number(f.preco) === 0 ? "grátis" : formatarPreco(Number(f.preco))}`;
}

function dataHora(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo"
  });
}

function pecaCompleta(i: ItemCheckout): string {
  const detalhes = [i.marca, i.cor && i.cor !== "Único" ? `cor ${i.cor}` : null, i.tamanho ? `tam. ${i.tamanho}` : null]
    .filter(Boolean)
    .join(", ");
  return `${i.quantidade || 1}x ${i.nome ?? "peça"}${detalhes ? ` (${detalhes})` : ""}${i.preco != null ? ` · ${formatarPreco(Number(i.preco))}` : ""}`;
}

function dadosCompletos(l: LinhaCheckout, atendente: string): Array<[string, string]> {
  return [
    ["Nome", l.nome ?? NAO_INFORMOU],
    ["WhatsApp", l.whatsapp ?? NAO_INFORMOU],
    ["E-mail", l.email ?? NAO_INFORMOU],
    ["CPF", l.cpf ?? NAO_INFORMOU],
    ["Endereço", enderecoCompleto(l.endereco)],
    ["Frete escolhido", freteEscolhido(l.frete)],
    ["Peças", (l.itens ?? []).map(pecaCompleta).join("; ") || "-"],
    ["Total", formatarPreco(Number(l.total ?? l.subtotal ?? 0))],
    ["Parou em", NOME_ETAPA[l.etapa]],
    ["Origem", l.origem ?? "não registrada"],
    ["Começou", dataHora(l.criado_em)],
    ["Última atividade", dataHora(l.atualizado_em)],
    ["Aceita ofertas", l.aceita_marketing ? "sim" : "não"],
    ["Atendendo", atendente || "ninguém ainda"]
  ];
}

function linkWhatsApp(linha: LinhaCheckout): string | null {
  let d = (linha.whatsapp ?? "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (d.length < 12) return null;
  const nome = primeiroNome(linha.nome);
  const mensagem =
    `Oi${nome ? ` ${nome}` : ""}, aqui é a ${QUEM_CHAMA} da Mozz! ` +
    `Vi que você separou ${resumoPecas(linha.itens ?? [])}. ` +
    `Posso te ajudar a finalizar? Se quiser, te mando o Pix por aqui.`;
  return `https://wa.me/${d}?text=${encodeURIComponent(mensagem)}`;
}

export default function PainelCarrinhosAbandonados({ linhas }: { linhas: LinhaCheckout[] }) {
  const [filtro, setFiltro] = useState<Filtro>("abertos");
  // Quem esta atendendo cada carrinho: grava na hora em que troca a selecao.
  const [atendentes, setAtendentes] = useState<Record<string, string>>(() =>
    Object.fromEntries(linhas.filter((l) => l.atendente).map((l) => [l.id, String(l.atendente)]))
  );
  const [salvandoId, setSalvandoId] = useState<string | null>(null);
  const [erroId, setErroId] = useState<string | null>(null);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);

  async function copiarDados(l: LinhaCheckout) {
    const texto = dadosCompletos(l, atendentes[l.id] ?? "")
      .map(([rotulo, valor]) => `${rotulo}: ${valor}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoId(l.id);
      setTimeout(() => setCopiadoId((atual) => (atual === l.id ? null : atual)), 2500);
    } catch {
      setCopiadoId(null);
    }
  }

  async function trocarAtendente(id: string, novo: string) {
    const anterior = atendentes[id] ?? "";
    setErroId(null);
    setSalvandoId(id);
    setAtendentes((a) => ({ ...a, [id]: novo }));
    const { error } = await createClient().rpc("definir_atendente_checkout", { p_id: id, p_atendente: novo || null });
    if (error) {
      setAtendentes((a) => ({ ...a, [id]: anterior }));
      setErroId(id);
    }
    setSalvandoId(null);
  }

  // Linhas sem nenhuma peca nao interessam (cliente esvaziou o carrinho no meio)
  const validas = useMemo(() => linhas.filter((l) => (l.itens ?? []).length > 0), [linhas]);
  const abertos = validas.filter((l) => !l.pago);
  const pagos = validas.filter((l) => l.pago);
  const visiveis = filtro === "abertos" ? abertos : filtro === "pagos" ? pagos : validas;
  const valorEmAberto = abertos.reduce((s, l) => s + Number(l.total ?? l.subtotal ?? 0), 0);

  const abas: { chave: Filtro; rotulo: string; qtd: number }[] = [
    { chave: "abertos", rotulo: "Não finalizados", qtd: abertos.length },
    { chave: "pagos", rotulo: "Pagos", qtd: pagos.length },
    { chave: "todos", rotulo: "Todos", qtd: validas.length }
  ];

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        {abas.map((a) => (
          <button
            key={a.chave}
            onClick={() => setFiltro(a.chave)}
            className={`text-[13.5px] px-3 py-1.5 border ${
              filtro === a.chave ? "bg-mozz-black text-white border-mozz-black" : "border-black/20"
            }`}
          >
            {a.rotulo} ({a.qtd})
          </button>
        ))}
      </div>
      {filtro === "abertos" && abertos.length > 0 && (
        <p className="text-[13.5px] text-mozz-gray mb-4">
          {formatarPreco(valorEmAberto)} parados em carrinhos não finalizados.
        </p>
      )}

      {visiveis.length === 0 ? (
        <p className="text-[14.5px] text-mozz-gray py-8">Nada por aqui ainda.</p>
      ) : (
        <div className="divide-y divide-black/10 border-y border-black/10">
          {visiveis.map((l) => {
            const link = linkWhatsApp(l);
            const itens = l.itens ?? [];
            const qtd = itens.reduce((s, i) => s + (i.quantidade || 1), 0);
            return (
              <div key={l.id} className="py-4 grid gap-3 md:grid-cols-[1.4fr_1.6fr_0.7fr_0.7fr_0.5fr_auto] md:items-center">
                <div>
                  <p className="text-[14.5px]">{l.nome ?? "Sem nome"}</p>
                  <p className="text-[13px] text-mozz-gray">{l.whatsapp ?? "sem WhatsApp"}</p>
                  {l.email && <p className="text-[12.5px] text-mozz-gray break-all">{l.email}</p>}
                  {l.aceita_marketing && <p className="text-[12px] text-green-700">aceita ofertas</p>}
                </div>
                <div className="flex items-center gap-2">
                  {itens[0]?.imagem && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={itens[0].imagem} alt="" className="w-10 h-12 object-cover bg-mozz-stone shrink-0" />
                  )}
                  <p className="text-[13px] text-mozz-gray">
                    {qtd} {qtd === 1 ? "peça" : "peças"} · {itens.slice(0, 2).map(descricaoItem).join("; ")}
                    {itens.length > 2 ? "…" : ""}
                  </p>
                </div>
                <p className="text-[14.5px]">{formatarPreco(Number(l.total ?? l.subtotal ?? 0))}</p>
                <p className="text-[13.5px]">
                  <span className="md:hidden text-mozz-gray">Parou em: </span>
                  {NOME_ETAPA[l.etapa]}
                  <span className="block text-[12.5px] text-mozz-gray">Origem: {l.origem ?? "não registrada"}</span>
                  {l.endereco?.cidade && (
                    <span className="block text-[12.5px] text-mozz-gray">
                      {l.endereco.cidade}/{l.endereco.uf}
                    </span>
                  )}
                </p>
                <p className="text-[13px] text-mozz-gray">há {ha(l.atualizado_em)}</p>
                <div className="flex flex-col gap-2 md:items-end">
                  <label className="flex items-center gap-2 text-[13px] text-mozz-gray">
                    Atendendo
                    <select
                      value={atendentes[l.id] ?? ""}
                      onChange={(e) => trocarAtendente(l.id, e.target.value)}
                      disabled={salvandoId === l.id}
                      className={`h-10 px-2 text-[13.5px] bg-white border ${
                        atendentes[l.id] ? "border-mozz-black text-mozz-black font-medium" : "border-black/20 text-mozz-gray"
                      }`}
                    >
                      <option value="">Ninguém ainda</option>
                      {ATENDENTES.map((nome) => (
                        <option key={nome} value={nome}>
                          {nome}
                        </option>
                      ))}
                    </select>
                  </label>
                  {erroId === l.id && <span className="text-[12.5px] text-red-600">Não salvou. Tente de novo.</span>}
                  {l.pago ? (
                    <span className="text-[13.5px] text-green-700">Pago ✓</span>
                  ) : link ? (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-[13.5px] px-3 py-2 bg-[#25D366] text-white whitespace-nowrap"
                    >
                      Chamar no WhatsApp
                    </a>
                  ) : (
                    <span className="text-[13px] text-mozz-gray">WhatsApp inválido</span>
                  )}
                </div>
                <div className="md:col-span-6 bg-mozz-stone/60 px-3 py-2.5 text-[13px] leading-relaxed">
                  <div className="grid gap-x-8 gap-y-0.5 md:grid-cols-2">
                    {dadosCompletos(l, atendentes[l.id] ?? "")
                      .filter(([rotulo]) => ["CPF", "Endereço", "Frete escolhido", "Peças", "Começou", "Última atividade"].includes(rotulo))
                      .map(([rotulo, valor]) => (
                        <p key={rotulo} className={rotulo === "Endereço" || rotulo === "Peças" ? "md:col-span-2" : ""}>
                          <span className="text-mozz-gray">{rotulo}: </span>
                          <span className={valor === NAO_INFORMOU ? "text-mozz-gray italic" : ""}>{valor}</span>
                        </p>
                      ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => copiarDados(l)}
                    className="mt-2 h-9 px-3 border border-black/20 bg-white text-[13px]"
                  >
                    {copiadoId === l.id ? "Dados copiados ✓" : "Copiar todos os dados"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
