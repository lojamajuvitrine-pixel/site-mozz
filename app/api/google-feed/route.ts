import { relampagoAtivo } from "@/lib/relampago";
import { NextResponse } from "next/server";
import { carregarPrecosOficiais, ganhaNoPreco, type PrecoOficialFeed } from "@/lib/precosOficiaisFeed";
import { tituloFoxton } from "@/lib/tituloFoxton";
import { eanDoRelogio } from "@/lib/relogios";
import { MARCA_RELOGIOS, anuncioLiberadoNaCor, listarProdutos, coresDoProduto, idVarianteProduto, produtoNaCor, type Produto } from "@/lib/produtos";
import { composicaoReal, textoDescricao, tipoDoProduto } from "@/lib/detalhesProduto";
import { materialParaGoogle, nomeComTecido, nomeECor } from "@/lib/tituloAnimale";
import { COR_VISTA_ANIMALE } from "@/lib/coresVistasAnimale";
import { SITE_URL as siteUrl } from "@/lib/site";
import { regraFretePromocionalAtiva } from "@/lib/campanha";
import { feedComFretePagoDaBlack } from "@/lib/blackFridayDatas";
import { nomeDaCorParaExibir } from "@/lib/coresFiltro";
import { carregarDadosGiro, calcularGiroPorProduto, rotuloMargem } from "@/lib/etiquetasGiroFeed";
import { carregarPausasAnuncio } from "@/lib/pausasAnuncio";

// Feed de catalogo pro Google Merchant Center (Google Shopping / listagens gratuitas) - fica
// publico em /api/google-feed, sem autenticacao (o Google busca isso sozinho via "busca
// agendada"), e sem nada cadastrado na mao: reflete direto o mesmo catalogo que ja alimenta
// o site (lib/produtos.ts) e o feed irmao da Meta (app/api/meta-feed/route.ts), sync
// automatico com o Bling.
//
// Mesma decisao do feed da Meta (27/08/2026): uma linha por VARIACAO vendavel (cor+tamanho),
// nao uma linha por produto - "item_group_id" = produto.id agrupa as variacoes do mesmo
// produto, formato padrao do Google pra roupa com variacao.
//
// Arquivo separado do /api/meta-feed de proposito, mesmo com logica quase identica - pra nao
// acoplar as duas plataformas nem arriscar quebrar o feed da Meta (ja em producao) ao mexer
// nesse aqui.

// 06/12/2026: sempre gerado na hora. Com "revalidate" o Google, que le o feed poucas vezes por
// dia, recebia a versao antiga guardada (o preco/outlet novo so' aparecia na leitura seguinte).
// O cabecalho Cache-Control abaixo ainda segura 5 min na CDN.
export const dynamic = "force-dynamic";

const COLUNAS = [
  "id",
  "item_group_id",
  "title",
  "description",
  "availability",
  "condition",
  "price",
  "sale_price",
  "link",
  "image_link",
  "brand",
  "gtin",
  "mpn",
  "identifier_exists",
  "gender",
  "age_group",
  "color",
  "material",
  "size",
  "size_system",
  "size_type",
  "additional_image_link",
  "google_product_category",
  "product_type",
  "shipping_weight",
  "shipping_label",
  "custom_label_0",
  "custom_label_1",
  "custom_label_2",
  "custom_label_3",
  "custom_label_4",
  "excluded_destination"
] as const;

