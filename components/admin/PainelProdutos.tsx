"use client";

import { Fragment, useMemo, useState } from "react";
import Image from "next/image";
import { formatarPreco } from "@/lib/formato";
import { normalizarTexto } from "@/lib/cor";
import {
  COLUNAS_MEDIDAS,
  SISTEMA_TAMANHO_LETRA,
  SISTEMA_TAMANHO_NUMERICO,
  sistemaDaTabela,
  type SistemaTamanho,
  type TabelaMedidas
} from "@/lib/detalhesProduto";

type LinhaProduto = {
  id: string;
  nome: string;
  marca: string;
  imagem: string | null;
  precoBling: number;
  precoEspecialAtual: number | null;
  destaque: boolean;
  outlet: boolean;
  ativo: boolean;
  medidasSalvas: TabelaMedidas | null;
  composicaoCustomizada: boolean;
  composicaoAtual: string;
  // cores + fotos do produto (ja' com a escolha atual de "1a foto" aplicada) e o mapa cru
  // salvo no Supabase - ver "Ordem das fotos" mais abaixo.
  cores: { cor: string; imagens: string[] }[];
  capaPorCorSalva: Record<string, string> | null;
  // 02/12/2026 - outlet no piso de margem: colecao pelo nome no Bling, preco piso (custo x 1,25)
  // e preco da mesma peca no site oficial (NV e Reserva lidos todo dia; demais so' o link).
  colecao: "VER26" | "INV26" | "26" | "antiga" | null;
  precoPiso: number | null;
  precoOficial: {
    por: number;
    de: number;
    esgotado: boolean;
    nome: string;
    url: string | null;
    atualizadoEm: string;
    porCor: { cor: string; por: number; de: number }[];
  } | null;
  linkSiteOficial: string | null;
};

const ROTULO_COLECAO: Record<string, string> = { VER26: "VER26", INV26: "INV26", "26": "“26”", antiga: "antiga" };

type EstadoLinha = {
  precoEspecial: string;
  percentual: string;
  destaque: boolean;
  outlet: boolean;
  ativo: boolean;
  medidasSistema: SistemaTamanho;
  medidasValores: string[][];
  composicaoTexto: string;
  // Escolha de "1a foto" por cor, cor -> caminho da imagem. Comeca com o que ja' esta' salvo
  // (pra nao apagar a escolha de uma cor so' porque o Brunno mexeu em outro campo e salvou).
  capaPorCor: Record<string, string>;
  detalhesAberto: boolean;
  salvando: boolean;
  erro: string | null;
  salvoAgora: boolean;
};

function tamanhosDoSistema(sistema: SistemaTamanho): readonly string[] {
  return sistema === "letra" ? SISTEMA_TAMANHO_LETRA : SISTEMA_TAMANHO_NUMERICO;
}

function gradeVazia(sistema: SistemaTamanho): string[][] {
  return tamanhosDoSistema(sistema).map(() => COLUNAS_MEDIDAS.map(() => ""));
}

function medidasIniciais(tabela: TabelaMedidas | null): { sistema: SistemaTamanho; valores: string[][] } {
  if (!tabela) return { sistema: "letra", valores: gradeVazia("letra") };
  const sistema = sistemaDaTabela(tabela);
  const tamanhos = tamanhosDoSistema(sistema);
  const valores = tamanhos.map((tamanho) => {
    const linha = tabela.linhas.find((l) => l[0] === tamanho);
    if (!linha) return COLUNAS_MEDIDAS.map(() => "");
    return COLUNAS_MEDIDAS.map((_, indice) => linha[indice + 1] ?? "");
  });
  return { sistema, valores };
}

function temAlgumaMedida(valores: string[][]): boolean {
  return valores.some((linha) => linha.some((valor) => valor.trim() !== ""));
}

