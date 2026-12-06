import { temAcessoVipBlackFriday } from "@/lib/blackFridayVip";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ContagemRegressiva from "@/components/black-friday/ContagemRegressiva";
import FormCadastroBlack from "@/components/black-friday/FormCadastroBlack";
import EntrarComEmailBlack from "@/components/black-friday/EntrarComEmailBlack";
import { listarBlackFriday, generoDaMarca, type Produto } from "@/lib/produtos";
import AbasGeneroBlack from "@/components/black-friday/AbasGeneroBlack";
import {
  BLACK_FRIDAY_ABERTURA,
  BLACK_FRIDAY_FIM,
  CODIGO_ACESSO_ANTECIPADO,
  blackFridayAberta,
  blackFridayEncerrada,
  precosBlackFridayAtivos
} from "@/lib/blackFriday";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/admin";
import { SITE_URL as siteUrl } from "@/lib/site";

// Pagina da Black Friday Mozz (textos e regras aprovados pelo Brunno em 20/11/2026) - ver as
// datas em lib/blackFriday.ts. Antes de abrir: contagem regressiva + cadastro. O admin ve a
// vitrine completa a qualquer momento (previa), pra ir montando as ofertas.
export const metadata: Metadata = {
  title: "Black Friday",
  description: "Black Friday Mozz: Farm, NV, Reserva, Animale e Foxton de 27 a 30/11. Cadastre-se e compre antes de todo mundo.",
  alternates: { canonical: `${siteUrl}/black-friday` }
};

export const dynamic = "force-dynamic";

const OURO = "#C9A24B";

function percentualDesconto(produto: Produto): number {
  if (!produto.precoOriginal || produto.precoOriginal <= produto.preco) return 0;
  return Math.round((1 - produto.preco / produto.precoOriginal) * 100);
}

async function usuarioEhAdmin(): Promise<boolean> {
  try {
    const supabase = createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();
    return await ehAdmin(user?.email, "campanhas");
  } catch {
    return false;
  }
}

export default async function PaginaBlackFriday({ searchParams }: { searchParams?: { acesso?: string } }) {
  if (blackFridayEncerrada()) redirect("/outlet");

  const admin = await usuarioEhAdmin();
  const aberta = blackFridayAberta();
  // quem ja' abriu o link uma vez (cookie) continua entrando mesmo voltando sem o ?acesso
  const acessoAntecipado =
    (searchParams?.acesso === CODIGO_ACESSO_ANTECIPADO || temAcessoVipBlackFriday()) && precosBlackFridayAtivos();
  const mostrarVitrine = aberta || acessoAntecipado || admin;
  const previa = admin && !aberta && !acessoAntecipado;

  if (!mostrarVitrine) {
    // 26/11/2026 (Brunno): das 21h ate' a abertura, quem ja' se cadastrou entra pelo e-mail.
    const janelaVip = precosBlackFridayAtivos();
    return (
      <section className="-mx-4 sm:mx-0 bg-black px-6 py-12 sm:rounded-lg">
        <div className="mx-auto max-w-md text-center">
          <p className="text-4xl font-semibold" style={{ color: OURO, letterSpacing: "0.35em", paddingLeft: "0.35em" }}>
            MOZZ
          </p>
          <p className="mt-4 text-3xl sm:text-4xl font-extrabold tracking-tight text-white">BLACK FRIDAY</p>

          <div className="mt-8">
            <ContagemRegressiva alvo={BLACK_FRIDAY_ABERTURA} />
          </div>

          {janelaVip ? (
            <>
              <h1 className="mt-8 text-xl font-medium leading-snug text-white">O acesso antecipado está aberto</h1>
              <p className="mt-3 text-[15px] leading-relaxed text-white/80">
                Só para quem está cadastrado, até a meia-noite. Digite o e-mail do seu cadastro para entrar.
              </p>
              <div className="mt-7">
                <EntrarComEmailBlack />
              </div>
              <p className="mt-10 text-[15px] font-medium text-white">Ainda não se cadastrou?</p>
              <p className="mt-1 text-[14px] text-white/70">Cadastre-se agora e entre na hora.</p>
              <div className="mt-5">
                <FormCadastroBlack />
              </div>
            </>
          ) : (
            <>
              <h1 className="mt-8 text-xl font-medium leading-snug text-white">As melhores ofertas do ano estão chegando</h1>
              <p className="mt-3 text-[15px] leading-relaxed text-white/80">
                Farm, NV, Reserva, Animale e Foxton com descontos que só acontecem uma vez por ano. Cadastre-se e receba
                acesso antecipado: você compra antes de todo mundo, com a grade completa.
              </p>
              <div className="mt-7">
                <FormCadastroBlack />
              </div>
            </>
          )}

          <p className="mt-6 text-xs text-white/50">Black Friday Mozz: de 27 a 30/11, enquanto durarem os estoques.</p>
        </div>
      </section>
    );
  }

  const produtos = (await listarBlackFriday()).sort((a, b) => percentualDesconto(b) - percentualDesconto(a));
  const maiorDesconto = produtos.reduce((maior, p) => Math.max(maior, percentualDesconto(p)), 0);

  return (
    <section className="py-6">
      {previa && (
        <div className="mb-4 rounded-md bg-yellow-300 px-4 py-3 text-[14px] text-black">
          <strong>PRÉVIA</strong> - só você está vendo. Acesso antecipado em 26/11 às 21h e abertura para todos em
          27/11 à 00h00. Monte as ofertas em{" "}
          <a href="/admin/black-friday" className="underline">
            /admin/black-friday
          </a>
          .
        </div>
      )}

      <div className="-mx-4 sm:mx-0 mb-6 bg-black px-6 py-8 text-center sm:rounded-lg">
        <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">BLACK FRIDAY</p>
        {maiorDesconto > 0 && (
          <div className="mx-auto mt-3 inline-block bg-white px-4 py-1">
            <p className="text-xl font-extrabold text-black">ATÉ {maiorDesconto}% OFF</p>
          </div>
        )}
        <p className="mt-4 text-[14px] uppercase tracking-[0.2em]" style={{ color: OURO }}>
          {aberta ? "termina em" : acessoAntecipado ? "Acesso antecipado · abre para todos em" : "começa em"}{" "}
          <span className="text-white">
            {aberta ? (
              <ContagemRegressiva alvo={BLACK_FRIDAY_FIM} compacta recarregarAoFim={false} />
            ) : (
              <ContagemRegressiva alvo={BLACK_FRIDAY_ABERTURA} compacta />
            )}
          </span>
        </p>
      </div>

      {produtos.length > 0 ? (
        <AbasGeneroBlack
          feminino={produtos.filter((p) => generoDaMarca(p.marca) === "Feminino")}
          masculino={produtos.filter((p) => generoDaMarca(p.marca) === "Masculino")}
        />
      ) : (
        <p className="py-10 text-center text-mozz-gray">
          {previa ? "Nenhuma peça marcada ainda. Marque as peças em /admin/black-friday." : "As ofertas aparecem aqui em instantes."}
        </p>
      )}
    </section>
  );
}
