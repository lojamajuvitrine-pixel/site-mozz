import type { Metadata } from "next";
import BannerHero, { type BannerItem } from "@/components/BannerHero";
import BannerGenero, { type BannerGeneroItem } from "@/components/BannerGenero";
import PorQueComprar from "@/components/PorQueComprar";
import FaixaBeneficios from "@/components/FaixaBeneficios";
import SecaoMarcas from "@/components/SecaoMarcas";
import VitrineDeMarca from "@/components/VitrineDeMarca";
import Image from "next/image";
import Link from "next/link";
import { listarOutlet, listarPorMarca, produtosComFoto } from "@/lib/produtos";
import { avisoNatal, blackNovemberAtiva, natalAtivo, PROMO_FOXTON_PERCENTUAL_MAIOR, promoFoxtonAtiva } from "@/lib/campanha";
import FaixaBlackFriday from "@/components/FaixaBlackFriday";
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
    bannerPromoFoxton,
    (pecasOutlet.length > 0 || previa) && fotoOutlet
      ? {
          imagem: fotoOutlet,
          marca: "Outlet",
          label: "Outlet Mozz",
          href: "/outlet",
          titulo: tituloOutlet,
          subtitulo: "Últimas peças das coleções anteriores",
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

  return (
    <div>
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
      {bannersCampanha.length > 0 && (
        <div className="md:hidden">
          <BannerHero banners={bannersCampanha} />
        </div>
      )}
      <BannerGenero banners={bannersGenero} />
      {/* carrossel so' no desktop - no celular os dois banners acima ocupam o lugar dele */}
      <div className="hidden md:block">
        <BannerHero banners={bannersCarrossel} />
      </div>
      <PorQueComprar />
      {/* faixa de parcelamento/troca/frete/compra segura: saiu do topo de todas as paginas e ficou so aqui */}
      <div className="-mx-6">
        <FaixaBeneficios />
      </div>

      <SecaoMarcas />

      <VitrineDeMarca
        marca="Animale"
        slug="animale"
        categoria="Animale"
        headline="Elegância que atravessa estações"
        descricao="Alfaiataria e tecidos nobres pra quem não abre mão de sofisticação no dia a dia."
        produtos={destaquesAnimale}
        fotoCapa="/capa-animale.jpg"
        corDestaque="#b29ea3"
      />
      <VitrineDeMarca
        marca="NV"
        slug="nv"
        categoria="NV"
        headline="Conforto com design autoral"
        descricao="Modelagens exclusivas e tecidos selecionados, pensados pra acompanhar a rotina real da mulher."
        produtos={destaquesNV}
        fotoCapa="/capa-nv.jpg"
        corDestaque="#86583a"
      />
      <VitrineDeMarca
        marca="Reserva"
        slug="reserva"
        categoria="Reserva"
        headline="Essenciais com atitude"
        descricao="Camisetas, jaquetas e calças que resolvem o guarda-roupa masculino sem esforço."
        produtos={destaquesReserva}
        fotoCapa="/capa-reserva.jpg"
        corDestaque="#64492e"
      />
      <VitrineDeMarca
        marca="Foxton"
        slug="foxton"
        categoria="Foxton"
        headline="Básicos premium, sem enrolação"
        descricao="Algodão Pima e cortes atuais pra um visual limpo em qualquer ocasião."
        produtos={destaquesFoxton}
        fotoCapa="/capa-foxton.jpg"
        corDestaque="#4aa8ce"
      />
      {/* Farm ainda nao tem foto de campanha propria (nenhuma em public/, so' fotos de peca
          individual vindas do Bling) - sem passar fotoCapa, VitrineDeMarca cai sozinha no
          fallback de usar a foto do primeiro produto da lista (ver componente). Troca por
          "/capa-farm.jpg" se um dia existir uma foto de campanha de verdade da marca. */}
      <VitrineDeMarca
        marca="Farm"
        slug="farm"
        categoria="Farm"
        headline="Estampas que contam histórias"
        descricao="Peças com estampas autorais e muita cor pra um verão com personalidade, sem abrir mão do conforto."
        produtos={destaquesFarm}
        corDestaque="#6f8f52"
      />
    </div>
  );
}
