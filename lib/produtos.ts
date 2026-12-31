import { aplicarPrecoPorCor } from "@/lib/precoPorCor";
export { aplicarPrecoPorCor, anuncioLiberadoNaCor, produtoNaCor } from "@/lib/precoPorCor";
import { cache } from "react";
import produtosData from "@/data/produtos.json";
import { NOMES_ANIMALE } from "@/lib/nomesAnimale";
import { categoriaDoProduto, type TabelaMedidas } from "@/lib/detalhesProduto";
import { buscarConfigProdutos, type ConfigProduto } from "@/lib/produtoConfig";
import { UNIFICACOES, idPrincipalUnificado } from "@/lib/unificacoes";
import { nomeDaCorParaExibir } from "@/lib/coresFiltro";
import { aplicarEstoqueAoVivo, carregarEstoqueAoVivo, type EstoqueAoVivo } from "@/lib/estoqueAoVivo";
import { buscarPrecosBlackFridayCache } from "@/lib/blackFriday";
import { VIRADA_PRECOS, viradaAtiva } from "@/lib/virada";
import { precoRelampago, relampagoAtivo, RELAMPAGO_IDS, RELAMPAGO_MARCAS_FORA, RELAMPAGO_SITE_INTEIRO } from "@/lib/relampago";
import { precosBlackFridayLiberados } from "@/lib/blackFridayDatas";
import { entraNaPromoFoxton, percentualPromoFoxton, precoPromoFoxton, promoFoxtonAtiva } from "@/lib/campanha";

// Uma variacao de COR do produto - cada cor tem suas proprias fotos (pode ser mais de uma,
// quando cadastradas no Bling) e sua propria lista de tamanhos disponiveis.
export type VarianteCor = {
  cor: string;
  // caminhos locais dentro de public/produtos/ (ex: "/produtos/123--branco--0.jpg"),
  // baixados durante o sync - NAO e' a URL do Bling, que expira. Array vazio quando essa
  // cor nao tem foto cadastrada no Bling.
  imagens: string[];
  // TODOS os tamanhos ja cadastrados dessa cor no Bling, com ou sem saldo agora.
  tamanhos: string[];
  // subconjunto de "tamanhos" que tem saldo em estoque no momento do ultimo sync - opcional
  // por compatibilidade com dado antigo (sync anterior a esse controle); nesse caso o site
  // trata ausencia como "todos disponiveis" (ver tamanhosDisponiveisDoColor abaixo).
  tamanhosDisponiveis?: string[];
  // Estoque ao vivo (07/11/2026, ver lib/estoqueAoVivo.ts): quantas unidades tem de cada tamanho
  // agora e qual variacao do Bling representa cada tamanho. So' existem quando o produto aparece
  // na tabela de estoque do Supabase - sem eles o site trabalha como antes (sem limite de
  // quantidade, pedido com o codigo de sempre).
  estoquePorTamanho?: Record<string, number>;
  idsBlingPorTamanho?: Record<string, number>;
};

// Sempre usar isso (em vez de cor.tamanhosDisponiveis direto) pra saber quais tamanhos de
// uma cor ainda podem ser comprados - cobre o caso de dado de um sync anterior a esse
// controle (sem o campo), assumindo "todos disponiveis" em vez de quebrar/esconder tudo.
export function tamanhosDisponiveisDoColor(cor: VarianteCor): string[] {
  return cor.tamanhosDisponiveis ?? cor.tamanhos;
}

// Ordem "natural" de tamanho (numero em ordem numerica, letra na ordem de tamanho real) -
// o Bling nao garante nenhuma ordem no cadastro (normalmente e' ordem de criacao do SKU), e
// sem isso os tamanhos apareciam fora de ordem tanto no seletor da pagina do produto quanto
// no card da vitrine (ex: "GG, P, 38, M, 36" em vez de "P, M, GG" ou "36, 38"). Bug reportado
// pelo Brunno em 25/08/2026 - corrigido AQUI (uma vez so', no catalogo) em vez de em cada
// componente que exibe tamanho, pra cobrir SeletorProduto, ProductCard e o filtro do
// GradeProdutos de uma vez. Cobre as variacoes de grafia reais encontradas no catalogo
// (ex: "3G"/"GGg" como sinonimos de "GGG", "Unico" sem acento) alem da lista padrao.
const ORDEM_TAMANHO_LETRA = ["PP", "P", "M", "G", "GG", "GGG", "3G", "XG", "XGG", "XXG", "U", "UNICO", "ÚNICO"];
export function compararTamanhos(a: string, b: string): number {
  const numA = Number(a);
  const numB = Number(b);
  if (!Number.isNaN(numA) && !Number.isNaN(numB) && a.trim() !== "" && b.trim() !== "") {
    return numA - numB;
  }
  const posA = ORDEM_TAMANHO_LETRA.indexOf(a.toUpperCase());
  const posB = ORDEM_TAMANHO_LETRA.indexOf(b.toUpperCase());
  if (posA !== -1 && posB !== -1) return posA - posB;
  if (posA !== -1) return -1; // tamanho conhecido vem antes de um rotulo estranho/nao mapeado
  if (posB !== -1) return 1;
  return a.localeCompare(b);
}

function ordenarTamanhosDoProduto(produto: Produto): Produto {
  if (!produto.cores || produto.cores.length === 0) return produto;
  return {
    ...produto,
    cores: produto.cores.map((cor) => ({
      ...cor,
      tamanhos: [...cor.tamanhos].sort(compararTamanhos),
      tamanhosDisponiveis: cor.tamanhosDisponiveis
        ? [...cor.tamanhosDisponiveis].sort(compararTamanhos)
        : undefined
    }))
  };
}

