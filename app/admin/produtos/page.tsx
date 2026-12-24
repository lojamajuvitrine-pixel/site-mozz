import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/admin";
import { listarProdutos } from "@/lib/produtos";
import { composicaoDoProduto } from "@/lib/detalhesProduto";
import { buscarConfiguracaoLoja } from "@/lib/configLoja";
import PainelProdutos from "@/components/admin/PainelProdutos";
import ConfiguracoesLoja from "@/components/admin/ConfiguracoesLoja";
import { colecaoPelosNomesBling, linkBuscaSiteOficial, precoPisoMargem, type Colecao } from "@/lib/margem";

// Colecao de cada peca (pelo nome das variacoes no Bling) e preco no site oficial da marca
// (02/12/2026) - lidos com a chave de servico porque a pagina so' abre pro admin com senha.
async function buscarColecoesEPrecosOficiais() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const colecoes = new Map<string, Colecao>();
  const oficiais = new Map<
    string,
    { por: number; de: number; esgotado: boolean; nome: string; url: string | null; atualizadoEm: string; porCor: { cor: string; por: number; de: number }[] }
  >();
  if (!url || !chave) return { colecoes, oficiais };
  const { createClient: criarClienteServico } = await import("@supabase/supabase-js");
  const servico = criarClienteServico(url, chave, { auth: { persistSession: false } });
  const nomesPorProduto = new Map<string, string[]>();
  for (let inicio = 0; inicio < 20000; inicio += 1000) {
    const { data } = await servico.from("estoque_bling").select("id, id_pai, nome").range(inicio, inicio + 999);
    if (!data || data.length === 0) break;
    for (const linha of data) {
      const chaveProduto = String(linha.id_pai ?? linha.id);
      const lista = nomesPorProduto.get(chaveProduto) ?? [];
      lista.push(String(linha.nome ?? ""));
      nomesPorProduto.set(chaveProduto, lista);
    }
    if (data.length < 1000) break;
  }
  nomesPorProduto.forEach((nomes, id) => colecoes.set(id, colecaoPelosNomesBling(nomes)));
  const { data: precos } = await servico.from("precos_oficiais").select("*").eq("encontrado", true);
  for (const p of precos ?? []) {
    oficiais.set(String(p.produto_id), {
      por: Number(p.preco_por ?? 0),
      de: Number(p.preco_de ?? 0),
      esgotado: p.esgotado === true,
      nome: String(p.nome_encontrado ?? ""),
      url: p.url ?? null,
      atualizadoEm: String(p.atualizado_em),
      // 19/12/2026: cor esgotada no site oficial vem com preco 0 (so' interessa a regra de preco)
      porCor: Array.isArray(p.por_cor) ? p.por_cor.filter((c: { por?: number }) => Number(c.por) > 0) : []
    });
  }
  return { colecoes, oficiais };
}

export const dynamic = "force-dynamic";

export default async function PaginaAdminProdutos() {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect("/conta/entrar?next=/admin/produtos");
  if (!(await ehAdmin(user.email))) redirect("/");
  if (!(await ehAdmin(user.email, "produtos"))) redirect("/admin");

  const [produtos, configuracaoLoja, { colecoes, oficiais }] = await Promise.all([
    listarProdutos({ incluirSemFoto: true, incluirInativos: true, incluirRelogios: true }),
    buscarConfiguracaoLoja(),
    buscarColecoesEPrecosOficiais()
  ]);

  const linhas = produtos.map((p) => ({
    id: p.id,
    nome: p.nome,
    marca: p.marca,
    imagem: p.imagem,
    precoBling: p.precoOriginal ?? p.preco,
    precoEspecialAtual: p.precoOriginal ? p.preco : null,
    destaque: !!p.destaque,
    outlet: !!p.outlet,
    ativo: p.ativo !== false,
    medidasSalvas: p.medidasCustomizadas ?? null,
    composicaoCustomizada: !!p.composicaoCustomizada,
    composicaoAtual: composicaoDoProduto(p),
    // cores + fotos (ja' vem com a escolha de "1a foto" aplicada, ver aplicarCapaPorCor em
    // lib/produtos.ts) e o mapa cru salvo, pra o painel iniciar cada produto sem perder a
    // escolha de uma cor que o Brunno nao mexer nessa visita.
    cores: (p.cores ?? []).map((c) => ({ cor: c.cor, imagens: c.imagens })),
    capaPorCorSalva: p.capaPorCor ?? null,
    colecao: colecoes.get(p.id) ?? null,
    precoPiso: precoPisoMargem(p.marca, p.precoOriginal ?? p.preco),
    precoOficial: oficiais.get(p.id) ?? null,
    linkSiteOficial: oficiais.get(p.id)?.url ?? linkBuscaSiteOficial(p.marca, p.nome)
  }));

  return (
    <section className="py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
        <p className="font-serif text-3xl">Painel de produtos</p>
        <span className="flex gap-4">
          <a href="/admin/pedidos" className="text-[14px] underline">
            Pedidos →
          </a>
          <a href="/admin/carrinhos-abandonados" className="text-[14px] underline">
            Carrinhos abandonados →
          </a>
        </span>
      </div>
      <p className="text-[14.5px] text-mozz-gray mb-6">
        Preço especial, destaque na home, outlet, ativar/desativar, composição, tabela de
        medidas e qual foto vem primeiro no carrossel de cada cor - tudo isso é só do site, não
        mexe em nada dentro do Bling.
      </p>
      <ConfiguracoesLoja configuracaoInicial={configuracaoLoja} />
      <PainelProdutos produtosIniciais={linhas} />
    </section>
  );
}
