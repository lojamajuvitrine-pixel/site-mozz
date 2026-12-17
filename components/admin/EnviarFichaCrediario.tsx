"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Envio da ficha financeira do Bling (17/12/2026). O arquivo e' o CSV do relatorio, com as
// colunas "Nome";"Valor";"Tipo" (debito positivo, credito negativo). A leitura e' feita aqui no
// navegador e so' as linhas (nome e valor) vao para /api/admin/crediario/ficha.
type Linha = { nome: string; valor: number };

function hojeBrasilia(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

function lerCsv(texto: string): Linha[] {
  const linhas: Linha[] = [];
  for (const bruta of texto.split(/\r?\n/)) {
    const partes = bruta.split(";").map((p) => p.trim().replace(/^"|"$/g, ""));
    if (partes.length < 2) continue;
    const valorTexto = partes[1];
    if (!/^-?[\d.]+,\d{2}$/.test(valorTexto)) continue;
    const valor = Number(valorTexto.replace(/\./g, "").replace(",", "."));
    const nome = partes[0].trim();
    if (!nome || !Number.isFinite(valor)) continue;
    linhas.push({ nome, valor });
  }
  return linhas;
}

export default function EnviarFichaCrediario() {
  const router = useRouter();
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [arquivo, setArquivo] = useState("");
  const [dataRef, setDataRef] = useState(hojeBrasilia());
  const [fimDoDia, setFimDoDia] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    setAviso(null);
    setLinhas(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setArquivo(file.name);
    const lidas = lerCsv(await file.text());
    if (lidas.length < 50) {
      setAviso({ ok: false, texto: "Esse arquivo não parece ser a ficha financeira do Bling (CSV com Nome, Valor e Tipo)." });
      return;
    }
    // O Bling nomeia o arquivo como relatorio_DD_MM_AAAA.csv: aproveita a data dele.
    const m = file.name.match(/(\d{2})_(\d{2})_(\d{4})/);
    if (m) setDataRef(`${m[3]}-${m[2]}-${m[1]}`);
    setLinhas(lidas);
  }

  async function enviar() {
    if (!linhas) return;
    setEnviando(true);
    setAviso(null);
    try {
      const resposta = await fetch("/api/admin/crediario/ficha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataRef, fimDoDia, linhas })
      });
      const json = (await resposta.json()) as { ok?: boolean; mensagem?: string; clientes?: number };
      if (json.ok) {
        setAviso({ ok: true, texto: `Ficha gravada: ${json.clientes ?? 0} nomes com saldo.` });
        setLinhas(null);
        setArquivo("");
        router.refresh();
      } else {
        setAviso({ ok: false, texto: json.mensagem ?? "Não foi possível gravar a ficha." });
      }
    } catch {
      setAviso({ ok: false, texto: "Não foi possível enviar. Tente de novo." });
    }
    setEnviando(false);
  }

  const saldo = linhas ? linhas.reduce((t, l) => t + l.valor, 0) : 0;

  return (
    <div className="grid gap-4">
      <input type="file" accept=".csv,text/csv" onChange={escolher} className="text-[14px]" />
      {linhas && (
        <>
          <p className="text-[13.5px] text-mozz-gray">
            {arquivo}: {linhas.length} linhas · saldo total {saldo.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
          </p>
          <label className="block">
            <span className="block text-[13px] text-mozz-gray mb-1">Dia em que a ficha foi tirada do Bling</span>
            <input
              type="date"
              value={dataRef}
              max={hojeBrasilia()}
              onChange={(e) => setDataRef(e.target.value)}
              className="border border-black/20 px-3 py-2 text-[14px]"
            />
          </label>
          <label className="flex items-start gap-2 text-[13.5px]">
            <input type="checkbox" checked={fimDoDia} onChange={(e) => setFimDoDia(e.target.checked)} className="mt-1" />
            <span>
              A ficha foi tirada no fim do dia, com os pagamentos desse dia já lançados no Bling.
              <span className="block text-mozz-gray">Deixe desmarcado se foi tirada de manhã ou durante o dia.</span>
            </span>
          </label>
          <div>
            <button
              type="button"
              onClick={enviar}
              disabled={enviando}
              className="text-[14px] px-4 py-2 bg-mozz-black text-white disabled:opacity-50"
            >
              {enviando ? "Gravando..." : "Gravar a ficha"}
            </button>
          </div>
        </>
      )}
      {aviso && <p className={`text-[13.5px] ${aviso.ok ? "text-green-700" : "text-red-600"}`}>{aviso.texto}</p>}
    </div>
  );
}