// Padroniza a capitalizacao do NOME do produto (Primeira Letra De Cada Palavra Maiuscula, o
// resto minusculo) - o Bling traz o nome sem nenhum padrao (TUDO MAIUSCULO em boa parte do
// catalogo, mas tambem tem peca ja certinha ou so' a primeira palavra maiuscula), o que deixa
// o site com uma cara inconsistente entre uma peca e outra. Pedido do Brunno em 29/08/2026
// pra padronizar TODAS as pecas de uma vez, sem precisar corrigir uma por uma no Bling - so'
// muda como o nome APARECE aqui no site (ver listarProdutos abaixo), nunca o cadastro real.
// \p{L}+ pega qualquer sequencia de letras (inclusive com acento - "amarração" continua uma
// palavra so') e capitaliza cada uma: funciona pra nome separado por espaco, hifen ("T-SHIRT"
// -> "T-Shirt"), barra, parenteses etc, sem quebrar acento nem mexer em numero. Limitacao
// conhecida (rara no catalogo, so' 4 pecas em 29/08/2026): uma sigla de 2 letras junto de
// outra letra vira so' a primeira maiuscula (ex: "Tam:GG;" no proprio nome vira "Tam:Gg;") -
// caso apareca, o ideal e' corrigir esse nome direto no Bling, tirando o "Tam:" do nome.
function capitalizarNomeProduto(nome: string): string {
  return nome
    .trim()
    // Codigo de cor/colecao grudado no fim do nome ("Blusa Laysa - NV1305", "Blusa ... - 07708")
    // some no site (24/11/2026, pedido do Brunno) - so' exibicao, o Bling continua igual.
    .replace(/\s+-\s*[A-Za-z]{0,3}\d{3,6}\s*$/, "")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/\p{L}+/gu, (palavra) => palavra.charAt(0).toUpperCase() + palavra.slice(1));
}

// Descricoes corrigidas so' no site, quando o texto do Bling esta errado (24/11/2026).
const DESCRICOES_CORRIGIDAS: Record<string, string> = {
  // Bling dizia "Manga Longa" mas a peca e' manga curta
  "16706008510":
    "A Blusa Manga Curta Tricot Isabel traz uma textura especial e shape impecável. É essencial para combinar com diversos looks e é uma blusa que vai bem em qualquer estação. Com manga curta e gola careca, é uma escolha atemporal no closet."
};

function normalizarNomeDoProduto(produto: Produto): Produto {
  const descricao = DESCRICOES_CORRIGIDAS[produto.id] ?? produto.descricao;
  // nome oficial da Animale quando a peca esta na lista (ver lib/nomesAnimale.ts)
  const nome = NOMES_ANIMALE[produto.id] ?? capitalizarNomeProduto(produto.nome);
  return { ...produto, nome, descricao };
}

// Devolve o id do produto NO BLING (numerico) que corresponde a uma cor+tamanho especificos -
// necessario pra criar o pedido de venda no Bling (ver lib/mercadopago.ts e o webhook do
// Mercado Pago) porque produtos "fundidos" no sync (ver gruposBlingPorTamanho e
// gruposBlingPorCorTamanho em lib/blingParse.ts/scripts/sync-bling.ts) nao tem mais um
// produto.id proprio por cor/tamanho: o produto.id do site e' so' um id "representante" do
// grupo fundido. Pra peca NAO fundida (sem nenhum dos dois mapas), produto.id ja e' o id real
// do Bling. Resolvido no momento da compra (nao no webhook, que pode rodar bem depois) pra
// garantir que o pedido no Bling aponta pro produto certo mesmo se o catalogo mudar entre a
// compra e a confirmacao do pagamento.
export function resolverProdutoIdBling(produto: Produto, cor: string, tamanho: string): number {
  const idsPorCorTamanho = produto.gruposBlingPorCorTamanho?.[cor]?.[tamanho];
  const idsDoTamanho = idsPorCorTamanho ?? produto.gruposBlingPorTamanho?.[tamanho];
  const idBruto = idsDoTamanho && idsDoTamanho.length > 0 ? idsDoTamanho[0] : produto.id;
  const id = Number(idBruto);
  if (!Number.isFinite(id)) {
    throw new Error(
      `Nao foi possivel resolver o id Bling do produto ${produto.id} (cor ${cor}, tamanho ${tamanho})`
    );
  }
  return id;
}

// Id da VARIACAO exata (cor + tamanho) no Bling, vindo do estoque ao vivo (lib/estoqueAoVivo.ts) -
// e' esse que vai no pedido de venda, pra o Bling baixar o estoque da variacao certa. Antes ia o
// codigo geral do produto (ex: o pedido da Calca Casual Iron Cinza Lua 44, em 03/11/2026, foi
// pro Bling com o codigo da calca, sem cor nem tamanho). Sem esse dado, cai no de sempre.
export function resolverIdVariacaoBling(produto: Produto, cor: string, tamanho: string): number {
  const id = produto.cores?.find((c) => c.cor === cor)?.idsBlingPorTamanho?.[tamanho];
  return typeof id === "number" && Number.isFinite(id) && id > 0 ? id : resolverProdutoIdBling(produto, cor, tamanho);
}

// Quantas unidades tem agora dessa cor/tamanho (estoque ao vivo). null = sem essa informacao
// (produto fora da tabela de estoque) - nesse caso o site nao limita a quantidade.
export function estoqueDaVariante(produto: Produto, cor: string, tamanho: string): number | null {
  const quantidade = produto.cores?.find((c) => c.cor === cor)?.estoquePorTamanho?.[tamanho];
  return typeof quantidade === "number" ? quantidade : null;
}

export type PrecoDaCor = { preco: number; precoOriginal?: number; anuncio?: boolean; regra?: string; outlet?: boolean };

