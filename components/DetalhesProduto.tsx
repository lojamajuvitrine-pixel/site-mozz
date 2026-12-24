"use client";

import { useEffect, useRef, useState } from "react";
import type { Produto } from "@/lib/produtos";
import { FICHA_RELOGIO } from "@/lib/relogios";
import {
  categoriaDoProduto,
  composicaoReal,
  tabelaDaDescricao,
  instrucoesDeCuidado,
  tabelaDeMedidas,
  textoDescricao
} from "@/lib/detalhesProduto";

function IconeMais({ aberto }: { aberto: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="14" height="14">
      <line x1="5" y1="12" x2="19" y2="12" />
      {!aberto && <line x1="12" y1="5" x2="12" y2="19" />}
    </svg>
  );
}

type Secao = { titulo: string; conteudo: React.ReactNode };

// Acordeao com as 4 informacoes complementares da peca - so mostra Tabela de medidas quando
// a categoria da peca tem uma tabela relevante (acessorio nao tem, por exemplo).
export default function DetalhesProduto({ produto }: { produto: Produto }) {
  const categoria = categoriaDoProduto(produto.nome);
  // Prioriza a medida REAL dessa peca (cadastrada no painel /admin/produtos) sobre a tabela
  // generica da categoria - ver medidasCustomizadas em lib/produtos.ts.
  const tabelaDaPeca = produto.medidasCustomizadas ?? tabelaDaDescricao(produto.descricao);
  // A tabela de referencia e' de numeracao feminina: nao serve para as marcas masculinas.
  const marcaMasculina = produto.marca === "Foxton" || produto.marca === "Reserva";
  const tabela = tabelaDaPeca ?? (marcaMasculina ? null : tabelaDeMedidas(categoria));
  // 16/12/2026: so' mostra composicao verdadeira; sem ela, convida a perguntar no WhatsApp
  // em vez de mostrar uma composicao "tipica" do tipo de peca (ver composicaoReal).
  const composicao = composicaoReal(produto);
  const cuidados = instrucoesDeCuidado(composicao ?? undefined);
  const linkDuvida = `https://wa.me/5542988351888?text=${encodeURIComponent(`Oi! Quero confirmar o tecido e as medidas da peça ${produto.nome} (${produto.marca}).`)}`;

  const relogio = FICHA_RELOGIO[produto.id];
  const secoesDoRelogio: Secao[] | null = relogio
    ? [
        { titulo: "Descrição", conteudo: <p>{relogio.descricao}</p> },
        {
          titulo: "Ficha técnica",
          conteudo: (
            <ul className="list-disc pl-4 space-y-1">
              {relogio.ficha.map((linha) => (
                <li key={linha}>{linha}</li>
              ))}
            </ul>
          )
        }
      ]
    : null;

  const secoes: Secao[] = [
    {
      titulo: "Descrição",
      conteudo: <p className="whitespace-pre-line">{textoDescricao(produto)}</p>
    },
    {
      titulo: "Composição",
      conteudo: composicao ? (
        <p>{composicao}</p>
      ) : (
        <p>
          A composição completa está na etiqueta da peça. Quer confirmar o tecido antes de comprar?{" "}
          <a href={linkDuvida} target="_blank" rel="noopener noreferrer" className="underline">
            A loja responde no WhatsApp
          </a>
          .
        </p>
      )
    },
    {
      titulo: "Como cuidar",
      conteudo: (
        <ul className="list-disc pl-4 space-y-1">
          {cuidados.map((linha) => (
            <li key={linha}>{linha}</li>
          ))}
        </ul>
      )
    }
  ];

  if (tabela) {
    secoes.push({
      titulo: "Tabela de medidas",
      conteudo: (
        <div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr>
                {tabela.colunas.map((coluna) => (
                  <th key={coluna} className="border-b border-black/15 pb-2 pr-4 font-normal text-mozz-gray">
                    {coluna}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tabela.linhas.map((linha) => (
                <tr key={linha[0]}>
                  {linha.map((valor, i) => (
                    <td key={i} className="border-b border-black/5 py-2 pr-4">
                      {valor}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-mozz-gray mt-3">
            {tabelaDaPeca
              ? "Compare com uma peça que você já tenha em casa pra escolher o tamanho ideal."
              : "Medidas de referência do corpo para cada numeração, não desta peça. Quer a medida exata desta peça? "}
            {!tabelaDaPeca && (
              <a href={linkDuvida} target="_blank" rel="noopener noreferrer" className="underline">
                Peça para a loja no WhatsApp
              </a>
            )}
          </p>
        </div>
      )
    });
  }

  return (
    <section className="mt-10 border-t border-black/10 max-w-2xl">
      {(secoesDoRelogio ?? secoes).map((secao) => (
        <ItemAcordeao key={secao.titulo} titulo={secao.titulo} id={secao.titulo === "Tabela de medidas" ? "tabela-de-medidas" : undefined}>
          {secao.conteudo}
        </ItemAcordeao>
      ))}
    </section>
  );
}

function ItemAcordeao({ titulo, children, id }: { titulo: string; children: React.ReactNode; id?: string }) {
  const [aberto, setAberto] = useState(false);
  const caixaRef = useRef<HTMLDivElement>(null);
  // 17/12/2026: o link "Tabela de medidas" ao lado dos tamanhos (SeletorProduto.tsx) abre esta
  // secao e rola a pagina ate' ela.
  useEffect(() => {
    if (!id) return;
    function abrir(evento: Event) {
      if ((evento as CustomEvent).detail !== id) return;
      setAberto(true);
      setTimeout(() => caixaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
    window.addEventListener("mozz:abrir-secao", abrir);
    return () => window.removeEventListener("mozz:abrir-secao", abrir);
  }, [id]);
  return (
    <div id={id} ref={caixaRef} className="border-b border-black/10 scroll-mt-32">
      <button
        onClick={() => setAberto((v) => !v)}
        className="w-full flex items-center justify-between py-4 text-[14.5px]"
      >
        {titulo}
        <IconeMais aberto={aberto} />
      </button>
      {aberto && <div className="pb-5 text-[14px] text-mozz-black/80 leading-relaxed">{children}</div>}
    </div>
  );
}