// 12/12/2026 (pedido do Brunno): cor com so' 1 tamanho em estoque das pecas mais vistas sai dos
// anuncios do Shopping (continua no Google gratis e no site). "null" = qualquer cor da peca.
// So' vale enquanto a cor tiver 1 tamanho: se repor e passar de 2, volta sozinha pros anuncios.
const SEM_ANUNCIO_1_TAMANHO: Record<string, string[] | null> = {
  // 01/01/2027 (Brunno aprovou 13h44): Farm com um tamanho so', muito clique e nenhuma venda no sale
  "16749305291": null, // Vestido Alcinha Tule Floral Maite (so' G)
  "16747064583": null, // Vestido Cropped Luz do Luar (so' P)
  "16707610483": null, // Macaquinho Jardim Real E (so' M)
  "16754636899": null, // Vestido Longo Ombro So Listras Nana (so' M)
  "16454787788": ["vinho", "esmeralda", "marinho", "militar", "preto"],
  "16705680653": null,
  "16739164706": null,
  "16706161127": null,
  "16706231457": null,
  "16706285847": null,
  "16706254537": null,
  "16541804447": null,
  "16708470481": null,
  "16708478186": null,
  "16708247854": ["caqui"],
  "16449069138": ["gelo claro"],
  "16526010119": ["verde stoned"]
};

// 19/12/2026 (Brunno): peca com tamanho "Unico" nao entra em anuncio pago em hipotese alguma. E'
// erro de cadastro das pecas antigas (inverno 26 e anteriores), que entraram no Bling so' com o
// nome, sem cor nem tamanho - a cliente nao tem como escolher o tamanho. Continua no site e na
// listagem gratuita; so' sai do Shopping pago. Volta sozinha quando o cadastro ganhar a grade.
function semGradeNoCadastro(tamanho: string): boolean {
  return /^(u|un|unico|único)$/i.test(tamanho.trim());
}

// 29/12/2026 (Brunno): acessorio da Animale (garrafa, necessaire, bolsa termica) nao tem tamanho
// mesmo, como os relogios - a regra do "Unico" e' das roupas. Entra no anuncio pago. "garrafa
// animale" foi a 2a busca com marca mais frequente em dezembro.
const TIPOS_ACESSORIO_ANIMALE: Array<[RegExp, string]> = [
  [/^garrafa\b/, "Garrafa"],
  [/^necessaire\b/, "Necessaire"],
  [/^bolsa termica\b/, "Bolsa Térmica"]
];

function tipoAcessorioAnimale(produto: Produto): string | null {
  if (produto.marca !== "Animale") return null;
  const nome = produto.nome.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return TIPOS_ACESSORIO_ANIMALE.find(([padrao]) => padrao.test(nome))?.[1] ?? null;
}

function semAnuncioPorUmTamanho(produtoId: string, cor: string, tamanhosEmEstoque: number): boolean {
  if (tamanhosEmEstoque > 1) return false;
  const regra = SEM_ANUNCIO_1_TAMANHO[String(produtoId)];
  if (regra === undefined) return false;
  return regra === null || regra.includes(cor.trim().toLowerCase());
}

type Coluna = (typeof COLUNAS)[number];

// Bling nao guarda genero/faixa etaria por peca - mesmo mapa por marca usado no feed da Meta
// (confirmado pelo Brunno em 27/08/2026). Farm adicionada em 28/09/2026; "Farm Beachwear" nao
// precisa de entrada propria aqui - o sync ja funde ela em "Farm" (mesma marca pro site).
const GENERO_POR_MARCA: Record<string, "female" | "male" | "unisex"> = {
  Animale: "female",
  Reserva: "male",
  Foxton: "male",
  NV: "female",
  Farm: "female"
};