export type Produto = {
  id: string;
  nome: string;
  marca: string;
  preco: number;
  novo: boolean;
  descricao: string;
  // extraida (quando possivel) da propria descricao do Bling durante o sync - ver
  // lib/detalhesProduto.ts pra como isso e' usado (com fallback quando ausente).
  composicao?: string;
  // opcional por compatibilidade com data/produtos.json de um sync antigo (antes do suporte
  // a cor) - o codigo que le isso sempre trata ausencia/vazio com um fallback pra "Unico".
  cores?: VarianteCor[];
  // foto de capa pra vitrine/card (normalmente a foto da primeira cor que tiver foto) -
  // continua existindo pra nao precisar mexer no ProductCard.
  imagem: string | null;
  // presente so' em produtos vindos do sync real do Bling (scripts/sync-bling.ts) - indica
  // se ALGUM tamanho/cor tem saldo em estoque. Produtos do seed manual nao tem esse campo.
  temEstoque?: boolean;
  // So' presente em produtos "fundidos" no sync - varios produtos-pai do Bling que na
  // verdade sao a MESMA peca, um produto por tamanho (ver extrairTamanhoDoNomeProduto em
  // lib/blingParse.ts). Mapeia cada tamanho pros id(s) do(s) grupo(s) Bling ORIGINAIS que o
  // representam (pode ser mais de um id pro mesmo tamanho, quando a peca foi cadastrada em
  // duplicidade no Bling) - e' assim que scripts/sync-estoque.ts sabe onde buscar o
  // saldo/preco atualizado de cada tamanho, ja que nao existe mais um produto.id proprio por
  // tamanho depois da fusao.
  gruposBlingPorTamanho?: Record<string, string[]>;
  // Mesma ideia de gruposBlingPorTamanho, mas pra produtos fundidos por COR+tamanho
  // (convencao VER26, ver extrairCorTamanhoDoNomeProduto em lib/blingParse.ts) - um nivel a
  // mais (cor -> tamanho -> ids Bling), porque esses produtos podem ter mais de uma cor de
  // verdade. So' um dos dois campos vem preenchido por produto, nunca os dois.
  gruposBlingPorCorTamanho?: Record<string, Record<string, string[]>>;
  // Preco de venda ORIGINAL do Bling - so' vem preenchido quando "preco" acima foi
  // substituido por um preco especial cadastrado no painel /admin/produtos (ver
  // lib/produtoConfig.ts). Usado pra mostrar o "de/por" riscado no card e na pagina do
  // produto. Ausente = "preco" ja e' o preco normal do Bling, sem oferta ativa.
  precoOriginal?: number;
  // 19/12/2026 (Brunno): preco por COR vindo da regra de preco da marca (ver
  // scripts/nv-preco-regra.ts). Quando presente, "preco" acima e' o MENOR preco entre as cores
  // com estoque (o que a vitrine mostra) e o preco de verdade de cada cor sai de produtoNaCor().
  // precoRegra: o desconto da regra NAO conta como promocao (segue em ate' 10x - ver emPromocao).
  // precoAPartirDe: as cores com estoque tem precos diferentes (a vitrine mostra "a partir de").
  precoPorCor?: Record<string, PrecoDaCor>;
  precoRegra?: boolean;
  precoAPartirDe?: boolean;
  // 26/11/2026: true quando o preco atual veio da Black Friday (so' Pix sem desconto ou cartao 1x)
  blackFriday?: boolean;
  // 24/12/2026: preco da relampago de 60% (ver lib/relampago.ts) - sem o desconto extra do Pix
  relampago?: boolean;
  // Configs "so' do site" (painel /admin/produtos), sem nada equivalente no Bling.
  destaque?: boolean;
  outlet?: boolean;
  // Medida REAL dessa peca especifica, cadastrada no painel /admin/produtos (pedido do
  // Brunno em 29/08/2026) - quando ausente, a pagina do produto usa a tabela GENERICA da
  // categoria (ver tabelaDeMedidas em lib/detalhesProduto.ts), que e' so' uma referencia de
  // mercado, nao a medida de verdade daquela peca.
  medidasCustomizadas?: TabelaMedidas;
  // Composicao REAL dessa peca, cadastrada no painel /admin/produtos - tem prioridade sobre
  // "composicao" acima (que depende do time ter escrito "Composição: ..." dentro da
  // descricao do Bling, um jeito fragil que nem sempre funciona - pedido do Brunno em
  // 29/08/2026 de ter um campo direto pra isso, sem depender do texto do Bling).
  composicaoCustomizada?: string;
  // false = peca desativada manualmente no painel /admin/produtos - some do catalogo publico
  // (ver listarProdutos abaixo), mesmo com estoque/foto no Bling. Espelha o campo "ativo" de
  // ConfigProduto (lib/produtoConfig.ts); ausente/undefined conta como ativa.
  ativo?: boolean;
  // Escolha manual de qual foto vem PRIMEIRO no carrossel de cada cor, cadastrada no painel
  // /admin/produtos (pedido do Brunno em 26/09/2026 - ex: sempre a foto de corpo inteiro da
  // modelo NV na frente das fotos de detalhe). Mapa "nome da cor" -> caminho da imagem
  // escolhida. So' guarda a ESCOLHA aqui - quem realmente reordena cor.imagens (e recalcula a
  // capa do card/vitrine) e' aplicarCapaPorCor logo abaixo, chamada dentro de listarProdutos.
  capaPorCor?: Record<string, string>;
};

// Decisao do Brunno em 23/08/2026: por enquanto o site trabalha SO' com essas marcas
// (as "principais" do portfolio) - as marcas menores (Slywear, Puramania, Iodice, My Place,
// Open, Ents, etc.) ficam de fora do catalogo publico ate' segunda ordem, mesmo que ja
// tenham produtos sincronizados do Bling em data/produtos.json. Pra voltar a mostrar
// alguma marca, e' so' adicionar ela nessa lista - nao precisa rodar sync de novo.
// Farm adicionada em 28/09/2026 (pedido do Brunno - pecas ja chegaram na loja e estao
// cadastradas no Bling, ver claude/controle-pedidos-verao.md). "Farm Beachwear" nao entra
// aqui: e' a mesma marca pro site, so' tem cadastro separado no Bling - o sync ja funde as
// duas em "Farm" antes de gravar em produtos.json (ver MARCAS_APELIDOS em scripts/sync-bling.ts).
const MARCAS_ATIVAS = new Set(["Animale", "NV", "Foxton", "Reserva", "Farm", "Huawei"]);

// Genero por marca - Reserva e Foxton sao 100% masculinas, Animale e NV sao focadas em moda
// feminina (pesquisa confirmada com o Brunno em 23/08/2026, mesma regra ja usada nos labels
// "Masculino"/"Feminino" do banner rotativo da home, ver app/page.tsx). Usado pra separar o
// catalogo em /feminino e /masculino (pedido do Brunno em 27/09/2026, inspirado no menu do
// site oqvestir - "a gente consegue separar bem o masculino do feminino, alem de separar por
// marcas"). Se um dia entrar uma marca nova que vende os dois generos, essa regra simples
// (por marca inteira) precisa virar por PRODUTO em vez de por marca.
const MARCAS_MASCULINAS = new Set(["Reserva", "Foxton"]);

// Relogios Huawei (24/12/2026, Brunno): vendidos so' online, pelo Google Shopping. Nao aparecem na
// menu, listas, busca, sitemap nem no catalogo da Meta - so' pelo link direto (ver incluirRelogios).
export const MARCA_RELOGIOS = "Huawei";

export function generoDaMarca(marca: string): "Masculino" | "Feminino" {
  return MARCAS_MASCULINAS.has(marca) ? "Masculino" : "Feminino";
}

// Busca as configs especiais (preco/destaque/outlet) UMA vez por requisicao - React cache()
// dedupe chamadas identicas dentro do mesmo ciclo de renderizacao no servidor, entao mesmo
// chamando listarProdutos() varias vezes numa mesma pagina (ex: a home chama listarPorMarca
// quatro vezes) so' bate no Supabase uma unica vez.
const buscarConfigProdutosCache = cache(buscarConfigProdutos);

