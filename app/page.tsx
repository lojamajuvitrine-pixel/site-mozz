import type { Metadata } from "next";
import BannerHero, { type BannerItem } from "@/components/BannerHero";
import BannerGenero, { type BannerGeneroItem } from "@/components/BannerGenero";
import PorQueComprar from "@/components/PorQueComprar";
import FaixaBeneficios from "@/components/FaixaBeneficios";
import SecaoMarcas from "@/components/SecaoMarcas";
import VitrineDeMarca from "@/components/VitrineDeMarca";
import Image from "next/image";
import Link from "next/link";
import { MARCA_RELOGIOS, generoDaMarca, listarOutlet, listarPorMarca, listarProdutos, listarRelampago, listarReveillon, produtosComFoto } from "@/lib/produtos";
import { tipoDoProduto } from "@/lib/detalhesProduto";
import ProductCard from "@/components/ProductCard";
import BlocoAvaliacoes from "@/components/BlocoAvaliacoes";
import { avisoNatal, blackNovemberAtiva, natalAtivo, reveillonAtivo, PROMO_FOXTON_PERCENTUAL_MAIOR, promoFoxtonAtiva } from "@/lib/campanha";
import FaixaBlackFriday from "@/components/FaixaBlackFriday";
import EntradaMozz from "@/components/EntradaMozz";
import HeroVirada from "@/components/HeroVirada";
import { campanhaSiteInteiroAtiva } from "@/lib/relampago";
import { SITE_URL as siteUrl } from "@/lib/site";

export const revalidate = 30;

export async function generateMetadata(): Promise<Metadata> {
  const comFoto = await produtosComFoto();
  const imagemDestaque = comFoto.find((p) => p.imagem)?.imagem;

  return {
    alternates: { canonical: siteUrl },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: "MOZZ",
      title: "MOZZ — Animale, NV, Farm, Reserva e Foxton em um só lugar",
      description: "Loja multimarcas com peças da Animale, NV, Farm, Reserva e Foxton.",
      images: imagemDestaque ? [`${siteUrl}${imagemDestaque}`] : undefined
    }
  };
}