function estadoInicial(linha: LinhaProduto): EstadoLinha {
  const { sistema, valores } = medidasIniciais(linha.medidasSalvas);
  return {
    precoEspecial: linha.precoEspecialAtual !== null ? String(linha.precoEspecialAtual) : "",
    percentual: "",
    destaque: linha.destaque,
    outlet: linha.outlet,
    ativo: linha.ativo,
    medidasSistema: sistema,
    medidasValores: valores,
    composicaoTexto: linha.composicaoCustomizada ? linha.composicaoAtual : "",
    capaPorCor: linha.capaPorCorSalva ?? {},
    detalhesAberto: false,
    salvando: false,
    erro: null,
    salvoAgora: false
  };
}

// Selo "OK" (pedido do Brunno em 20/11/2026): a peca esta' completa quando tem foto em todas as
// cores, composicao e tabela de medidas cadastradas no painel, e a 1a foto escolhida em cada cor
// com mais de uma foto. Conta sempre o que ja' esta' SALVO (nao o que esta' digitado e nao salvo).
type DadosSalvos = { composicao: boolean; medidas: boolean; capaPorCor: Record<string, string> };

function dadosSalvosIniciais(linha: LinhaProduto): DadosSalvos {
  return {
    composicao: linha.composicaoCustomizada,
    medidas: !!linha.medidasSalvas,
    capaPorCor: linha.capaPorCorSalva ?? {}
  };
}

function oQueFalta(linha: LinhaProduto, salvo: DadosSalvos): string[] {
  const falta: string[] = [];
  const temFoto = linha.cores.length > 0 ? linha.cores.every((c) => c.imagens.length > 0) : !!linha.imagem;
  if (!temFoto) falta.push("foto");
  if (!salvo.composicao) falta.push("composição");
  if (!salvo.medidas) falta.push("medidas");
  const capaOk = linha.cores.filter((c) => c.imagens.length > 1).every((c) => !!salvo.capaPorCor[c.cor]);
  if (!capaOk) falta.push("1ª foto");
  return falta;
}

function precoComDesconto(precoBling: number, percentualTexto: string): string | null {
  const percentual = Number(percentualTexto.replace(",", "."));
  if (!Number.isFinite(percentual) || percentual <= 0 || percentual >= 100) return null;
  const precoComDesconto = precoBling * (1 - percentual / 100);
  return precoComDesconto.toFixed(2);
}

// Preco cheio do site oficial muito diferente do nosso (mais de 25%) = provavelmente outra peca com nome parecido
function outraPeca(linha: { precoBling: number; precoOficial: { de: number } | null }): boolean {
  if (!linha.precoOficial || !linha.precoBling || !linha.precoOficial.de) return false;
  return Math.abs(linha.precoOficial.de - linha.precoBling) / linha.precoBling > 0.25;
}