function aplicarConfigEspecial(produto: Produto, config: ConfigProduto | undefined): Produto {
  if (!config) return produto;
  const comFlags: Produto = {
    ...produto,
    destaque: config.destaque,
    outlet: config.outlet,
    ativo: config.ativo,
    medidasCustomizadas: config.medidasCustomizadas ?? undefined,
    composicaoCustomizada: config.composicaoCustomizada ?? undefined,
    capaPorCor: config.capaPorCor ?? undefined
  };
  const comEspecial: Produto =
    config.precoEspecial !== null && config.precoEspecial !== produto.preco
      ? { ...comFlags, preco: config.precoEspecial, precoOriginal: produto.preco }
      : comFlags;
  return aplicarPrecoPorCor(comEspecial, produto.preco, config.precoPorCor);
}

// Preco da Black Friday (painel /admin/black-friday, ver lib/blackFriday.ts) - passa por cima do
// preco do Bling e do preco especial, mas so' quando o mapa vem preenchido (listarProdutos so'
// busca os precos dentro da janela da Black Friday). O preco cheio do Bling vira o "de" riscado.
function aplicarPrecoBlackFriday(produto: Produto, precos: Map<string, number>): Produto {
  const precoBlack = precos.get(produto.id);
  if (!precoBlack) return produto;
  const precoCheio = produto.precoOriginal ?? produto.preco;
  if (precoBlack >= precoCheio) return produto;
  // preco de Black vale para todas as cores: sai o preco por cor da regra da marca
  return { ...produto, preco: precoBlack, precoOriginal: precoCheio, blackFriday: true, precoPorCor: undefined, precoRegra: false, precoAPartirDe: false };
}

// Promocao Foxton de verao (ver lib/campanha.ts): durante a janela, peca que entra na promo
// passa a custar 30% abaixo do preco cheio do Bling - so' se isso for menor que o preco que ela
// ja' tem (preco especial do painel, ajuste diario dos 10% ou Black Friday). O cheio vira o
// "de" riscado.
function aplicarPromoFoxton(produto: Produto, ativa: boolean): Produto {
  if (!ativa || !entraNaPromoFoxton(produto)) return produto;
  const precoCheio = produto.precoOriginal ?? produto.preco;
  const precoPromo = precoPromoFoxton(precoCheio, percentualPromoFoxton(produto.id));
  if (!(precoPromo > 0) || precoPromo >= produto.preco) return produto;
  return { ...produto, preco: precoPromo, precoOriginal: precoCheio };
}

// Relampago de 60% (ver lib/relampago.ts): vale por cima de tudo, so' se for menor que o preco atual.
// 31/12/2026: com RELAMPAGO_SITE_INTEIRO vale para todas as pecas. Em peca com preco por cor o
// preco da campanha entra cor a cor, e a cor que ja' estava mais barata fica como estava (nunca
// sobe preco). A cor que mudou leva regra "relampago" (ver produtoNaCor: sem o Pix extra so' nela).
function aplicarRelampago(produto: Produto, ativa: boolean): Produto {
  if (!ativa) return produto;
  if (RELAMPAGO_SITE_INTEIRO ? RELAMPAGO_MARCAS_FORA.has(produto.marca) : !RELAMPAGO_IDS.has(produto.id)) return produto;
  const precoCheio = produto.precoOriginal ?? produto.preco;
  const preco = precoRelampago(precoCheio, RELAMPAGO_SITE_INTEIRO ? produto.marca : undefined);
  if (!(preco > 0)) return produto;
  if (!produto.precoPorCor) {
    if (preco >= produto.preco) return produto;
    return { ...produto, preco, precoOriginal: precoCheio, relampago: true, precoRegra: false, precoAPartirDe: false };
  }
  const precoPorCor: Record<string, PrecoDaCor> = {};
  let mudou = false;
  for (const [cor, atual] of Object.entries(produto.precoPorCor)) {
    if (preco < atual.preco) {
      precoPorCor[cor] = { preco, precoOriginal: precoCheio, regra: "relampago" };
      mudou = true;
    } else {
      precoPorCor[cor] = atual;
    }
  }
  if (!mudou) return produto;
  const cores = produto.cores ?? [];
  const comEstoque = cores.filter((c) => (c.tamanhosDisponiveis ?? c.tamanhos ?? []).length > 0);
  const lista = (comEstoque.length > 0 ? comEstoque : cores)
    .map((c) => precoPorCor[c.cor])
    .filter((l): l is PrecoDaCor => !!l);
  const menor = lista.length > 0 ? lista.reduce((a, b) => (b.preco < a.preco ? b : a)) : { preco, precoOriginal: precoCheio };
  const todasNaCampanha = Object.values(precoPorCor).every((l) => l.regra === "relampago");
  return {
    ...produto,
    preco: menor.preco,
    precoOriginal: menor.precoOriginal ?? precoCheio,
    relampago: true,
    precoRegra: false,
    precoAPartirDe: new Set(lista.map((l) => l.preco)).size > 1,
    precoPorCor: todasNaCampanha ? undefined : precoPorCor
  };
}

// Branco para a virada (ver lib/virada.ts): troca o preco so' da cor branca; as outras cores ficam
// com o preco que ja' tinham (da regra da marca, da promocao Foxton ou do Bling).
function aplicarVirada(produto: Produto, ativa: boolean): Produto {
  const alvo = ativa ? VIRADA_PRECOS[produto.id] : undefined;
  const cores = produto.cores ?? [];
  if (!alvo || !cores.some((c) => c.cor === alvo.cor)) return produto;
  const precoCheio = produto.precoOriginal ?? produto.preco;
  const precoPorCor: Record<string, PrecoDaCor> = {};
  for (const c of cores) {
    const atual: PrecoDaCor = produto.precoPorCor?.[c.cor] ?? { preco: produto.preco, precoOriginal: produto.precoOriginal };
    precoPorCor[c.cor] =
      c.cor === alvo.cor && alvo.preco < atual.preco
        ? { ...atual, preco: alvo.preco, precoOriginal: atual.precoOriginal ?? precoCheio, regra: "virada" }
        : atual;
  }
  const comEstoque = cores.filter((c) => (c.tamanhosDisponiveis ?? c.tamanhos ?? []).length > 0);
  const lista = (comEstoque.length > 0 ? comEstoque : cores).map((c) => precoPorCor[c.cor]);
  const menor = lista.reduce((a, b) => (b.preco < a.preco ? b : a));
  return {
    ...produto,
    preco: menor.preco,
    precoOriginal: menor.precoOriginal,
    precoAPartirDe: new Set(lista.map((l) => l.preco)).size > 1,
    precoPorCor
  };
}

