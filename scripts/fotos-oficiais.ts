// Fotos oficiais das marcas para as pecas SEM foto (19/12/2026). O Brunno confirmou que a Mozz,
// como revenda oficial, tem autorizacao das marcas para usar as fotos do site delas.
//
// So' entra a cor que tem pagina DA MESMA COR no site da marca (lida pelo robo de precos, tabela
// precos_oficiais.por_cor) e com preco cheio igual ao nosso (ate' 15% de diferenca) - e' o que
// garante que e' o mesmo modelo. Peca com tamanho "Unico" (cadastro sem grade) fica de fora.
// Grava SO' a foto no produto do Bling (PATCH com o campo de midia); preco, nome, estoque e o
// resto do cadastro nao mudam. O site recebe a foto no sync completo do Bling, como qualquer
// foto nova. Produto que ja' tem foto no Bling nao e' tocado.
// Uso: npx tsx scripts/fotos-oficiais.ts conferir|gravar [limite]
//
// 29/12/2026: modo "aprovadas-conferir|aprovadas-gravar" - so' as pecas em que uma PESSOA disse
// Sim para a pagina achada (fotos_candidatas.candidatos com "aprovada": true). Regra adotada depois
// de um erro: foto so' vai para o Bling depois do Sim de uma pessoa. Nesse modo o criterio
// automatico de cima nao entra; a cor que recebe a foto e' a que bate com a cor do endereco
// aprovado (codigo ou nome da cor) e tem estoque sem foto.
import { config as carregarEnv } from "dotenv";
carregarEnv({ path: ".env.local" });

import { readFileSync } from "fs";
import { createClient } from "@supabase/supabase-js";
import { buscarProdutoDetalheBling, definirFotosProdutoBling } from "../lib/bling";
import { extrairCor } from "../lib/blingParse";
import { UNIFICACOES } from "../lib/unificacoes";
import { chavesDeCor, lerEndereco } from "../lib/animaleEndereco";

const USER_AGENT = "MozzPrecos/1.0 (+https://www.lojamozz.com.br; comparacao de precos 1x ao dia)";
const HOSTS = new Set(["www.farmrio.com.br", "www.animale.com.br", "www.foxtonbrasil.com.br", "www.bynv.com.br", "www.usereserva.com"]);
const DIFERENCA_MAXIMA_DO_CHEIO = 0.15;
const MAXIMO_DE_FOTOS = 6;
const soAprovadas = String(process.argv[2] ?? "").startsWith("aprovadas-");
const modo = String(process.argv[2] ?? "").replace(/^aprovadas-/, "") === "gravar" ? "gravar" : "conferir";
const limite = Number(process.argv[3]) > 0 ? Number(process.argv[3]) : Infinity;

type Cor = { cor: string; imagens?: string[]; tamanhos?: string[]; tamanhosDisponiveis?: string[] };
type Produto = {
  id: string;
  nome: string;
  marca: string;
  preco: number;
  imagem?: string | null;
  temEstoque?: boolean;
  cores?: Cor[];
  gruposBlingPorCorTamanho?: Record<string, Record<string, string[]>>;
  gruposBlingPorTamanho?: Record<string, string[]>;
};
type CorOficial = { cor?: string; url?: string | null; de?: number };
type MidiaBling = { imagens?: { internas?: unknown[]; externas?: unknown[] } };
type DetalheBling = { data?: { formato?: string; midia?: MidiaBling; variacoes?: { id: number; nome?: string; midia?: MidiaBling }[] } };
const temFoto = (m?: MidiaBling) => (m?.imagens?.internas ?? []).length > 0 || (m?.imagens?.externas ?? []).length > 0;
const mesmaCor = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
const semGrade = (t: string) => ["u", "un", "unico"].includes(t.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase());

