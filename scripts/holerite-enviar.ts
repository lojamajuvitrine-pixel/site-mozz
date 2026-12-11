// Envia o holerite de cada funcionaria por e-mail - pedido do Brunno em 11/12/2026.
// O assistente le o e-mail da contabilidade (Grupo Rocha / Gestta), grava na tabela holerites do
// Supabase uma linha por funcionaria (link do PDF + pagina dela) e, com o OK do Brunno, dispara o
// workflow venda-manual.yml (modo holerite-enviar ou holerite-teste) so' com o id da linha.
// Repositorio publico: o log mostra so' o primeiro nome e o status; nada de valores ou e-mails.
//
// Uso: tsx scripts/holerite-enviar.ts <id> <enviar|teste>
//   teste:  manda SO' pro Brunno (assunto com [TESTE]); nao marca como enviado
//   enviar: manda pra funcionaria com copia pro Brunno (so' uma vez por linha - nunca duplica)
//
// Precisa de qpdf e pdftotext (poppler-utils) no ambiente - o workflow instala.
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { createClient } from "@supabase/supabase-js";

const REMETENTE = "MOZZ <holerite@notificacoes.lojamozz.com.br>";
const EMAIL_BRUNNO = "brbo15@hotmail.com";

function semAcento(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
}

function escapar(t: string) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const DESCRICAO_TIPO: Record<string, string> = {
  FOLHA: "folha mensal",
  ADIANTAMENTO: "adiantamento salarial",
  "13O": "13º salário",
  FERIAS: "férias",
  OUTRO: "holerite",
};

async function main() {
  const [id, modo] = process.argv.slice(2);
  if (!id || (modo !== "enviar" && modo !== "teste")) {
    throw new Error("Uso: tsx scripts/holerite-enviar.ts <id> <enviar|teste>");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const apiKey = process.env.RESEND_API_KEY;
  if (!url || !chave) throw new Error("Supabase nao configurado");
  if (!apiKey) throw new Error("RESEND_API_KEY nao configurada");
  const supabase = createClient(url, chave);

  const salvar = (campos: Record<string, unknown>) =>
    supabase.from("holerites").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", id);

  const { data: h, error } = await supabase.from("holerites").select("*").eq("id", id).single();
  if (error || !h) throw new Error("Holerite nao encontrado");
  if (modo === "enviar" && h.status === "enviado") {
    console.log("Holerite ja foi enviado - nada a fazer.");
    return;
  }

  const { data: f, error: erroF } = await supabase.from("funcionarias").select("*").eq("nome", h.funcionaria).single();
  if (erroF || !f) throw new Error("Funcionaria nao cadastrada na tabela funcionarias");
  if (!f.ativa && modo === "enviar") throw new Error("Funcionaria marcada como inativa - nao enviado");

  // baixa o PDF completo e separa so' a pagina dela
  const pasta = mkdtempSync(join(tmpdir(), "holerite-"));
  const completo = join(pasta, "completo.pdf");
  const pagina = join(pasta, "pagina.pdf");
  const resposta = await fetch(String(h.link_pdf), { redirect: "follow" });
  if (!resposta.ok) {
    await salvar({ status: "erro", resultado: { erro: `download do PDF falhou: HTTP ${resposta.status}` } });
    throw new Error("Nao consegui baixar o PDF - detalhe na linha do Supabase");
  }
  writeFileSync(completo, Buffer.from(await resposta.arrayBuffer()));
  execFileSync("qpdf", [completo, "--pages", completo, String(h.pagina), "--", pagina]);

  // trava de seguranca: a pagina tem que ter o nome da funcionaria
  const texto = semAcento(execFileSync("pdftotext", ["-layout", pagina, "-"]).toString());
  if (!texto.includes(semAcento(h.funcionaria))) {
    await salvar({ status: "erro", resultado: { erro: `a pagina ${h.pagina} nao tem o nome ${h.funcionaria}` } });
    throw new Error("A pagina nao bate com a funcionaria - NADA enviado");
  }

  const nomeArquivo = `Holerite ${String(h.competencia).replace("/", "-")} ${f.apelido}.pdf`;
  const descricao = DESCRICAO_TIPO[h.tipo] ?? "holerite";
  const competenciaMinuscula = String(h.competencia).toLowerCase();
  const html = `
    <p>Olá, ${escapar(f.apelido)}!</p>
    <p>Segue em anexo o seu holerite de ${escapar(competenciaMinuscula)} (${escapar(descricao)}).</p>
    <p>Qualquer dúvida, é só falar com o Brunno.</p>
    <p>Mozz</p>`;

  const ehTeste = modo === "teste";
  const envio = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: REMETENTE,
      to: ehTeste ? [EMAIL_BRUNNO] : [f.email],
      cc: ehTeste ? undefined : [EMAIL_BRUNNO],
      reply_to: EMAIL_BRUNNO,
      subject: `${ehTeste ? "[TESTE] " : ""}Seu holerite – ${h.competencia}`,
      html,
      attachments: [{ filename: nomeArquivo, content: readFileSync(pagina).toString("base64") }],
    }),
  });

  if (!envio.ok) {
    const detalhe = await envio.text();
    await salvar({ status: "erro", resultado: { erro: `Resend ${envio.status}: ${detalhe.slice(0, 500)}` } });
    throw new Error("O envio do e-mail falhou - detalhe na linha do Supabase");
  }

  const corpo = await envio.json().catch(() => ({}));
  if (ehTeste) {
    await salvar({ resultado: { teste_enviado_em: new Date().toISOString(), resend_id: corpo?.id ?? null } });
    console.log(`Teste enviado pro Brunno (holerite de ${f.apelido})`);
  } else {
    await salvar({ status: "enviado", enviado_em: new Date().toISOString(), resultado: { resend_id: corpo?.id ?? null } });
    console.log(`Holerite enviado para ${f.apelido}`);
  }
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