// Aplica a escolha manual de "1a foto" por cor (painel /admin/produtos, campo capaPorCor,
// ver aplicarConfigEspecial acima) - so' REORDENA, nunca apaga nenhuma foto: a escolhida vai
// pro inicio do array de imagens daquela cor, o resto continua atras dela na mesma ordem que
// veio do Bling. Tambem recalcula a foto de capa do card/vitrine (produto.imagem) do mesmo
// jeito que o sync faz originalmente (primeira cor com foto, primeira imagem dela) - assim a
// escolha aparece tanto na pagina do produto quanto no card da vitrine.
// Se a foto escolhida nao existir mais nessa cor (ex: fotos trocadas num sync novo do Bling),
// ignora a escolha silenciosamente pra essa cor e mantem a ordem normal do Bling - nunca
// quebra a pagina nem deixa buraco no carrossel so' por causa de uma escolha antiga.
function aplicarCapaPorCor(produto: Produto): Produto {
  if (!produto.capaPorCor || !produto.cores || produto.cores.length === 0) return produto;
  const cores = produto.cores.map((cor) => {
    const escolhida = produto.capaPorCor?.[cor.cor];
    if (!escolhida || cor.imagens[0] === escolhida || !cor.imagens.includes(escolhida)) return cor;
    return { ...cor, imagens: [escolhida, ...cor.imagens.filter((img) => img !== escolhida)] };
  });
  const imagemCapa = cores.find((c) => c.imagens.length > 0)?.imagens[0] ?? produto.imagem;
  return { ...produto, cores, imagem: imagemCapa };
}

// Junta cadastros diferentes do Bling num anuncio so' (ver lib/unificacoes.ts - pedido do
// Brunno em 16/10/2026). Roda em cima do catalogo cru (data/produtos.json), antes de qualquer
// filtro: os cadastros absorvidos somem da lista e as cores com estoque deles viram cores do
// anuncio principal. Cada cor/tamanho absorvido ganha uma entrada em gruposBlingPorCorTamanho
// apontando pro id do cadastro de origem - e' isso que faz o pedido no Bling sair pro produto
// certo (ver resolverProdutoIdBling acima).
function aplicarUnificacoes(produtos: Produto[]): Produto[] {
  if (UNIFICACOES.length === 0) return produtos;
  const porId = new Map(produtos.map((p) => [p.id, p]));
  const absorvidos = new Set<string>();
  const unificados = new Map<string, Produto>();

  for (const regra of UNIFICACOES) {
    const principal = porId.get(regra.principal);
    if (!principal) continue;
    const cores: VarianteCor[] = coresDoProduto(principal).map((c) => ({
      ...c,
      tamanhos: [...c.tamanhos],
      tamanhosDisponiveis: [...tamanhosDisponiveisDoColor(c)]
    }));
    const grupos: Record<string, Record<string, string[]>> = JSON.parse(
      JSON.stringify(principal.gruposBlingPorCorTamanho ?? {})
    );
    // cores do principal que ainda nao tem mapa de id (cadastro nao fundido): ficam sem
    // entrada e caem no produto.id do principal, igual hoje (ver resolverProdutoIdBling).
    let temEstoque = principal.temEstoque !== false;

    for (const item of regra.absorver) {
      const origem = porId.get(item.id);
      if (!origem) continue;
      absorvidos.add(item.id);
      for (const cor of coresDoProduto(origem)) {
        const disponiveis = tamanhosDisponiveisDoColor(cor);
        if (origem.temEstoque === false || disponiveis.length === 0) continue; // cor esgotada: nao entra
        const nome = item.nomeCor?.[cor.cor] ?? cor.cor;
        const idsDoTamanho = (t: string) =>
          origem.gruposBlingPorCorTamanho?.[cor.cor]?.[t] ?? origem.gruposBlingPorTamanho?.[t] ?? [origem.id];
        let destino = cores.find((c) => c.cor.toLowerCase() === nome.toLowerCase());
        if (!destino) {
          destino = { cor: nome, imagens: item.semFotos ? [] : [...cor.imagens], tamanhos: [], tamanhosDisponiveis: [] };
          cores.push(destino);
        } else if (destino.imagens.length === 0 && !item.semFotos) {
          destino.imagens = [...cor.imagens];
        }
        for (const t of disponiveis) {
          if (!destino.tamanhos.includes(t)) destino.tamanhos.push(t);
          if (!destino.tamanhosDisponiveis!.includes(t)) {
            // o principal nao tem esse tamanho em estoque nessa cor - vende o do cadastro absorvido
            destino.tamanhosDisponiveis!.push(t);
            grupos[destino.cor] = { ...(grupos[destino.cor] ?? {}), [t]: idsDoTamanho(t) };
            // estoque ao vivo do cadastro absorvido vem junto (quantidade + variacao do Bling)
            const quantidade = cor.estoquePorTamanho?.[t];
            if (typeof quantidade === "number") {
              destino.estoquePorTamanho = { ...(destino.estoquePorTamanho ?? {}), [t]: quantidade };
            }
            const idVariacao = cor.idsBlingPorTamanho?.[t];
            if (typeof idVariacao === "number") {
              destino.idsBlingPorTamanho = { ...(destino.idsBlingPorTamanho ?? {}), [t]: idVariacao };
            }
          }
        }
        temEstoque = true;
      }
    }

    const imagem = principal.imagem ?? cores.find((c) => c.imagens.length > 0)?.imagens[0] ?? null;
    unificados.set(principal.id, {
      ...principal,
      cores,
      imagem,
      temEstoque,
      gruposBlingPorCorTamanho: Object.keys(grupos).length > 0 ? grupos : undefined
    });
  }

  return produtos.filter((p) => !absorvidos.has(p.id)).map((p) => unificados.get(p.id) ?? p);
}

// Catalogo cru + estoque ao vivo (lib/estoqueAoVivo.ts) + unificacoes. Recalculado so' quando
// chega um retrato novo do estoque (no maximo a cada 10s por servidor) - o resto do tempo reaproveita.
// O estoque entra ANTES das unificacoes e do filtro de "sem estoque", pra uma peca que voltou ao
// estoque no Bling reaparecer no site na hora.
let catalogoMemorizado: { estoque: EstoqueAoVivo | null; produtos: Produto[] } | null = null;