// Titulo do Google (09/10/2026, aprovado pelo Brunno): "Nome da peca + Marca + Cor + Feminino/Masculino".
// So muda o titulo que vai pro Google - o nome no site, no Bling e no feed da Meta continua igual.
// Tira tamanho e codigo de cor cru do nome ("- M - 58920", "- Nv089", "Preto:44"), corrige
// grafias comuns do Bling (Calca -> Calça, Tshirt -> T-shirt, Ml -> Manga Longa), poe a cor da
// variacao (sem repetir se o nome ja tem a cor) e o genero concordando com a peca.
const PALAVRAS_MINUSCULAS = new Set(["de", "da", "do", "das", "dos", "e", "com", "em", "na", "no", "para"]);
const CORRECOES_NOME: Record<string, string> = {
  calca: "Calça",
  basica: "Básica",
  basico: "Básico",
  classica: "Clássica",
  classico: "Clássico",
  algodao: "Algodão",
  tshirt: "T-shirt",
  "t-shirt": "T-shirt",
  ml: "Manga Longa",
  mc: "Manga Curta"
};
const PALAVRAS_FEMININAS_EXTRA = new Set(["t-shirt", "tshirt", "necessaire"]);

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function limparNomeParaTitulo(nome: string): string {
  const limpo = nome
    // "E" solto antes do codigo da colecao e codigo da Farm ("Bata Rosa Rio E VER26"), nao a palavra "e"
    .replace(/\s+E(?=\s+(VER|INV)\s?\d{2}\b)/g, "")
    .replace(/:\s*\d+\b/g, "")
    .replace(/\s+-\s+[A-Za-z]{0,3}\d{3,6}\b/g, "")
    .replace(/\s+-\s+(PP|P|M|G|GG|XG|XGG|EG|U|UN|Único|Unico|\d{2})\s*$/i, "")
    .replace(/\b(VER|INV)\s?\d{2}\b/gi, "")
    .replace(/\s+-\s+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return limpo
    .split(" ")
    .map((palavra, i, todas) => {
      const minuscula = palavra.toLowerCase();
      // "750 ML" (garrafa) e' mililitro, nao "Manga Longa"
      if (minuscula === "ml" && /^\d+$/.test(todas[i - 1] ?? "")) return "ml";
      if (CORRECOES_NOME[minuscula]) return CORRECOES_NOME[minuscula];
      if (i > 0 && PALAVRAS_MINUSCULAS.has(minuscula)) return minuscula;
      return palavra;
    })
    .join(" ");
}

function corEmTitulo(cor: string): string {
  return cor
    .toLowerCase()
    .split(" ")
    .map((palavra, i) =>
      i > 0 && PALAVRAS_MINUSCULAS.has(palavra)
        ? palavra
        : palavra
            .split("/")
            .map((parte) => parte.charAt(0).toUpperCase() + parte.slice(1))
            .join("/")
    )
    .join(" ");
}

// 15/12/2026 (Brunno): cor com 1 ou 2 tamanhos em estoque leva o tamanho no titulo do anuncio
// ("... - Tam. M", "... - Tam. P/M"), para so' clicar quem veste aquele tamanho - a maioria das
// pecas Farm tem 1 peca por modelo. Tamanho unico nao entra. So' no feed do Google.
function tituloComTamanho(titulo: string, tamanhos: string[]): string {
  const validos = tamanhos.filter((t) => !/^(u|unico|único|un)$/i.test(t.trim()));
  if (validos.length === 0 || validos.length > 2) return titulo;
  const sufixo = ` - Tam. ${validos.join("/")}`;
  return (titulo.length + sufixo.length > 150 ? titulo.slice(0, 150 - sufixo.length).trim() : titulo) + sufixo;
}

function montarTitulo(produto: Produto, corDaVariacao: string): string {
  let nome = limparNomeParaTitulo(produto.nome);
  const palavras = nome.split(" ");
  let palavraBase = palavras[0] ?? "";
  if (/^(maxi|mini)$/i.test(palavraBase) && palavras[1]) palavraBase = palavras[1];
  const base = semAcento(palavraBase);
  const feminina = base.endsWith("a") || PALAVRAS_FEMININAS_EXTRA.has(base);
  if (palavras[0] === "T-shirt") nome = `Camiseta ${nome}`;

  let cor = corDaVariacao ? corEmTitulo(corDaVariacao) : "";
  if (cor) {
    const nomeSemAcento = semAcento(nome);
    const palavrasCor = semAcento(cor)
      .split(/[\s/]+/)
      .filter((p) => p.length > 2);
    if (palavrasCor.length > 0 && palavrasCor.every((p) => nomeSemAcento.includes(p))) cor = "";
  }

  const genero = GENERO_POR_MARCA[produto.marca] ?? "unisex";
  const generoTexto =
    genero === "female" ? (feminina ? "Feminina" : "Feminino") : genero === "male" ? (feminina ? "Masculina" : "Masculino") : "";

  // NV (29/11/2026, aprovado pelo Brunno): "NV Nati Vozza" logo depois do tipo da peca, na ordem
  // em que a cliente busca ("calca nv", "blazer nati vozza", "nv nati vozza"). So' no feed do
  // Google - o nome da peca no site nao muda. Tipos de duas palavras ficam juntos.
  if (produto.marca === MARCA_RELOGIOS) return limparTexto(["Smartwatch", nome, cor].filter(Boolean).join(" "), 150);
  if (produto.marca === "Foxton") return limparTexto(tituloFoxton(nome, cor), 150);

  if (produto.marca === "NV") {
    const tipoComposto = /^(Trench Coat|Twin Set|Camiseta T-shirt)\b/i.exec(nome);
    const tipo = tipoComposto ? tipoComposto[0] : nome.split(" ")[0];
    const resto = nome.slice(tipo.length).trim();
    return limparTexto([tipo, "NV Nati Vozza", resto, cor, generoTexto].filter(Boolean).join(" "), 150);
  }

  // Animale (29/12/2026, aprovado pelo Brunno): a marca abre o titulo, na ordem em que a cliente
  // busca ("animale vestido", "animale calca jeans"). Acessorio nao leva "Feminina".
  if (produto.marca === "Animale") {
    // 29/12/2026 (noite): tecido da composicao real logo depois do tipo da peca e cor sem repetir
    // nem brigar com o nome (ver lib/tituloAnimale.ts).
    const sufixo = tipoAcessorioAnimale(produto) ? "" : generoTexto;
    const corCrua = corDaVariacao ? corEmTitulo(corDaVariacao) : "";
    const ajustado = nomeECor(nomeComTecido(nome, composicaoReal(produto)), corCrua);
    return limparTexto(["Animale", ajustado.nome, ajustado.cor, sufixo].filter(Boolean).join(" "), 150);
  }

  return limparTexto([nome, produto.marca, cor, generoTexto].filter(Boolean).join(" "), 150);
}

// ---- Campos extras do Google Shopping (20/10/2026, aprovados pelo Brunno) ----

// Categoria do Google (numero da taxonomia oficial) por tipo de peca - o tipo vem do nome, igual ao
// filtro do catalogo (tipoDoProduto em lib/detalhesProduto.ts). Ids conferidos na taxonomia do
// Google em 20/10/2026. Tipo desconhecido cai em "Roupas" (1604) em vez de ficar sem categoria.
const CATEGORIA_GOOGLE_POR_TIPO: Record<string, string> = {
  Relógio: "201",
  Vestido: "2271",
  Chemise: "2271",
  Macacão: "5250",
  Macaquinho: "5250",
  Saia: "1581",
  Bermuda: "207",
  Short: "207",
  Calça: "204",
  Legging: "204",
  Jaqueta: "5598",
  Casaco: "5598",
  Blazer: "5598",
  Colete: "1831",
  Polo: "212",
  Camiseta: "212",
  Camisa: "212",
  Blusa: "212",
  Regata: "212",
  Body: "212",
  Top: "212",
  Cardigan: "212",
  Moletom: "212",
  Suéter: "212",
  Tricô: "212",
  Cueca: "2562",
  Biquíni: "211",
  Maiô: "211",
  Bolsa: "6551"
};

// Cor lida do NOME da peca, so' quando o cadastro nao trouxe nome de cor (codigo cru ou "Unico").
// Lista de cores comuns; frase mais longa primeiro ("azul marinho" antes de "azul").
// Nao inventa nada: se o nome nao tem cor, continua vazio.
const CORES_NO_NOME = [
  "off white", "azul marinho", "azul royal", "azul claro", "azul escuro", "verde oliva", "verde militar",
  "verde agua", "preto", "preta", "branco", "branca", "cru", "azul", "verde", "vermelho", "vermelha",
  "rosa", "amarelo", "amarela", "laranja", "roxo", "roxa", "lilas", "marrom", "bege", "cinza",
  "caramelo", "nude", "dourado", "dourada", "prateado", "prateada", "vinho", "caqui", "grafite",
  "creme", "areia", "camel", "bordo", "terracota", "mostarda", "turquesa", "marinho"
];

function corNoNomeDaPeca(nome: string): string {
  const texto = ` ${semAcento(nome)} `;
  for (const cor of CORES_NO_NOME) {
    if (texto.includes(` ${cor} `)) return corEmTitulo(cor === "lilas" ? "lilás" : cor === "bordo" ? "bordô" : cor);
  }
  return "";
}

function rotuloEstoque(tamanhosDisponiveis: number): string {
  if (tamanhosDisponiveis <= 1) return "1 tamanho em estoque";
  if (tamanhosDisponiveis >= 6) return "6 ou mais tamanhos em estoque";
  return `${tamanhosDisponiveis} tamanhos em estoque`;
}

// Mesmo peso medio por peca que o site usa pra cotar o frete (PESO_MEDIO_POR_PECA_KG em lib/frete.ts).
const PESO_ENVIO = "0.3 kg";

function csvEscape(valor: string): string {
  if (/[",\n\r]/.test(valor)) {
    return `"${valor.replace(/"/g, '""')}"`;
  }
  return valor;
}

function limparTexto(texto: string, limite: number): string {
  return texto.replace(/\s+/g, " ").trim().slice(0, limite);
}

function corValidaParaFeed(cor: string): string {
  const limpa = cor.trim();
  if (!limpa || limpa === "Único" || limpa === "Unico") return "";
  if (/^\d+$/.test(limpa)) return "";
  return limpa;
}

function corasMescladas(produto: Produto): Array<{ cor: string; imagens: string[]; tamanhos: string[]; disponiveis: Set<string> }> {
  const porChave = new Map<string, { cor: string; imagens: string[]; tamanhos: string[]; disponiveis: Set<string> }>();

  for (const cor of coresDoProduto(produto)) {
    // Codigo cru do Bling ("0013") vira o nome da cor ("Preto") antes de agrupar (09/11/2026) -
    // assim cores diferentes com codigo nao se juntam numa so', e duas que dao o mesmo nome se juntam.
    const nomeCor = corValidaParaFeed(nomeDaCorParaExibir(cor.cor, produto.marca));
    const chave = nomeCor ? nomeCor.toLowerCase() : "";
    const disponiveisDessaEntrada = new Set(cor.tamanhosDisponiveis ?? cor.tamanhos);
    const existente = porChave.get(chave);
    if (!existente) {
      porChave.set(chave, {
        cor: cor.cor.trim(),
        imagens: cor.imagens,
        tamanhos: [...cor.tamanhos],
        disponiveis: disponiveisDessaEntrada
      });
      continue;
    }
    if (/[a-z]/.test(cor.cor) && !/[a-z]/.test(existente.cor)) existente.cor = cor.cor.trim();
    if (existente.imagens.length === 0) existente.imagens = cor.imagens;
    for (const tamanho of cor.tamanhos) {
      if (!existente.tamanhos.includes(tamanho)) existente.tamanhos.push(tamanho);
    }
    for (const tamanho of disponiveisDessaEntrada) existente.disponiveis.add(tamanho);
  }

  return Array.from(porChave.values());
}

function linhasDoProduto(
  produto: Produto,
  oficiais: Map<string, PrecoOficialFeed>,
  giroPorProduto: Map<string, string>,
  pausadas: Set<string>
): Array<Record<Coluna, string>> {
  const genero = GENERO_POR_MARCA[produto.marca] ?? "unisex";
  // NV: a descricao no Google comeca dizendo de quem e' a marca (29/11/2026)
  const descricao = limparTexto(
    (produto.marca === "NV" ? "NV, marca da Nati Vozza. " : "") + textoDescricao(produto),
    5000
  );
  const linkProduto = `${siteUrl}/produto/${produto.id}`;

  const linhas: Array<Record<Coluna, string>> = [];
  const idsVistos = new Set<string>();

  const tipo = tipoDoProduto(produto.nome);
  const categoriaGoogle = CATEGORIA_GOOGLE_POR_TIPO[tipo] ?? "1604";
  const generoTexto = genero === "male" ? "Masculino" : genero === "female" ? "Feminino" : "Unissex";
  const acessorio = tipoAcessorioAnimale(produto);
  const tipoProduto = acessorio ? `Acessórios > ${acessorio} > ${produto.marca}` : `${generoTexto} > ${tipo} > ${produto.marca}`;
  const curadoria = produto.outlet ? "outlet" : produto.destaque ? "destaque" : "normal";
  // Etiqueta de frete pro Merchant Center (07/11/2026): na Black November, peca da campanha so' tem
  // frete gratis acima de R$ 2.000 (ver limiarFreteGratis em lib/campanha.ts). No Merchant ha' uma
  // regra de frete pra cada etiqueta: "padrao" (gratis acima de R$ 499) e "black-november" (gratis
  // acima de R$ 2.000) - toda peca tem exatamente uma, assim o anuncio nao promete frete gratis numa
  // peca que o site cobra. Depois de 30/11 as pecas da campanha voltam sozinhas pra "padrao".
  const etiquetaFrete =
    feedComFretePagoDaBlack() || (produto.outlet && regraFretePromocionalAtiva()) ? "black-november" : "padrao";

  for (const cor of corasMescladas(produto)) {
    // preco por cor (19/12/2026): cada cor vai ao anuncio com o preco dela
    const naCor = produtoNaCor(produto, cor.cor);
    const temOferta = typeof naCor.precoOriginal === "number" && naCor.precoOriginal > naCor.preco;
    const precoCheio = (naCor.precoOriginal ?? naCor.preco).toFixed(2);
    const precoAtual = naCor.preco.toFixed(2);
    const imagemCor = cor.imagens[0] ?? produto.imagem ?? "";
    // fotos extras da MESMA cor (ate 9 alem da capa; o Google aceita no maximo 10 no total)
    const fotosExtras = cor.imagens
      .slice(1, 10)
      .map((img) => `${siteUrl}${img}`)
      .join(",");
    // cor do cadastro; se vier vazia/codigo cru, tenta ler do nome da peca
    const corDoCadastro = corValidaParaFeed(nomeDaCorParaExibir(cor.cor, produto.marca)) || corNoNomeDaPeca(produto.nome);
    // Animale sem nome de cor no cadastro: cor vista na foto (lib/coresVistasAnimale.ts)
    const corVista =
      !corDoCadastro && produto.marca === "Animale"
        ? COR_VISTA_ANIMALE[`${produto.id}|${idVarianteProduto(produto.id, cor.cor, "").split("--")[1]}`]
        : undefined;
    const corParaFeed = corDoCadastro || corVista?.campo || "";
    const corNoTitulo = corDoCadastro || corVista?.titulo || "";
    const disponiveisAgora = cor.disponiveis;
    const tamanhosEmEstoque = cor.tamanhos.filter((t) => disponiveisAgora.has(t)).length;

    for (const tamanho of cor.tamanhos) {
      // Variacao esgotada nao vai pro feed (nao gasta clique em tamanho que nao da' pra comprar)
      if (!disponiveisAgora.has(tamanho)) continue;
      const id = idVarianteProduto(produto.id, cor.cor, tamanho);
      if (idsVistos.has(id)) continue;
      idsVistos.add(id);

      linhas.push({
        id,
        item_group_id: produto.id,
        title: tituloComTamanho(montarTitulo(produto, corNoTitulo), cor.tamanhos.filter((t) => disponiveisAgora.has(t))),
        description: descricao,
        availability: "in stock",
        condition: "new",
        price: `${precoCheio} BRL`,
        sale_price: temOferta ? `${precoAtual} BRL` : "",
        link: linkProduto,
        image_link: imagemCor ? `${siteUrl}${imagemCor}` : "",
        brand: produto.marca,
        gtin: eanDoRelogio(produto.id, cor.cor),
        mpn: "",
        identifier_exists: eanDoRelogio(produto.id, cor.cor) ? "yes" : "no",
        gender: genero,
        age_group: "adult",
        color: corParaFeed,
        // material (29/12/2026): so' Animale por enquanto, da composicao real da peca
        material: produto.marca === "Animale" ? materialParaGoogle(composicaoReal(produto), produto.nome) : "",
        size: tamanho === "Único" || acessorio ? "" : tamanho,
        size_system: acessorio ? "" : "BR",
        size_type: acessorio ? "" : "regular",
        additional_image_link: fotosExtras,
        // acessorio sem categoria nossa: o Google classifica sozinho (a de roupa exigiria tamanho)
        google_product_category: acessorio ? "" : categoriaGoogle,
        product_type: tipoProduto,
        shipping_weight: PESO_ENVIO,
        shipping_label: etiquetaFrete,
        // 12/12/2026: giro e margem (ver lib/etiquetasGiroFeed.ts). Marca e faixa de preco sairam:
        // os grupos do Shopping usam o campo "brand" proprio do Google, nao estas etiquetas.
        custom_label_0: giroPorProduto.get(produto.id) ?? "normal",
        custom_label_1: rotuloMargem(produto, oficiais.get(String(produto.id))),
        custom_label_2: rotuloEstoque(tamanhosEmEstoque),
        custom_label_3: curadoria,
        // grupos do Shopping (03/12/2026): Outlet, Farm e "Ganha no preco" (ver lib/precosOficiaisFeed.ts)
        custom_label_4: naCor.outlet
          ? "outlet"
          : produto.marca === "Farm"
            ? "farm"
            : ganhaNoPreco(oficiais.get(String(produto.id)), naCor.preco, Number(precoCheio), corDoCadastro || cor.cor)
              ? "ganha-preco"
              : "nao-ganha",
        excluded_destination:
          // relogio nao tem tamanho mesmo - a regra do "Unico" e' so' das roupas (24/12/2026)
          (produto.marca !== MARCA_RELOGIOS && !acessorio && semGradeNoCadastro(tamanho)) ||
          (produto.marca === MARCA_RELOGIOS && !eanDoRelogio(produto.id, cor.cor)) ||
          !anuncioLiberadoNaCor(produto, cor.cor) ||
          semAnuncioPorUmTamanho(produto.id, cor.cor, tamanhosEmEstoque) ||
          pausadas.has(String(produto.id))
            ? produto.marca === MARCA_RELOGIOS
              ? "Shopping_ads,Free_listings"
              : "Shopping_ads"
            : // relogio so' no anuncio pago: a listagem gratuita nao deixa bloquear Reserva-PR
              produto.marca === MARCA_RELOGIOS
              ? "Free_listings"
              : ""
      });
    }
  }

  return linhas;
}

export async function GET() {
  const [produtos, oficiais, dadosGiro, pausadas] = await Promise.all([
    listarProdutos({ incluirRelogios: true }),
    carregarPrecosOficiais(),
    carregarDadosGiro(),
    carregarPausasAnuncio()
  ]);
  const giroPorProduto = calcularGiroPorProduto(produtos, dadosGiro);
  const linhas = produtos
    .filter((produto) => !!produto.imagem)
    .flatMap((produto) => linhasDoProduto(produto, oficiais, giroPorProduto, pausadas));

  const csv =
    [COLUNAS.join(","), ...linhas.map((linha) => COLUNAS.map((coluna) => csvEscape(linha[coluna])).join(","))].join(
      "\r\n"
    ) + "\r\n";

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      // na relampago o feed nao fica guardado: a leitura da meia-noite tem que sair com o preco normal
      "Cache-Control": relampagoAtivo() ? "no-store" : "public, max-age=300, s-maxage=300, stale-while-revalidate=60"
    }
  });
}