export default function PainelProdutos({ produtosIniciais }: { produtosIniciais: LinhaProduto[] }) {
  const [busca, setBusca] = useState("");
  const [soSemFoto, setSoSemFoto] = useState(false);
  const [soDesativadas, setSoDesativadas] = useState(false);
  const [marcaFiltro, setMarcaFiltro] = useState("");
  const [soIncompletas, setSoIncompletas] = useState(false);
  const [colecaoFiltro, setColecaoFiltro] = useState("");
  const [aplicandoLote, setAplicandoLote] = useState<string | null>(null);
  const [salvos, setSalvos] = useState<Record<string, DadosSalvos>>(() =>
    Object.fromEntries(produtosIniciais.map((p) => [p.id, dadosSalvosIniciais(p)]))
  );
  const [estados, setEstados] = useState<Record<string, EstadoLinha>>(() =>
    Object.fromEntries(produtosIniciais.map((p) => [p.id, estadoInicial(p)]))
  );

  const totalSemFoto = useMemo(() => produtosIniciais.filter((p) => !p.imagem).length, [produtosIniciais]);
  const totalDesativadas = useMemo(() => produtosIniciais.filter((p) => !p.ativo).length, [produtosIniciais]);
  const faltasPorPeca = useMemo(
    () => Object.fromEntries(produtosIniciais.map((p) => [p.id, oQueFalta(p, salvos[p.id] ?? dadosSalvosIniciais(p))])),
    [produtosIniciais, salvos]
  );
  const totalOk = produtosIniciais.filter((p) => faltasPorPeca[p.id]?.length === 0).length;

  // Lista de marcas presentes no catalogo agora, com quantas pecas cada uma tem - pra montar o
  // filtro abaixo e o Brunno ver de cara onde tem mais peca pra revisar. Ordem alfabetica.
  const marcasDisponiveis = useMemo(() => {
    const contagem = new Map<string, number>();
    for (const p of produtosIniciais) {
      contagem.set(p.marca, (contagem.get(p.marca) ?? 0) + 1);
    }
    return Array.from(contagem.entries()).sort((a, b) => a[0].localeCompare(b[0], "pt-BR"));
  }, [produtosIniciais]);

  const listaFiltrada = useMemo(() => {
    const termo = normalizarTexto(busca.trim());
    return produtosIniciais.filter((p) => {
      if (marcaFiltro && p.marca !== marcaFiltro) return false;
      if (soSemFoto && p.imagem) return false;
      if (soDesativadas && p.ativo) return false;
      if (soIncompletas && faltasPorPeca[p.id]?.length === 0) return false;
      if (colecaoFiltro === "fora-ver26" && (p.colecao === "VER26" || p.colecao === null)) return false;
      if (colecaoFiltro && colecaoFiltro !== "fora-ver26" && p.colecao !== colecaoFiltro) return false;
      if (!termo) return true;
      return normalizarTexto(p.nome).includes(termo) || normalizarTexto(p.marca).includes(termo);
    });
  }, [produtosIniciais, busca, soSemFoto, soDesativadas, soIncompletas, faltasPorPeca, marcaFiltro, colecaoFiltro]);

  function atualizarEstado(id: string, alteracao: Partial<EstadoLinha>) {
    setEstados((atual) => ({ ...atual, [id]: { ...atual[id], ...alteracao, salvoAgora: false, erro: null } }));
  }

  function aplicarPercentual(linha: LinhaProduto, percentualTexto: string) {
    const precoCalculado = precoComDesconto(linha.precoBling, percentualTexto);
    atualizarEstado(linha.id, {
      percentual: percentualTexto,
      ...(precoCalculado ? { precoEspecial: precoCalculado } : {})
    });
  }

  function trocarSistema(linhaId: string, novoSistema: SistemaTamanho) {
    const estado = estados[linhaId];
    if (estado.medidasSistema === novoSistema) return;
    if (temAlgumaMedida(estado.medidasValores)) {
      const confirmou = window.confirm(
        "Trocar o sistema de tamanho apaga as medidas já preenchidas nessa grade. Continuar?"
      );
      if (!confirmou) return;
    }
    atualizarEstado(linhaId, { medidasSistema: novoSistema, medidasValores: gradeVazia(novoSistema) });
  }

  function atualizarValorMedida(linhaId: string, tamanhoIndice: number, colunaIndice: number, valor: string) {
    const estado = estados[linhaId];
    const novosValores = estado.medidasValores.map((linha, i) =>
      i === tamanhoIndice ? linha.map((v, j) => (j === colunaIndice ? valor : v)) : linha
    );
    atualizarEstado(linhaId, { detalhesAberto: true, medidasValores: novosValores });
  }

  function limparDetalhes(linhaId: string) {
    const sistema = estados[linhaId].medidasSistema;
    atualizarEstado(linhaId, { medidasValores: gradeVazia(sistema), composicaoTexto: "" });
  }

  function aplicarPiso(linha: LinhaProduto) {
    if (linha.precoPiso === null) return;
    atualizarEstado(linha.id, { precoEspecial: String(linha.precoPiso), percentual: "", outlet: true });
  }

  // Outlet no piso em todas as pecas filtradas (com piso calculado), salvando uma por uma
  async function aplicarPisoEmLote() {
    const alvos = listaFiltrada.filter((l) => l.precoPiso !== null);
    if (alvos.length === 0) return;
    const confirmou = window.confirm(
      `Colocar ${alvos.length} peça(s) no outlet com o preço no piso de margem e salvar? Dá pra desfazer peça por peça depois.`
    );
    if (!confirmou) return;
    for (let i = 0; i < alvos.length; i++) {
      setAplicandoLote(`${i + 1} de ${alvos.length}`);
      const linha = alvos[i];
      const novoEstado = { ...estados[linha.id], precoEspecial: String(linha.precoPiso), percentual: "", outlet: true };
      setEstados((atual) => ({ ...atual, [linha.id]: { ...atual[linha.id], ...novoEstado } }));
      await salvar(linha, novoEstado);
    }
    setAplicandoLote(null);
  }

  async function salvar(linha: LinhaProduto, estadoForcado?: EstadoLinha) {
    const estado = estadoForcado ?? estados[linha.id];
    const precoDigitado = estado.precoEspecial.trim();

    let precoEspecial: number | null = null;
    if (precoDigitado) {
      const numero = Number(precoDigitado.replace(",", "."));
      if (!Number.isFinite(numero) || numero <= 0) {
        atualizarEstado(linha.id, { erro: "Preço inválido" });
        return;
      }
      precoEspecial = numero;
    }

    const medidasCustomizadas: TabelaMedidas | null = temAlgumaMedida(estado.medidasValores)
      ? {
          colunas: ["Tamanho", ...COLUNAS_MEDIDAS],
          linhas: tamanhosDoSistema(estado.medidasSistema).map((tamanho, i) => [
            tamanho,
            ...estado.medidasValores[i]
          ])
        }
      : null;

    const composicaoCustomizada = estado.composicaoTexto.trim() || null;

    atualizarEstado(linha.id, { salvando: true, erro: null });
    try {
      const resposta = await fetch("/api/admin/produtos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          produtoId: linha.id,
          precoEspecial,
          destaque: estado.destaque,
          outlet: estado.outlet,
          ativo: estado.ativo,
          medidasCustomizadas,
          composicaoCustomizada,
          capaPorCor: Object.keys(estado.capaPorCor).length > 0 ? estado.capaPorCor : null
        })
      });
      if (!resposta.ok) {
        const corpo = await resposta.json().catch(() => null);
        throw new Error(corpo?.erro ?? "Não foi possível salvar");
      }
      setEstados((atual) => ({
        ...atual,
        [linha.id]: { ...atual[linha.id], salvando: false, salvoAgora: true }
      }));
      setSalvos((atual) => ({
        ...atual,
        [linha.id]: { composicao: !!composicaoCustomizada, medidas: !!medidasCustomizadas, capaPorCor: { ...estado.capaPorCor } }
      }));
    } catch (e) {
      atualizarEstado(linha.id, {
        salvando: false,
        erro: e instanceof Error ? e.message : "Não foi possível salvar"
      });
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome ou marca..."
          className="border border-black/20 px-3 py-2 text-[14.5px] w-full max-w-sm"
        />
        <select
          value={marcaFiltro}
          onChange={(e) => setMarcaFiltro(e.target.value)}
          className="border border-black/20 px-3 py-2 text-[13.5px] bg-white"
        >
          <option value="">Todas as marcas ({produtosIniciais.length})</option>
          {marcasDisponiveis.map(([marca, quantidade]) => (
            <option key={marca} value={marca}>
              {marca} ({quantidade})
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-[13.5px] text-mozz-gray cursor-pointer">
          <input
            type="checkbox"
            checked={soSemFoto}
            onChange={(e) => setSoSemFoto(e.target.checked)}
            className="w-4 h-4"
          />
          Só sem foto ({totalSemFoto})
        </label>
        <label className="flex items-center gap-1.5 text-[13.5px] text-mozz-gray cursor-pointer">
          <input
            type="checkbox"
            checked={soDesativadas}
            onChange={(e) => setSoDesativadas(e.target.checked)}
            className="w-4 h-4"
          />
          Só desativadas ({totalDesativadas})
        </label>
        <label className="flex items-center gap-1.5 text-[13.5px] text-mozz-gray cursor-pointer">
          <input
            type="checkbox"
            checked={soIncompletas}
            onChange={(e) => setSoIncompletas(e.target.checked)}
            className="w-4 h-4"
          />
          Só incompletas ({produtosIniciais.length - totalOk})
        </label>
        <span className="text-[13.5px] font-medium text-green-700">
          {totalOk} de {produtosIniciais.length} peças OK
        </span>
        <select
          value={colecaoFiltro}
          onChange={(e) => setColecaoFiltro(e.target.value)}
          className="border border-black/20 px-3 py-2 text-[13.5px] bg-white"
        >
          <option value="">Todas as coleções</option>
          <option value="fora-ver26">Só fora da coleção VER26</option>
          <option value="VER26">Só VER26</option>
          <option value="INV26">Só INV26</option>
          <option value="26">Só “26” (Foxton)</option>
          <option value="antiga">Só antigas</option>
        </select>
        <button
          onClick={aplicarPisoEmLote}
          disabled={!!aplicandoLote}
          className="text-[13px] px-3 py-2 border border-mozz-black hover:bg-mozz-black hover:text-white disabled:opacity-50"
        >
          {aplicandoLote
            ? `Salvando ${aplicandoLote}...`
            : `Outlet no piso: todas as filtradas (${listaFiltrada.filter((l) => l.precoPiso !== null).length})`}
        </button>
      </div>
      <p className="text-[13px] text-mozz-gray mb-4">
        Peça sem foto fica automaticamente fora do catálogo até alguém subir a foto no Bling - não
        precisa ativar nada aqui depois, é só o próximo sync que já mostra ela pro cliente.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full text-[13.5px] border-collapse">
          <thead>
            <tr className="border-b border-black/10 text-left text-mozz-gray">
              <th className="py-2 pr-3 font-normal">Peça</th>
              <th className="py-2 pr-3 font-normal">Preço Bling</th>
              <th className="py-2 pr-3 font-normal">Desconto</th>
              <th className="py-2 pr-3 font-normal">Preço especial</th>
              <th className="py-2 pr-3 font-normal text-center">Destaque</th>
              <th className="py-2 pr-3 font-normal text-center">Outlet</th>
              <th className="py-2 pr-3 font-normal text-center">Ativa</th>
              <th className="py-2 pr-3 font-normal">Composição / medidas</th>
              <th className="py-2 pr-3 font-normal"></th>
            </tr>
          </thead>
          <tbody>
            {listaFiltrada.map((linha) => {
              const estado = estados[linha.id];
              if (!estado) return null;
              const temAlgumCustomizado =
                !!linha.medidasSalvas ||
                linha.composicaoCustomizada ||
                !!(linha.capaPorCorSalva && Object.keys(linha.capaPorCorSalva).length > 0);
              return (
                <Fragment key={linha.id}>
                  <tr className={`border-b border-black/5 align-middle ${!estado.ativo ? "opacity-50" : ""}`}>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <div className="relative w-10 h-12 bg-mozz-stone shrink-0 overflow-hidden">
                          {linha.imagem && (
                            <Image src={linha.imagem} alt="" fill sizes="40px" className="object-cover" />
                          )}
                        </div>
                        <div>
                          <p className="leading-tight">
                            {linha.nome}
                            {faltasPorPeca[linha.id]?.length === 0 && (
                              <span className="ml-2 inline-block rounded bg-green-600 px-1.5 py-0.5 text-[11px] font-medium text-white align-middle">
                                OK
                              </span>
                            )}
                          </p>
                          {(faltasPorPeca[linha.id]?.length ?? 0) > 0 && (
                            <p className="text-[11.5px] text-mozz-gray">Falta: {faltasPorPeca[linha.id].join(", ")}</p>
                          )}
                          {(linha.precoOficial || linha.linkSiteOficial) && (
                            <p className="text-[11.5px] mt-0.5">
                              {linha.precoOficial?.esgotado ? (
                                <>
                                  <span className="text-mozz-gray">Site oficial: esgotado</span>
                                  {linha.precoOficial.url && (
                                    <a href={linha.precoOficial.url} target="_blank" rel="noreferrer" className="ml-1 underline text-mozz-gray">
                                      ver
                                    </a>
                                  )}
                                </>
                              ) : linha.precoOficial ? (
                                <>
                                  <span
                                    className={
                                      !outraPeca(linha) &&
                                      linha.precoOficial.por < (Number(estado.precoEspecial.replace(",", ".")) || linha.precoBling)
                                        ? "text-red-600 font-medium"
                                        : "text-mozz-gray"
                                    }
                                  >
                                    Site oficial: {formatarPreco(linha.precoOficial.por)}
                                    {linha.precoOficial.de > linha.precoOficial.por && ` (de ${formatarPreco(linha.precoOficial.de)})`}
                                    {outraPeca(linha) && " · conferir: preço cheio diferente do nosso, pode ser outra peça"}
                                  </span>
                                  {linha.precoOficial.url && (
                                    <a href={linha.precoOficial.url} target="_blank" rel="noreferrer" className="ml-1 underline text-mozz-gray" title={linha.precoOficial.nome}>
                                      ver
                                    </a>
                                  )}
                                  <span className="block text-mozz-gray">“{linha.precoOficial.nome}”</span>
                                  {linha.precoOficial.porCor.length > 0 && (
                                    <span className="block text-mozz-gray">
                                      Por cor:{" "}
                                      {linha.precoOficial.porCor
                                        .map((c) => `${c.cor} ${formatarPreco(c.por)}${c.de > c.por ? ` (de ${formatarPreco(c.de)})` : ""}`)
                                        .join(" · ")}
                                    </span>
                                  )}
                                </>
                              ) : (
                                linha.linkSiteOficial && (
                                  <a href={linha.linkSiteOficial} target="_blank" rel="noreferrer" className="underline text-mozz-gray">
                                    ver no site oficial
                                  </a>
                                )
                              )}
                            </p>
                          )}
                          <p className="text-mozz-gray text-[12px]">
                            {linha.marca}
                            {linha.colecao && (
                              <span className="ml-2 border border-black/20 px-1 py-0.5 text-[11px]">{ROTULO_COLECAO[linha.colecao]}</span>
                            )}
                            {!linha.imagem && (
                              <span className="ml-2 text-red-600 border border-red-600 px-1 py-0.5 text-[11px]">
                                sem foto
                              </span>
                            )}
                            {!estado.ativo && (
                              <span className="ml-2 text-red-600 border border-red-600 px-1 py-0.5 text-[11px]">
                                desativada
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2 pr-3 text-mozz-gray whitespace-nowrap">
                      {formatarPreco(linha.precoBling)}
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-1">
                        <input
                          value={estado.percentual}
                          onChange={(e) => aplicarPercentual(linha, e.target.value)}
                          placeholder="0"
                          inputMode="decimal"
                          title="Percentual de desconto - calcula o preço especial ao lado"
                          className="border border-black/20 px-2 py-1.5 text-[13.5px] w-14"
                        />
                        <span className="text-mozz-gray text-[12.5px]">%</span>
                      </div>
                      {linha.precoPiso !== null && (
                        <button
                          onClick={() => aplicarPiso(linha)}
                          className="mt-1 text-[11.5px] underline underline-offset-2 whitespace-nowrap"
                          title="Preço cheio ÷ markup da marca × 1,25 - preenche o preço especial e marca outlet"
                        >
                          Piso {formatarPreco(linha.precoPiso)}
                        </button>
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        value={estado.precoEspecial}
                        onChange={(e) => atualizarEstado(linha.id, { precoEspecial: e.target.value, percentual: "" })}
                        placeholder="Sem oferta"
                        inputMode="decimal"
                        className="border border-black/20 px-2 py-1.5 text-[13.5px] w-24"
                      />
                      {linha.precoPiso !== null &&
                        Number(estado.precoEspecial.replace(",", ".")) > 0 &&
                        Number(estado.precoEspecial.replace(",", ".")) < linha.precoPiso && (
                          <p className="text-[11px] text-red-600 mt-0.5">abaixo do piso ({formatarPreco(linha.precoPiso)})</p>
                        )}
                    </td>
                    <td className="py-2 pr-3 text-center">
                      <input
                        type="checkbox"
                        checked={estado.destaque}
                        onChange={(e) => atualizarEstado(linha.id, { destaque: e.target.checked })}
                        className="w-4 h-4"
                      />
                    </td>
                    <td className="py-2 pr-3 text-center">
                      <input
                        type="checkbox"
                        checked={estado.outlet}
                        onChange={(e) => atualizarEstado(linha.id, { outlet: e.target.checked })}
                        className="w-4 h-4"
                      />
                    </td>
                    <td className="py-2 pr-3 text-center">
                      <input
                        type="checkbox"
                        checked={estado.ativo}
                        onChange={(e) => atualizarEstado(linha.id, { ativo: e.target.checked })}
                        title="Desmarque pra tirar essa peça do catálogo público"
                        className="w-4 h-4"
                      />
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <button
                        onClick={() => atualizarEstado(linha.id, { detalhesAberto: !estado.detalhesAberto })}
                        className="text-[12.5px] underline underline-offset-2"
                      >
                        {estado.detalhesAberto ? "Fechar" : temAlgumCustomizado ? "Editar" : "Cadastrar"}
                      </button>
                      {temAlgumCustomizado && !estado.detalhesAberto && (
                        <span className="text-[11px] text-mozz-gray ml-1.5">real</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <button
                        onClick={() => salvar(linha)}
                        disabled={estado.salvando}
                        className="text-[12.5px] px-3 py-1.5 bg-mozz-black text-white disabled:opacity-50"
                      >
                        {estado.salvando ? "Salvando..." : "Salvar"}
                      </button>
                      {estado.salvoAgora && <span className="text-[12px] text-mozz-gray ml-2">Salvo</span>}
                      {estado.erro && <span className="text-[12px] text-red-600 ml-2">{estado.erro}</span>}
                    </td>
                  </tr>
                  {estado.detalhesAberto && (
                    <tr className="border-b border-black/5 bg-mozz-stone/40">
                      <td colSpan={9} className="py-3 px-3">
                        <div className="mb-4">
                          <p className="text-[13px] mb-1">Composição</p>
                          <p className="text-[12.5px] text-mozz-gray mb-2">
                            Texto livre (ex: "70% Algodão, 30% Poliéster"). Já vem preenchido com o
                            que a página do produto mostra hoje - troque pela composição real dessa
                            peça, ou apague pra voltar a usar o que vier do Bling/genérico.
                          </p>
                          <input
                            value={estado.composicaoTexto}
                            onChange={(e) => atualizarEstado(linha.id, { detalhesAberto: true, composicaoTexto: e.target.value })}
                            placeholder={linha.composicaoAtual}
                            className="w-full max-w-lg border border-black/20 px-3 py-2 text-[13.5px]"
                          />
                        </div>
                        <div>
                          <p className="text-[13px] mb-1">Tabela de medidas</p>
                          <p className="text-[12.5px] text-mozz-gray mb-2">
                            Escolha o sistema de tamanho e preencha as medidas de cada um (em cm).
                            Célula em branco fica em branco na página do produto - só preencha o que
                            tiver certeza.
                          </p>
                          <div className="flex items-center gap-4 mb-3">
                            <label className="flex items-center gap-1.5 text-[13px] cursor-pointer">
                              <input
                                type="radio"
                                name={`sistema-${linha.id}`}
                                checked={estado.medidasSistema === "letra"}
                                onChange={() => trocarSistema(linha.id, "letra")}
                                className="w-3.5 h-3.5"
                              />
                              PP, P, M, G, GG, GGG
                            </label>
                            <label className="flex items-center gap-1.5 text-[13px] cursor-pointer">
                              <input
                                type="radio"
                                name={`sistema-${linha.id}`}
                                checked={estado.medidasSistema === "numerico"}
                                onChange={() => trocarSistema(linha.id, "numerico")}
                                className="w-3.5 h-3.5"
                              />
                              34, 36, 38, 40, 42, 44
                            </label>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="text-[12.5px] border-collapse">
                              <thead>
                                <tr>
                                  <th className="py-1 pr-2 text-left font-normal text-mozz-gray">Tamanho</th>
                                  {COLUNAS_MEDIDAS.map((coluna) => (
                                    <th key={coluna} className="py-1 pr-2 text-left font-normal text-mozz-gray whitespace-nowrap">
                                      {coluna}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {tamanhosDoSistema(estado.medidasSistema).map((tamanho, tamanhoIndice) => (
                                  <tr key={tamanho}>
                                    <td className="py-1 pr-2 font-medium">{tamanho}</td>
                                    {COLUNAS_MEDIDAS.map((_, colunaIndice) => (
                                      <td key={colunaIndice} className="py-1 pr-2">
                                        <input
                                          value={estado.medidasValores[tamanhoIndice]?.[colunaIndice] ?? ""}
                                          onChange={(e) =>
                                            atualizarValorMedida(linha.id, tamanhoIndice, colunaIndice, e.target.value)
                                          }
                                          inputMode="decimal"
                                          className="border border-black/20 px-1.5 py-1 text-[12.5px] w-16"
                                        />
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                        <div className="mt-4">
                          <p className="text-[13px] mb-1">Ordem das fotos</p>
                          <p className="text-[12.5px] text-mozz-gray mb-2">
                            Clique na foto que deve aparecer primeiro no carrossel de cada cor (ex: a
                            foto de corpo inteiro da modelo). Sem escolha, usa a ordem que vem do
                            Bling.
                          </p>
                          {linha.cores.filter((cor) => cor.imagens.length > 1).length === 0 ? (
                            <p className="text-[12.5px] text-mozz-gray">
                              Nenhuma cor dessa peça tem mais de uma foto ainda.
                            </p>
                          ) : (
                            <div className="space-y-3">
                              {linha.cores
                                .filter((cor) => cor.imagens.length > 1)
                                .map((cor) => {
                                  const escolhida = estado.capaPorCor[cor.cor] ?? cor.imagens[0];
                                  return (
                                    <div key={cor.cor}>
                                      <div className="flex items-center gap-2 mb-1">
                                        <p className="text-[12.5px]">{cor.cor}</p>
                                        {estado.capaPorCor[cor.cor] && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const copia = { ...estado.capaPorCor };
                                              delete copia[cor.cor];
                                              atualizarEstado(linha.id, { capaPorCor: copia });
                                            }}
                                            className="text-[11px] text-mozz-gray underline underline-offset-2"
                                          >
                                            usar ordem do Bling
                                          </button>
                                        )}
                                      </div>
                                      <div className="flex flex-wrap gap-2">
                                        {cor.imagens.map((caminho) => {
                                          const ehCapa = caminho === escolhida;
                                          return (
                                            <button
                                              key={caminho}
                                              type="button"
                                              onClick={() =>
                                                atualizarEstado(linha.id, {
                                                  capaPorCor: { ...estado.capaPorCor, [cor.cor]: caminho }
                                                })
                                              }
                                              title={ehCapa ? "1ª foto do carrossel" : "Tornar 1ª foto"}
                                              className={`relative w-16 h-20 shrink-0 overflow-hidden border-2 ${
                                                ehCapa ? "border-mozz-black" : "border-transparent"
                                              }`}
                                            >
                                              <Image src={caminho} alt="" fill sizes="64px" className="object-cover" />
                                              {ehCapa && (
                                                <span className="absolute bottom-0 inset-x-0 bg-mozz-black text-white text-[9px] text-center py-0.5">
                                                  1ª foto
                                                </span>
                                              )}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-3">
                          <button
                            onClick={() => salvar(linha)}
                            disabled={estado.salvando}
                            className="text-[12.5px] px-3 py-1.5 bg-mozz-black text-white disabled:opacity-50"
                          >
                            {estado.salvando ? "Salvando..." : "Salvar"}
                          </button>
                          {(temAlgumaMedida(estado.medidasValores) || estado.composicaoTexto.trim()) && (
                            <button
                              onClick={() => limparDetalhes(linha.id)}
                              className="text-[12.5px] text-mozz-gray underline underline-offset-2"
                            >
                              Limpar os dois (volta a usar o padrão)
                            </button>
                          )}
                          {estado.erro && <span className="text-[12px] text-red-600">{estado.erro}</span>}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {listaFiltrada.length === 0 && (
        <p className="text-[14.5px] text-mozz-gray py-8 text-center">Nenhuma peça encontrada.</p>
      )}
    </div>
  );
}