function catalogoComEstoque(estoque: EstoqueAoVivo | null): Produto[] {
  if (catalogoMemorizado && catalogoMemorizado.estoque === estoque) return catalogoMemorizado.produtos;
  const base = produtosData as Produto[];
  const comEstoque = estoque ? base.map((p) => aplicarEstoqueAoVivo(p, estoque)) : base;
  const produtos = aplicarUnificacoes(comEstoque).map(esconderCoresSemFoto);
  catalogoMemorizado = { estoque, produtos };
  return produtos;
}

// Cor sem foto nao aparece no site (12/12/2026, pedido do Brunno): se a peca tem pelo menos uma
// cor com foto, as cores sem nenhuma foto saem da lista (nao da' pra vender uma cor que a cliente
// nao ve). Peca sem foto em nenhuma cor fica como esta' (segue a regra antiga do catalogo).
// Roda depois das unificacoes, porque a cor absorvida de outro cadastro pode trazer as fotos.
function esconderCoresSemFoto(produto: Produto): Produto {
  if (!produto.cores || produto.cores.length < 2) return produto;
  const comFoto = produto.cores.filter((c) => c.imagens.length > 0);
  if (comFoto.length === 0 || comFoto.length === produto.cores.length) return produto;
  const temEstoque = comFoto.some((c) => tamanhosDisponiveisDoColor(c).length > 0);
  return { ...produto, cores: comFoto, temEstoque };
}

// Cor com estoque sempre na frente (16/10/2026, pedido do Brunno: "acho muito ruim a primeira
// estar como esgotado") - o card do mosaico e a pagina do produto abrem na PRIMEIRA cor da
// lista, entao isso garante que a cliente sempre ve primeiro uma cor que da' pra comprar. Entre
// as cores com estoque (e entre as esgotadas) a ordem original do Bling continua igual. A foto
// de capa do card/vitrine passa a ser a da primeira cor com estoque que tenha foto (cai em
// qualquer cor com foto so' se nenhuma disponivel tiver).
function ordenarCoresDisponiveisPrimeiro(produto: Produto): Produto {
  if (!produto.cores || produto.cores.length < 2) return produto;
  const temEstoque = (c: VarianteCor) => tamanhosDisponiveisDoColor(c).length > 0;
  const cores = [...produto.cores.filter(temEstoque), ...produto.cores.filter((c) => !temEstoque(c))];
  const capa =
    cores.find((c) => temEstoque(c) && c.imagens.length > 0)?.imagens[0] ??
    cores.find((c) => c.imagens.length > 0)?.imagens[0] ??
    produto.imagem;
  return { ...produto, cores, imagem: capa };
}

// Fonte de dados hoje: data/produtos.json (seed manual, so' pra desenvolvimento).
// Em producao, npm run sync:bling sobrescreve esse arquivo com o catalogo real do Bling.
//
// Produtos com temEstoque === false (confirmado sem saldo em nenhum tamanho, campo so'
// existe em produtos vindos do sync real) ficam FORA do catalogo publico - decisao do
// Brunno em 22/08/2026, pra nao mostrar peca que o cliente nao consegue comprar. Produtos
// do seed manual (sem esse campo, undefined) continuam aparecendo normalmente.
//
// Produto SEM NENHUMA foto (p.imagem null - nenhuma cor tem foto cadastrada no Bling) tambem
// fica FORA do catalogo publico por padrao - decisao do Brunno em 25/08/2026: peca sem foto
// nao vende e passa impressao ruim, entao fica desativada ate' alguem subir a foto no Bling
// (proximo sync ja reativa sozinho, sem precisar mexer em nada aqui - e' so' um filtro sobre
// o dado atual, nao uma flag manual). Passe { incluirSemFoto: true } pra ver TODOS os
// produtos mesmo sem foto - usado so' no painel /admin/produtos, pra poder preparar preco
// especial/destaque/outlet ANTES da foto existir.
//
// Async desde 23/08/2026: alem do catalogo estatico do Bling, aplica por cima as configs
// especiais so' do site (preco especial/destaque/outlet, cadastradas em /admin/produtos e
// guardadas no Supabase) - ver lib/produtoConfig.ts. Se o Supabase estiver fora do ar ou sem
// nenhuma config cadastrada, o catalogo continua funcionando normal com o preco do Bling.
//
// Peca desativada manualmente (config.ativo === false, ver lib/produtoConfig.ts) tambem fica
// FORA do catalogo publico por padrao - pedido do Brunno em 29/08/2026, pra poder tirar uma
// peca do ar (defeito, fora de linha, segurar venda) sem mexer em nada no Bling. Passe
// { incluirInativos: true } pra ver TODOS os produtos mesmo desativados - usado so' no painel
// /admin/produtos, pra poder reativar depois.
// estoqueFresco: busca o saldo de agora na tabela de estoque, sem usar o retrato guardado (ver
// lib/estoqueAoVivo.ts) - usado no pagamento e na conferencia do carrinho.
export async function listarProdutos(opcoes?: {
  incluirSemFoto?: boolean;
  incluirInativos?: boolean;
  estoqueFresco?: boolean;
  // true quando o visitante abriu o link de acesso antecipado (ver lib/blackFridayVip.ts)
  acessoVip?: boolean;
  // Relogios Huawei em modo discreto (24/12/2026, Brunno): fora de TODAS as listas, menu, busca e
  // sitemap. So' a pagina do produto, o carrinho/pagamento, o painel e o feed do Google os veem.
  incluirRelogios?: boolean;
}): Promise<Produto[]> {
  const [config, estoque, precosBlack] = await Promise.all([
    buscarConfigProdutosCache(),
    carregarEstoqueAoVivo(!!opcoes?.estoqueFresco),
    precosBlackFridayLiberados(!!opcoes?.acessoVip) ? buscarPrecosBlackFridayCache() : Promise.resolve(new Map<string, number>())
  ]);
  const promoFoxton = promoFoxtonAtiva();
  const relampago = relampagoAtivo();
  const virada = viradaAtiva();
  const produtos = catalogoComEstoque(estoque)
    .filter((p) => p.temEstoque !== false && MARCAS_ATIVAS.has(p.marca))
    .filter((p) => opcoes?.incluirRelogios || p.marca !== MARCA_RELOGIOS)
    .filter((p) => opcoes?.incluirSemFoto || !!p.imagem)
    .map((p) => aplicarConfigEspecial(p, config.get(p.id)))
    .map((p) => aplicarPrecoBlackFriday(p, precosBlack))
    .map((p) => aplicarPromoFoxton(p, promoFoxton))
    .map((p) => aplicarRelampago(p, relampago))
    .map((p) => aplicarVirada(p, virada))
    .map(aplicarCapaPorCor)
    .map(ordenarCoresDisponiveisPrimeiro)
    .filter((p) => opcoes?.incluirInativos || p.ativo !== false)
    .filter((p) => p.preco > 0)
    .map(ordenarTamanhosDoProduto)
    .map(normalizarNomeDoProduto);
  // prioriza quem tem foto - so' importa mais quando incluirSemFoto=true (no catalogo publico
  // normal ninguem mais chega aqui sem foto).
  // 12/10/2026 (pedido do Brunno): dentro de cada grupo (com foto / sem foto), SKU do Bling
  // mais alto primeiro = peca cadastrada mais recentemente aparece antes (novidades no topo).
  // O site nao guarda o SKU, mas o id do produto no Bling e o SKU crescem juntos a cada
  // cadastro (conferido em 12/10/2026 no relatorio de marcas: mesma ordem em 100% dos casos),
  // entao ordenar pelo id da o mesmo resultado sem mexer no sync.
  return [...produtos].sort(
    (a, b) => (a.imagem ? 0 : 1) - (b.imagem ? 0 : 1) || Number(b.id) - Number(a.id)
  );
}