// Fotos da pagina: evento view_item (Farm, site em Deco) ou JSON-LD (Animale, Foxton).
function imagensDaPagina(html: string): string[] {
  const urls: string[] = [];
  const juntar = (v: unknown): void => {
    if (!v) return;
    if (typeof v === "string") urls.push(v);
    else if (Array.isArray(v)) v.forEach(juntar);
    else if (typeof v === "object") juntar((v as { url?: unknown; contentUrl?: unknown }).url ?? (v as { contentUrl?: unknown }).contentUrl);
  };
  const bruto = html.match(/data-dt-event="(%7B%22name%22%3A%22view_item%22[^"]*)"/)?.[1];
  if (bruto) {
    try {
      juntar((JSON.parse(decodeURIComponent(bruto)) as { params?: { products?: { image?: unknown }[] } })?.params?.products?.[0]?.image);
    } catch {
      // segue para o JSON-LD
    }
  }
  if (urls.length === 0) {
    for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
      try {
        const dados = JSON.parse(m[1]) as unknown;
        for (const o of (Array.isArray(dados) ? dados : [dados]) as Record<string, unknown>[]) {
          if (o && (o["@type"] === "Product" || o["@type"] === "ProductGroup")) juntar(o.image);
        }
      } catch {
        // bloco que nao e' JSON
      }
    }
  }
  // "_10-" no nome do arquivo e' a amostra da cor/estampa, nao foto da peca
  return [...new Set(urls)].filter((u) => /^https:\/\//.test(u) && !/_10-/.test(u)).slice(0, MAXIMO_DE_FOTOS);
}

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false }
  });
  const absorvidos = new Set(UNIFICACOES.flatMap((u) => u.absorver.map((a) => a.id)));
  const catalogo = JSON.parse(readFileSync("data/produtos.json", "utf8")) as Produto[];
  // cor com estoque e sem nenhuma foto (a peca pode ter outra cor ja' fotografada)
  const corSemFoto = (c: Cor) => (c.imagens ?? []).length === 0 && (c.tamanhosDisponiveis ?? []).length > 0;
  const semFoto = catalogo.filter((p) => p.temEstoque && !absorvidos.has(String(p.id)) && (p.cores ?? []).some(corSemFoto));
  const { data: oficiais, error } = await supabase
    .from("precos_oficiais")
    .select("produto_id, encontrado, por_cor")
    .in("produto_id", semFoto.map((p) => String(p.id)));
  if (error) throw new Error(`Falha ao ler precos_oficiais: ${error.code}`);
  const oficialPorId = new Map((oficiais ?? []).map((o) => [String(o.produto_id), o as { encontrado: boolean; por_cor: CorOficial[] | null }]));

  const alvos: { produto: Produto; cor: string; idBling: number; url: string }[] = [];
  const idBlingDaCor = (p: Produto, c: Cor) => {
    const ids = (c.tamanhos ?? []).flatMap((t) => p.gruposBlingPorCorTamanho?.[c.cor]?.[t] ?? p.gruposBlingPorTamanho?.[t] ?? []);
    return Number(ids[0] ?? p.id);
  };
  if (soAprovadas) {
    const { data: linhas, error: erroAprovadas } = await supabase.from("fotos_candidatas").select("produto_id, candidatos");
    if (erroAprovadas) throw new Error(`Falha ao ler fotos_candidatas: ${erroAprovadas.code}`);
    for (const linha of linhas ?? []) {
      const aprovada = ((linha.candidatos ?? []) as { url?: string; aprovada?: boolean }[]).find((c) => c.aprovada === true && c.url);
      if (!aprovada?.url) continue;
      const p = semFoto.find((x) => String(x.id) === String(linha.produto_id));
      if (!p) {
        console.log(`- aprovada, mas a peca ja' tem foto ou saiu do estoque: ${linha.produto_id}`);
        continue;
      }
      let host = "";
      try {
        host = new URL(aprovada.url).host;
      } catch {
        continue;
      }
      if (!HOSTS.has(host)) continue;
      const pagina = lerEndereco(aprovada.url);
      const candidatas = (p.cores ?? []).filter(corSemFoto);
      const daCor = candidatas.filter((c) => {
        const chaves = chavesDeCor(p.nome, [c.cor]);
        if (chaves.length === 0) return (p.cores ?? []).length === 1; // cadastro sem cor e uma cor so'
        return chaves.some((ch) => (ch.tipo === "codigo" ? pagina.codigo === ch.codigo : (ch.palavras ?? []).every((w) => pagina.palavras.has(w))));
      });
      if (daCor.length !== 1) {
        console.log(`- aprovada, mas a pagina nao e' da cor que temos em estoque: ${String(p.nome).slice(0, 40)}`);
        continue;
      }
      const idBling = idBlingDaCor(p, daCor[0]);
      if (idBling > 0) alvos.push({ produto: p, cor: daCor[0].cor, idBling, url: aprovada.url });
    }
  }
  for (const p of soAprovadas ? [] : semFoto) {
    const oficial = oficialPorId.get(String(p.id));
    if (!oficial?.encontrado) continue;
    for (const c of p.cores ?? []) {
      if (!corSemFoto(c)) continue;
      const tamanhos = c.tamanhos ?? [];
      if (tamanhos.some(semGrade)) continue;
      const deles = (oficial.por_cor ?? []).find((x) => x.cor === c.cor && x.url);
      if (!deles?.url) continue;
      const cheioDeles = Number(deles.de);
      if (!(cheioDeles > 0) || Math.abs(cheioDeles - Number(p.preco)) / Number(p.preco) > DIFERENCA_MAXIMA_DO_CHEIO) continue;
      let host = "";
      try {
        host = new URL(deles.url).host;
      } catch {
        continue;
      }
      if (!HOSTS.has(host)) continue;
      const ids = tamanhos.flatMap((t) => p.gruposBlingPorCorTamanho?.[c.cor]?.[t] ?? p.gruposBlingPorTamanho?.[t] ?? []);
      const idBling = Number(ids[0] ?? p.id);
      if (!(idBling > 0)) continue;
      alvos.push({ produto: p, cor: c.cor, idBling, url: deles.url });
    }
  }
  console.log(
    soAprovadas
      ? `${alvos.length} cores com pagina aprovada por uma pessoa | modo ${modo}`
      : `${semFoto.length} pecas com alguma cor em estoque sem foto | ${alvos.length} cores com pagina da mesma cor e mesmo preco cheio | modo ${modo}`
  );

  let gravadas = 0;
  let jaTinham = 0;
  let semImagem = 0;
  let falhas = 0;
  for (const alvo of alvos) {
    if (gravadas >= limite) break;
    const rotulo = `${alvo.produto.marca} | ${String(alvo.produto.nome).slice(0, 40)} | ${alvo.cor}`;
    try {
      await dormir(400);
      const detalhe = (await buscarProdutoDetalheBling(alvo.idBling)) as DetalheBling;
      // Onde a foto entra no Bling:
      // - produto simples (um cadastro por tamanho, convencao VER26): no proprio produto;
      // - produto com variacoes que trazem "Cor:X" no nome: numa VARIACAO daquela cor. Foto posta
      //   no produto-pai o Bling replica para todas as variacoes, e ai' uma cor ganharia a foto
      //   da outra. O site ja' reaproveita a foto de uma variacao para os outros tamanhos da cor.
      let idDestino = alvo.idBling;
      const variacoes = detalhe.data?.variacoes ?? [];
      const comCor = variacoes.filter((v) => extrairCor(v.nome ?? ""));
      if (comCor.length > 0) {
        const daCor = comCor.filter((v) => mesmaCor(extrairCor(v.nome ?? "") ?? "", alvo.cor));
        if (daCor.length === 0) {
          semImagem++;
          console.log(`- cor nao achada nas variacoes do Bling: ${rotulo}`);
          continue;
        }
        if (temFoto(detalhe.data?.midia) || daCor.some((v) => temFoto(v.midia))) {
          jaTinham++;
          continue;
        }
        idDestino = daCor[0].id;
        await dormir(400);
        const variacao = (await buscarProdutoDetalheBling(idDestino)) as DetalheBling;
        if (temFoto(variacao.data?.midia)) {
          jaTinham++;
          continue;
        }
      } else if (temFoto(detalhe.data?.midia) || variacoes.some((v) => temFoto(v.midia))) {
        jaTinham++;
        continue;
      } else if ((alvo.produto.cores ?? []).length > 1 && variacoes.length > 0) {
        // peca com varias cores no site, mas variacoes sem cor no nome: nao da' para saber onde por
        semImagem++;
        console.log(`- variacoes sem cor no Bling: ${rotulo}`);
        continue;
      }
      await dormir(1500);
      const resposta = await fetch(alvo.url, { headers: { "User-Agent": USER_AGENT } });
      if (!resposta.ok) throw new Error(`pagina da marca respondeu ${resposta.status}`);
      const fotos = imagensDaPagina(await resposta.text());
      if (fotos.length === 0) {
        semImagem++;
        console.log(`- sem foto lida: ${rotulo}`);
        continue;
      }
      // O Bling descarta foto com nome de arquivo repetido, e a Foxton publica a galeria inteira
      // com um nome so'. Nas imagens da VTEX (".../arquivos/ids/<id>/<nome>.jpg") o nome e' livre:
      // cada foto vai com um nome proprio.
      const links = fotos.map((u, i) => {
        const base = u.match(/^(https:\/\/[^/]+\/arquivos\/ids\/[\d-]+)\//)?.[1];
        return base ? `${base}/foto-${idDestino}-${i + 1}.jpg` : u;
      });
      if (modo === "gravar") {
        await dormir(400);
        await definirFotosProdutoBling(idDestino, links);
      }
      gravadas++;
      console.log(`${modo === "gravar" ? "gravada" : "gravaria"}: ${rotulo} | ${fotos.length} fotos | ${idDestino === alvo.idBling ? "produto" : "variacao"} ${idDestino}`);
    } catch (erro) {
      falhas++;
      console.log(`- falhou: ${rotulo} (${erro instanceof Error ? erro.message.slice(0, 120) : "erro"})`);
    }
  }
  console.log(`${modo === "gravar" ? "Gravadas" : "Gravaria"}: ${gravadas} cores | ja tinham foto no Bling: ${jaTinham} | sem foto lida na pagina: ${semImagem} | falhas: ${falhas}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message.slice(0, 200) : "erro");
  process.exit(1);
});