export default async function Home() {
  const comFoto = await produtosComFoto();

  const [reserva, animale, foxton, nv, farm] = await Promise.all([
    listarPorMarca("Reserva"),
    listarPorMarca("Animale"),
    listarPorMarca("Foxton"),
    listarPorMarca("NV"),
    listarPorMarca("Farm")
  ]);
  const produtoReserva = reserva.find((p) => p.imagem);
  const produtoAnimale = animale.find((p) => p.imagem);
  const produtoFoxton = foxton.find((p) => p.imagem);
  const produtoNV = nv.find((p) => p.imagem);
  const banners: BannerItem[] = [
    produtoReserva?.imagem
      ? { imagem: produtoReserva.imagem, marca: "Reserva", label: "Masculino", href: "/marca/reserva" }
      : null,
    produtoAnimale?.imagem
      ? { imagem: produtoAnimale.imagem, marca: "Animale", label: "Feminino", href: "/marca/animale" }
      : null,
    produtoFoxton?.imagem
      ? { imagem: produtoFoxton.imagem, marca: "Foxton", label: "Masculino", href: "/marca/foxton" }
      : null,
    produtoNV?.imagem
      ? { imagem: produtoNV.imagem, marca: "NV", label: "Feminino", href: "/marca/nv" }
      : null
  ].filter((b): b is BannerItem => !!b);
  const bannersFinal = banners.length > 0 ? banners : comFoto[0]?.imagem
    ? [{ imagem: comFoto[0].imagem, marca: comFoto[0].marca, label: "", href: "/produtos" }]
    : [];

  // Banners FEMININO / MASCULINO do celular (ver components/BannerGenero.tsx): foto de uma peca
  // do catalogo de cada lado. O banner e' cortado pelo topo, entao a preferencia e' por peca de
  // PARTE DE CIMA (camisa, camiseta, polo, jaqueta, blazer, blusa...) - foto de bermuda/calca
  // cortada no topo mostraria so' o meio do corpo. Depois, peca marcada como destaque; por
  // ultimo, qualquer peca com foto.
  const PARTE_DE_CIMA = /camisa|camiseta|polo|jaqueta|blazer|blusa|vestido|casaco|colete|regata|\btop\b|cropped|tricot|moletom/i;
  const fotoDeDestaque = (lista: typeof reserva) =>
    (
      lista.find((p) => p.imagem && p.destaque && PARTE_DE_CIMA.test(p.nome)) ??
      lista.find((p) => p.imagem && PARTE_DE_CIMA.test(p.nome)) ??
      lista.find((p) => p.imagem && p.destaque) ??
      lista.find((p) => p.imagem)
    )?.imagem ?? "";
  const bannersGenero: BannerGeneroItem[] = [
    { nome: "Feminino", href: "/feminino", imagem: fotoDeDestaque([...animale, ...nv]) },
    { nome: "Masculino", href: "/masculino", imagem: fotoDeDestaque([...reserva, ...foxton]) }
  ];

  const destaquesAnimale = animale.filter((p) => p.destaque && p.imagem);
  const destaquesNV = nv.filter((p) => p.destaque && p.imagem);
  const destaquesReserva = reserva.filter((p) => p.destaque && p.imagem);
  const destaquesFoxton = foxton.filter((p) => p.destaque && p.imagem);
  // Farm e' marca nova (adicionada em 28/09/2026) - ainda ninguem marcou peca como "destaque"
  // dela no painel /admin/produtos, entao filtrar so' por destaque deixaria a vitrine vazia
  // (e ela some da home nesse caso, ver VitrineDeMarca). Enquanto isso, mostra qualquer peca
  // da Farm que já tenha foto; assim que existir destaque de verdade essa lista passa a
  // priorizar ele automaticamente, sem precisar mexer aqui.
  const comFotoFarm = farm.filter((p) => p.imagem);
  const destaquesFarm = comFotoFarm.some((p) => p.destaque)
    ? comFotoFarm.filter((p) => p.destaque)
    : comFotoFarm;

  // Black November (07/11/2026, pedido do Brunno): banner em arte pronta, PRIMEIRO no carrossel do
  // computador e no topo da home no celular. Some sozinho depois de 30/11 (blackNovemberAtiva) ou se
  // nao tiver nenhuma peca na campanha. As duas artes ficam em public/ (2800x900 e 1080x1013).
  const pecasBlackNovember = blackNovemberAtiva() ? await listarOutlet() : [];
  const temBlackNovember = pecasBlackNovember.length > 0;
  // Natal e Outlet (03/12/2026): banners de texto sobre foto de peca - primeiros no carrossel do
  // computador e um carrossel proprio no topo do celular. Natal sai sozinho depois de 25/12; Outlet
  // so' aparece com peca marcada no painel (na previa da Vercel aparece sempre, pra conferir).
  const pecasOutlet = blackNovemberAtiva() ? [] : await listarOutlet();
  const previa = process.env.VERCEL_ENV === "preview";
  const maiorDesconto = Math.max(
    0,
    ...pecasOutlet.map((p) => (p.precoOriginal ? 1 - p.preco / p.precoOriginal : 0))
  );
  const tituloOutlet =
    maiorDesconto >= 0.2
      ? `Até ${Math.floor((maiorDesconto * 100) / 10) * 10}% off`
      : pecasOutlet.length > 0
        ? "Peças selecionadas"
        : "Até 50% off";
  // 3 fotos do banner de Natal (so' no computador): uma Farm, uma Animale e uma masculina
  const fotoDe = (lista: typeof reserva) =>
    (lista.find((p) => p.imagem && p.destaque && PARTE_DE_CIMA.test(p.nome)) ?? lista.find((p) => p.imagem && PARTE_DE_CIMA.test(p.nome)))
      ?.imagem ?? null;
  const fotosNatal = [fotoDe(farm), fotoDe(animale), fotoDe([...foxton, ...reserva])].filter((f): f is string => !!f);
  const fotoOutlet =
    pecasOutlet.find((p) => p.imagem && PARTE_DE_CIMA.test(p.nome))?.imagem ??
    pecasOutlet.find((p) => p.imagem)?.imagem ??
    reserva.filter((p) => p.imagem && PARTE_DE_CIMA.test(p.nome))[1]?.imagem ??
    "";
  // Promocao Foxton de verao (12 a 24/12/2026, ver lib/campanha.ts): banner logo depois do Natal,
  // com foto de uma peca Foxton em promocao (camiseta/camisa primeiro). Sai sozinho depois de 24/12.
  const pecasPromoFoxton = foxton.filter((p) => p.imagem && p.precoOriginal && p.preco < p.precoOriginal);
  const fotoPromoFoxton =
    pecasPromoFoxton.find((p) => PARTE_DE_CIMA.test(p.nome))?.imagem ?? pecasPromoFoxton[0]?.imagem ?? "";
  const bannerPromoFoxton: BannerItem | null =
    (promoFoxtonAtiva() || previa) && fotoPromoFoxton
      ? {
          imagem: fotoPromoFoxton,
          marca: "Foxton",
          label: "Promoção Foxton",
          href: "/marca/foxton",
          titulo: `Foxton até ${PROMO_FOXTON_PERCENTUAL_MAIOR}% off`,
          subtitulo: "Camisetas, linho e bermudas do verão. Até 24/12 ou enquanto durar o estoque.",
          botao: "Ver ofertas Foxton"
        }
      : null;
  // Reveillon (21 a 30/12/2026, aprovado pelo Brunno em 20/12): foto de uma peca branca da
  // pagina /reveillon (parte de cima primeiro). Entra depois do Natal e assume o primeiro lugar
  // quando o Natal sai, em 26/12.
  const pecasReveillon = reveillonAtivo() || previa ? await listarReveillon() : [];
  const fotoReveillon =
    pecasReveillon.find((p) => p.imagem && generoDaMarca(p.marca) === "Feminino" && PARTE_DE_CIMA.test(p.nome))?.imagem ??
    pecasReveillon.find((p) => p.imagem)?.imagem ??
    "";
  const bannerReveillon: BannerItem | null =
    (reveillonAtivo() || previa) && fotoReveillon
      ? {
          imagem: fotoReveillon,
          marca: "Réveillon",
          label: "Réveillon Mozz",
          href: "/reveillon",
          titulo: "Branco para a virada",
          subtitulo: "NV, Animale, Farm, Foxton e Reserva",
          botao: "Ver looks"
        }
      : null;
  const bannersCampanha: BannerItem[] = ([
    natalAtivo()
      ? {
          imagem: fotosNatal[0] ?? "natal",
          tema: "natal",
          fotos: fotosNatal,
          marca: "Natal",
          label: "Natal Mozz",
          href: "/presentes",
          titulo: "Presentes para quem você ama",
          subtitulo: "Animale · NV · Farm · Reserva · Foxton",
          botao: "Ver presentes",
          aviso: avisoNatal()
        }
      : null,
    bannerReveillon,
    bannerPromoFoxton,
    (pecasOutlet.length > 0 || previa) && fotoOutlet
      ? {
          imagem: fotoOutlet,
          marca: "Outlet",
          label: "Outlet Mozz",
          href: "/outlet",
          titulo: tituloOutlet,
          subtitulo: "Peças selecionadas com desconto",
          botao: "Ver outlet"
        }
      : null
  ] as (BannerItem | null)[]).filter((b): b is BannerItem => !!b);

  const bannersCarrossel: BannerItem[] = temBlackNovember
    ? [
        {
          imagem: "/black-november-desktop.jpg",
          marca: "Black November",
          label: "Black November - ver ofertas",
          href: "/black-november",
          somenteImagem: true
        },
        ...bannersFinal
      ]
    : [...bannersCampanha, ...bannersFinal];

  // ---- Home nova (17/12/2026, desenho aprovado pelo Brunno): um banner de foto, Para elas /
  // Para eles, categorias com foto, UMA vitrine de novidades, outlet, marcas, loja e cadastro.
  const todos = (await listarProdutos()).filter((p) => p.marca !== MARCA_RELOGIOS);
  const novos = todos.filter((p) => p.novo && p.imagem);
  // mistura as marcas (uma de cada por vez) para a vitrine nao sair so' com uma marca
  const baseNovidades = novos.length >= 4 ? novos : comFoto;
  const filas = new Map<string, typeof baseNovidades>();
  for (const p of baseNovidades) filas.set(p.marca, [...(filas.get(p.marca) ?? []), p]);
  const vitrineNovidades: typeof baseNovidades = [];
  for (let i = 0; vitrineNovidades.length < 10 && i < 10; i++) {
    for (const fila of filas.values()) if (fila[i] && vitrineNovidades.length < 10) vitrineNovidades.push(fila[i]);
  }
  const CATEGORIAS = [
    { rotulo: "Vestidos", tipo: "Vestido", busca: "vestido", genero: "Feminino" },
    { rotulo: "Blazers", tipo: "Blazer", busca: "blazer", genero: "Feminino" },
    { rotulo: "Blusas", tipo: "Blusa", busca: "blusa", genero: "Feminino" },
    { rotulo: "Calças", tipo: "Calça", busca: "calça", genero: "Feminino" },
    { rotulo: "Camisas", tipo: "Camisa", busca: "camisa", genero: "Masculino" },
    { rotulo: "Polos", tipo: "Polo", busca: "polo", genero: "Masculino" }
  ];
  const categorias = CATEGORIAS.map((c) => {
    const daCategoria = comFoto.filter((p) => tipoDoProduto(p.nome) === c.tipo && generoDaMarca(p.marca) === c.genero);
    const foto = (daCategoria.find((p) => p.destaque) ?? daCategoria[0])?.imagem;
    return foto ? { ...c, foto } : null;
  }).filter((c): c is { rotulo: string; tipo: string; busca: string; genero: string; foto: string } => !!c);
  const natal = natalAtivo();
  const reveillon = reveillonAtivo();
  // 20/12/2026 (Brunno): o Reveillon assume o banner principal ja', no lugar do Natal.
  // 23/12/2026 (Brunno aprovou): o prazo nao alcanca mais a virada - o banner vira Verao/ferias.
  // 24/12/2026 (Brunno aprovou): relampago de 60% assume o banner ate' 25/12 23h59 e sai sozinha.
  const pecasRelampago = await listarRelampago();
  // 31/12/2026 (Brunno aprovou): Virada Mozz, site inteiro pela metade do preco ate' 03/01 23h59.
  const fotoRelampago = pecasRelampago.length > 0 ? "/capa-nv.jpg" : undefined;
  // Banner proprio da Virada (components/HeroVirada.tsx). Vitrine: as pecas mais vistas dos ultimos
  // 14 dias (levantadas em 31/12), uma lista por posicao - se a primeira esgotar, entra a seguinte;
  // posicao sem nenhuma disponivel some sozinha.
  const viradaAtiva = campanhaSiteInteiroAtiva() && pecasRelampago.length > 0;
  const VITRINE_VIRADA: string[][] = [
    ["16706276567", "16706216612", "16708385475"], // Farm: Vestido Longo Manga Tapete de Flor, Longo Coqueiro Sereno, Longo Manga Floral Delicado
    ["16706194209", "16705996197", "16706318495"], // NV: Blazer Zoe, Camisa Seda Antonia, Blazer Esther
    ["16454980335", "16454782959", "16434349114"], // Reserva: Camiseta Careca, Polo Friso Unico, Polo Friso Duplo
    ["16722870729", "16714607384", "16710513934"], // Animale: Calca Jeans Cos Desconstruido, Vestido Decote Cruzado Tricot, Blusa Gola Alta Rendinhas
    // 31/12 15h45 (Brunno: "tenho muita suedine"): a Suedine Pima Classic na frente (R$ 398 no site da Foxton)
    ["16442954738", "16710108326", "16714545399"], // Foxton: Camiseta Suedine Pima Classic, Camisa ML Linho Lumiar, ML Linho Estival
    ["16705695892", "16705504126", "16739169970"] // Farm: Macaquinho Jardim de Azaleias, Maxi Kimono Coqueiro Sereno, Macacao Pantalona Luna
  ];
  const naVitrine = (id: string) =>
    pecasRelampago.find((p) => p.id === id && !!p.imagem && !!p.precoOriginal && p.preco < p.precoOriginal && p.temEstoque !== false);
  const vitrineVirada = viradaAtiva
    ? VITRINE_VIRADA.map((ids) => ids.map(naVitrine).find((p) => !!p)).filter((p): p is NonNullable<typeof p> => !!p)
    : [];
  const heroi: { sobre: string; titulo: string; apoio?: string; botao: string; href: string; foto: string; alt: string } = fotoRelampago
    ? { sobre: "Virada Mozz · Só até domingo, 23h59", titulo: "Tudo pela metade do preço", apoio: "Farm, NV, Animale e Foxton pela metade. Reserva com 60% off. No Pix ou no cartão.", botao: "Ver peças", href: "/relampago", foto: fotoRelampago, alt: "Peça da Virada Mozz" }
    : reveillon && fotoReveillon
    ? { sobre: "Frete grátis para todo o Brasil", titulo: "Farm, NV e Animale para as férias", botao: "Ver novidades", href: "/novidades", foto: fotoReveillon, alt: "Peça de verão na Mozz" }
    : natal
      ? { sobre: "Natal Mozz", titulo: "Presentes para quem você ama", botao: "Ver presentes", href: "/presentes", foto: "/capa-nv.jpg", alt: "Campanha NV na Mozz" }
      : { sobre: "Novidades", titulo: "O melhor de cinco marcas em um só lugar", botao: "Ver novidades", href: "/novidades", foto: "/capa-nv.jpg", alt: "Campanha NV na Mozz" };
  const ATALHOS = [
    ...(fotoRelampago ? [{ rotulo: "Sale", href: "/relampago", destaque: true }] : []),
    ...(natal ? [{ rotulo: "Natal", href: "/presentes", destaque: true }] : []),
    ...(reveillon ? [{ rotulo: "Réveillon", href: "/reveillon", destaque: true }] : []),
    { rotulo: "Novidades", href: "/novidades", destaque: false },
    { rotulo: "Feminino", href: "/feminino", destaque: false },
    { rotulo: "Masculino", href: "/masculino", destaque: false },
    { rotulo: "Joias", href: "/joias", destaque: false },
    { rotulo: "Marcas", href: "#marcas", destaque: false },
    { rotulo: "Outlet", href: "/outlet", destaque: false }
  ];
  const linkWhatsappLoja = `https://wa.me/5542988351888?text=${encodeURIComponent("Oi! Vim pelo site da Mozz e quero falar com a loja.")}`;

  return (
    <div>
      <EntradaMozz apoioRoupas={viradaAtiva ? "Sale de Virada até 60% off" : "Animale, NV, Farm, Reserva e Foxton"} />
      <FaixaBlackFriday />
      {temBlackNovember && (
        <Link
          href="/black-november"
          aria-label="Black November - ver ofertas"
          className="md:hidden relative block -mx-6 aspect-[16/15] bg-mozz-black overflow-hidden"
        >
          <Image
            src="/black-november-celular.jpg"
            alt="Black November MOZZ"
            fill
            priority
            sizes="100vw"
            quality={85}
            className="object-cover"
          />
        </Link>
      )}
      {/* atalhos por ocasiao logo abaixo do cabecalho */}
      <nav aria-label="Atalhos" className="md:hidden -mx-6 px-6 flex justify-between gap-2 overflow-x-auto whitespace-nowrap border-b border-black/10 py-3 text-[12.5px]">
        {ATALHOS.map((a) => (
          <Link key={a.rotulo} href={a.href} className={a.destaque ? "font-semibold text-[#7A5F24]" : ""}>
            {a.rotulo}
          </Link>
        ))}
      </nav>

      {/* banner principal: na Virada Mozz o banner proprio; fora dela, uma foto, um titulo, um botao */}
      {viradaAtiva ? (
        <HeroVirada pecas={vitrineVirada} />
      ) : (
      <section className="-mx-6 md:mx-0 md:mt-6 grid md:grid-cols-2 bg-mozz-black text-white">
        <div className="relative h-[540px] md:h-[620px]">
          <Image src={heroi.foto} alt={heroi.alt} fill priority sizes="(min-width: 768px) 50vw, 100vw" className="object-cover object-top" />
          <div className="md:hidden absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/75" />
          <div className="md:hidden absolute left-5 right-5 bottom-7 flex flex-col items-start gap-2.5">
            <p className="text-[12px] tracking-[0.3em] uppercase text-[#E3C98C]">{heroi.sobre}</p>
            <h1 className="font-serif text-[36px] leading-[1.1]">{heroi.titulo}</h1>
            <p className="text-[14px] text-white/90">{heroi.apoio ?? "Animale, NV, Farm, Reserva e Foxton em um só lugar"}</p>
            <Link href={heroi.href} className="mt-1.5 bg-white text-mozz-black text-[14px] font-semibold px-6 py-3.5">
              {heroi.botao}
            </Link>
          </div>
        </div>
        <div className="hidden md:flex flex-col items-start justify-center gap-4 px-14">
          <p className="text-[13px] tracking-[0.3em] uppercase text-[#E3C98C]">{heroi.sobre}</p>
          <p className="font-serif text-[52px] leading-[1.08]">{heroi.titulo}</p>
          <p className="text-[16px] text-white/85">{heroi.apoio ?? "Animale, NV, Farm, Reserva e Foxton em um só lugar"}</p>
          <Link href={heroi.href} className="mt-2 bg-white text-mozz-black text-[15px] font-semibold px-8 py-4">
            {heroi.botao}
          </Link>
        </div>
      </section>
      )}

      {/* para elas / para eles */}
      <section className="-mx-4 md:mx-0 mt-2 md:mt-6 grid grid-cols-2 gap-2 md:gap-6">
        {[
          { rotulo: "Para elas", href: "/feminino", foto: "/capa-animale.jpg" },
          { rotulo: "Para eles", href: "/masculino", foto: "/capa-foxton.jpg" }
        ].map((g) => (
          <Link key={g.href} href={g.href} className="relative block h-[250px] md:h-[520px] overflow-hidden">
            <Image src={g.foto} alt={g.rotulo} fill sizes="50vw" className="object-cover object-top" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-b from-transparent to-black/70 text-white font-serif text-[21px] md:text-[30px] px-3 md:px-6 pt-10 pb-3 md:pb-5">
              {g.rotulo}
            </span>
          </Link>
        ))}
      </section>

      {/* joias (01/01/2027, pedido do Brunno: no ar junto com as roupas) */}
      <section className="-mx-4 md:mx-0 mt-2 md:mt-6 grid grid-cols-2 bg-[#F5F2EA]">
        <div className="relative min-h-[250px] md:min-h-[420px]">
          <Image src="/joias/img/capa-joias.webp" alt="Colar de safiras e brilhantes no pescoço" fill sizes="50vw" className="object-cover object-bottom" />
        </div>
        <div className="flex flex-col items-start justify-center gap-2.5 px-4 md:px-14 py-7">
          <h2 className="font-serif text-[28px] md:text-[44px] leading-[1.1]">Joias</h2>
          <p className="text-[14px] md:text-[16px] leading-relaxed text-[#4c4a45]">Ouro com brilhantes, esmeraldas e safiras</p>
          <Link href="/joias" className="mt-1 bg-mozz-black text-white text-[14px] font-semibold px-5 md:px-8 py-3.5">
            Ver joias
          </Link>
        </div>
      </section>

      {/* categorias com foto */}
      {categorias.length >= 3 && (
        <section className="mt-10 md:mt-16">
          <h2 className="font-serif text-2xl md:text-3xl text-center mb-5 md:mb-8">Compre por categoria</h2>
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2.5 md:gap-4">
            {categorias.map((c) => (
              <Link key={c.rotulo} href={`/produtos?busca=${encodeURIComponent(c.busca)}`} className="flex flex-col gap-2 text-center text-[13px] md:text-[14.5px]">
                <span className="relative block aspect-[3/4] overflow-hidden bg-stone-100">
                  <Image src={c.foto} alt={c.rotulo} fill sizes="(min-width: 768px) 16vw, 33vw" className={c.tipo === "Calça" ? "object-cover object-center" : "object-cover object-top"} />
                </span>
                {c.rotulo}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* uma vitrine so', de novidades */}
      {vitrineNovidades.length > 0 && (
        <section className="mt-12 md:mt-16">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="font-serif text-2xl md:text-3xl">Novidades</h2>
            <Link href="/novidades" className="text-[13.5px] underline underline-offset-4">
              Ver todas
            </Link>
          </div>
          <div className="flex gap-3 md:gap-5 overflow-x-auto snap-x pb-2">
            {vitrineNovidades.map((p) => (
              <div key={p.id} className="flex-none w-[44%] md:w-[19%] snap-start">
                <ProductCard produto={p} mostrarCarrosselFoto={false} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* outlet */}
      {pecasOutlet.length > 0 && (
        <section className="-mx-4 md:mx-0 mt-10 md:mt-16 bg-mozz-black text-white px-6 md:px-14 py-10 md:py-14 flex flex-col items-start gap-2.5">
          <p className="text-[12px] tracking-[0.3em] uppercase text-[#E3C98C]">Outlet Mozz · {tituloOutlet}</p>
          <h2 className="font-serif text-[28px] md:text-[40px] leading-[1.15]">Peças selecionadas com desconto</h2>
          <Link href="/outlet" className="mt-2 border border-white text-[14px] font-semibold px-6 py-3.5">
            Ver outlet
          </Link>
        </section>
      )}

      <div id="marcas" className="mt-10 scroll-mt-24">
        <SecaoMarcas />
      </div>

      {/* loja fisica: confianca para quem chega sem conhecer a Mozz */}
      <section className="mt-6 md:mt-10 grid md:grid-cols-2 gap-4 md:gap-10 md:items-center">
        <div className="relative aspect-[16/9] overflow-hidden">
          <Image src="/loja/fachada.jpg" alt="Fachada da loja Mozz em Reserva-PR" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
        </div>
        <div className="flex flex-col items-start gap-3">
          <h2 className="font-serif text-2xl md:text-3xl">Uma loja de verdade, em Reserva-PR</h2>
          <p className="text-[14.5px] leading-relaxed text-mozz-gray">
            Você compra de uma boutique com endereço, vitrine e vendedoras. Primeira troca grátis e atendimento direto pelo WhatsApp.
          </p>
          <a href={linkWhatsappLoja} target="_blank" rel="noopener noreferrer" className="border border-mozz-black text-[14px] font-semibold px-5 py-3.5">
            Falar com a loja no WhatsApp
          </a>
        </div>
      </section>

      <BlocoAvaliacoes className="mt-10 mx-auto" />

      {/* 31/12/2026 (Brunno): tirado o bloco "Ganhe 15% na primeira compra" (components/CadastroCupom.tsx) */}
    </div>
  );
}