export async function listarPorMarca(marca: string): Promise<Produto[]> {
  const produtos = await listarProdutos();
  return produtos.filter((p) => p.marca.toLowerCase() === marca.toLowerCase());
}

// Catalogo filtrado por genero (ver generoDaMarca acima) - usado nas paginas /feminino e
// /masculino (pedido do Brunno em 27/09/2026).
export async function listarPorGenero(genero: "Masculino" | "Feminino"): Promise<Produto[]> {
  const produtos = await listarProdutos();
  return produtos.filter((p) => p.marca !== MARCA_RELOGIOS && generoDaMarca(p.marca) === genero);
}

export async function buscarProduto(
  id: string,
  opcoes?: { estoqueFresco?: boolean; acessoVip?: boolean }
): Promise<Produto | undefined> {
  const produtos = await listarProdutos({ estoqueFresco: opcoes?.estoqueFresco, acessoVip: opcoes?.acessoVip, incluirRelogios: true });
  // id de um cadastro que foi unificado em outro anuncio (lib/unificacoes.ts) -> abre o
  // anuncio principal, pra link/carrinho/anuncio antigo nao dar "produto nao encontrado".
  const idFinal = idPrincipalUnificado(id) ?? id;
  return produtos.find((p) => p.id === idFinal);
}

export async function marcasDisponiveis(): Promise<string[]> {
  const produtos = await listarProdutos();
  return Array.from(new Set(produtos.map((p) => p.marca)));
}

// So' os produtos que tem foto - usado nas vitrines de destaque (home) pra nao mostrar o
// placeholder "foto do produto" logo na entrada do site. O catalogo completo (/produtos)
// continua mostrando todo mundo, com ou sem foto.
export async function produtosComFoto(): Promise<Produto[]> {
  const produtos = await listarProdutos();
  return produtos.filter((p) => !!p.imagem && p.marca !== MARCA_RELOGIOS);
}

// Pecas marcadas como "outlet" no painel /admin/produtos - aparecem na aba /outlet, ALEM de
// continuarem aparecendo normalmente na marca/catalogo de origem (outlet e' uma curadoria
// cruzada, nao uma remocao).
// Reveillon (20/12/2026, Brunno aprovou): pecas com uma cor branca ou off white que tenha foto e
// estoque. 20/12: Brunno pediu so' branco - as pecas de festa coloridas (seda, renda, lurex) sairam. A cor da virada vai para o primeiro
// lugar, para o card e a pagina abrirem nela. Tamanho "Unico" sozinho fica de fora (erro de
// cadastro das pecas antigas).
const COR_REVEILLON = /\b(branc[oa]|off[- ]?white|off|nata|perola|pérola|marfim)\b/i;

export async function listarReveillon(): Promise<Produto[]> {
  const produtos = await listarProdutos();
  const saida: Produto[] = [];
  for (const p of produtos) {
    const cores = coresDoProduto(p);
    const servem = cores.filter((c) => {
      const tamanhos = tamanhosDisponiveisDoColor(c).filter((t) => !/^[úu]nico$/i.test(t));
      if (c.imagens.length === 0 || tamanhos.length === 0) return false;
      const cor = nomeDaCorParaExibir(c.cor, p.marca);
      // bicolor ("Preto/Branco") nao conta como peca branca
      return COR_REVEILLON.test(cor) && !/\//.test(cor);
    });
    if (servem.length === 0) continue;
    const primeira = servem[0];
    saida.push({
      ...p,
      cores: [primeira, ...cores.filter((c) => c !== primeira)],
      imagem: primeira.imagens[0] ?? p.imagem
    });
  }
  return saida;
}

export async function listarRelampago(): Promise<Produto[]> {
  const produtos = await listarProdutos();
  return produtos.filter((p) => p.relampago);
}

export async function listarOutlet(): Promise<Produto[]> {
  const produtos = await listarProdutos();
  return produtos.filter((p) => p.outlet);
}

// Pecas da Black Friday (painel /admin/black-friday). Dentro da janela da Black os precos ja'
// vem aplicados por listarProdutos; fora dela (previa do admin) aplica aqui so' pra mostrar.
export async function listarBlackFriday(): Promise<Produto[]> {
  const [produtos, precos] = await Promise.all([listarProdutos(), buscarPrecosBlackFridayCache()]);
  return produtos.filter((p) => precos.has(p.id)).map((p) => aplicarPrecoBlackFriday(p, precos));
}

// Pecas marcadas como "destaque" no painel /admin/produtos - usado pra priorizar a vitrine
// "Novidades" da home (ver app/page.tsx) em vez do fallback automatico (so' foto + ordem do
// Bling).
export async function listarDestaques(): Promise<Produto[]> {
  const produtos = await listarProdutos();
  return produtos.filter((p) => p.destaque);
}

// Sempre usar isso (em vez de produto.cores direto) pra ler as cores de um produto - cobre
// o caso de dado antigo (sync anterior ao suporte a cor) devolvendo um "Unico" de fallback
// com a foto/tamanhos que ja existiam antes.
// Sugestoes da pagina do produto ("Voce tambem pode gostar") - produtos da mesma categoria de
// peca (blusa, calca, vestido...) E do mesmo genero (ver generoDaMarca: uma camisa feminina
// nunca sugere camisa masculina e vice-versa - ajuste de 19/10/2026). Prioriza a mesma marca
// primeiro, com foto, excluindo o produto atual. Categoria e' inferida pelo nome (ver
// lib/detalhesProduto.ts) ja que o Bling nao devolve categoria utilizavel sem chamada extra
// por produto. Peca sem estoque nenhum ja' nao chega aqui (listarProdutos tira do catalogo).
// Nao usa dado de navegacao: e' regra de catalogo, por isso o titulo nao diz "quem viu".
export async function produtosRelacionados(produto: Produto, quantidade = 8): Promise<Produto[]> {
  const categoriaAtual = categoriaDoProduto(produto.nome);
  const generoAtual = generoDaMarca(produto.marca);
  const todos = await listarProdutos({ incluirRelogios: produto.marca === MARCA_RELOGIOS });
  const candidatos = todos.filter(
    (p) => p.id !== produto.id && !!p.imagem && (p.marca === MARCA_RELOGIOS) === (produto.marca === MARCA_RELOGIOS) && generoDaMarca(p.marca) === generoAtual
  );

  const mesmaCategoria = candidatos.filter((p) => categoriaDoProduto(p.nome) === categoriaAtual);
  const mesmaMarcaPrimeiro = [
    ...mesmaCategoria.filter((p) => p.marca === produto.marca),
    ...mesmaCategoria.filter((p) => p.marca !== produto.marca)
  ];

  if (mesmaMarcaPrimeiro.length >= quantidade) return mesmaMarcaPrimeiro.slice(0, quantidade);

  // nao teve o suficiente na mesma categoria - completa com outros produtos da mesma marca
  const jaEscolhidos = new Set(mesmaMarcaPrimeiro.map((p) => p.id));
  const complemento = candidatos.filter((p) => p.marca === produto.marca && !jaEscolhidos.has(p.id));
  return [...mesmaMarcaPrimeiro, ...complemento].slice(0, quantidade);
}

// "Parecidas no seu tamanho" (16/12/2026, pedido do Brunno): quando a cliente toca num tamanho
// esgotado, a pagina mostra ali mesmo pecas que TEM aquele tamanho. Lista enxuta (so' o que o
// cartao precisa) com ate' 60 pecas do mesmo genero, com foto e estoque: mesma marca e mesmo
// tipo de peca primeiro. O filtro pelo tamanho tocado e' feito no navegador (SeletorProduto).
export type PecaParecida = { id: string; nome: string; marca: string; preco: number; imagem: string; tamanhos: string[] };

export async function pecasParecidasPorTamanho(produto: Produto, limite = 60): Promise<PecaParecida[]> {
  const categoriaAtual = categoriaDoProduto(produto.nome);
  const generoAtual = generoDaMarca(produto.marca);
  const todos = await listarProdutos({ incluirRelogios: produto.marca === MARCA_RELOGIOS });
  const candidatos = todos
    .filter((p) => p.id !== produto.id && !!p.imagem && (p.marca === MARCA_RELOGIOS) === (produto.marca === MARCA_RELOGIOS) && generoDaMarca(p.marca) === generoAtual)
    .map((p) => ({
      peca: {
        id: p.id,
        nome: p.nome,
        marca: p.marca,
        preco: p.preco,
        imagem: p.imagem as string,
        tamanhos: Array.from(new Set(coresDoProduto(p).flatMap((c) => (c.imagens.length > 0 ? tamanhosDisponiveisDoColor(c) : []))))
      },
      pontos: (p.marca === produto.marca ? 2 : 0) + (categoriaDoProduto(p.nome) === categoriaAtual ? 1 : 0)
    }))
    .filter((c) => c.peca.tamanhos.length > 0)
    .sort((a, b) => b.pontos - a.pontos);
  return candidatos.slice(0, limite).map((c) => c.peca);
}

export function coresDoProduto(produto: Produto): VarianteCor[] {
  if (produto.cores && produto.cores.length > 0) return produto.cores;
  const legado = produto as unknown as { tamanhos?: string[] };
  const tamanhos = legado.tamanhos && legado.tamanhos.length > 0 ? legado.tamanhos : ["Único"];
  return [
    {
      cor: "Único",
      imagens: produto.imagem ? [produto.imagem] : [],
      tamanhos,
      tamanhosDisponiveis: tamanhos
    }
  ];
}

// Vira parte de id/nome de arquivo: sem acento, minusculo, so' letra/numero/hifen - mesma
// regra do corSlug() em scripts/sync-bling.ts (usado pra nome de arquivo de foto), repetida
// aqui pra nao criar dependencia de app/ em cima de scripts/. Mantida sincronizada de proposito
// (mesma logica, mesmo resultado) - se um dia mudar uma, mudar a outra junto.
function normalizarParaId(valor: string): string {
  const limpo = valor
    .normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-+|-+$)/g, "");
  return limpo || "unico";
}

// Id ESTAVEL por variacao (cor+tamanho) de um produto - usado no feed da Meta (uma linha por
// variacao vendavel, ver app/api/meta-feed/route.ts) E nos eventos do Pixel (ver
// lib/tracking.ts e os 3 lugares que chamam rastrear*), pra garantir que os dois sempre
// mandem o MESMO id pra mesma combinacao de produto+cor+tamanho (exigencia da Meta pra
// Dynamic Ads/Advantage+ Catalog Ads funcionar - ver analise de 27/08/2026 com o Brunno).
//
// IMPORTANTE: isso NAO e' o id real da variacao no Bling (esse dado nao existe mais depois
// do sync - ver resolverProdutoIdBling acima, que so' resolve id real do Bling pra produtos
// "fundidos", com gruposBlingPorTamanho). E' um id CONSTRUIDO, deterministico e estavel
// enquanto o nome da cor/tamanho nao mudar no Bling - decisao consciente pra nao precisar
// mexer no pipeline de sync (scripts/sync-bling.ts e scripts/sync-estoque.ts) nem rodar sync
// completo de novo so' pra isso. Se um dia precisar do id real do Bling por variacao, essa
// funcao e' o unico lugar a trocar.
export function idVarianteProduto(produtoId: string, cor: string, tamanho: string): string {
  return `${produtoId}--${normalizarParaId(cor)}--${normalizarParaId(tamanho)}`;
}
