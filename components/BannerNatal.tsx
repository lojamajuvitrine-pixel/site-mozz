import Image from "next/image";
import Link from "next/link";

// Banner de Natal (03/12/2026, pedido do Brunno: "mais Natal"). Verde-escuro com dourado, enfeites
// pendurados, brilho dourado de fundo e, no computador, 3 fotos de pecas em molduras de arco.
// Usado dentro do carrossel (components/BannerHero.tsx) quando o banner tem tema "natal".
const OURO = "#C9A24B";
const VERMELHO = "#9E1B24";

// x = posicao em % da largura; fio = comprimento do fio em px; raio da bola em px
const ENFEITES: { x: number; fio: number; raio: number; cor: string; soDesktop?: boolean; soCelular?: boolean }[] = [
  { x: 4, fio: 46, raio: 11, cor: OURO },
  { x: 7, fio: 92, raio: 15, cor: VERMELHO, soDesktop: true },
  { x: 14, fio: 30, raio: 8, cor: OURO, soDesktop: true },
  { x: 20, fio: 64, raio: 10, cor: VERMELHO, soDesktop: true },
  { x: 80, fio: 58, raio: 10, cor: VERMELHO, soDesktop: true },
  { x: 86, fio: 28, raio: 8, cor: OURO, soDesktop: true },
  { x: 91, fio: 88, raio: 14, cor: OURO, soDesktop: true },
  { x: 96, fio: 40, raio: 10, cor: VERMELHO },
  // celular: enfeites curtos nos cantos, longe do titulo
  { x: 12, fio: 18, raio: 8, cor: VERMELHO, soCelular: true },
  { x: 86, fio: 16, raio: 8, cor: OURO, soCelular: true }
];

const ESTRELAS: { x: number; y: number; tamanho: number }[] = [
  { x: 26, y: 18, tamanho: 14 },
  { x: 33, y: 70, tamanho: 10 },
  { x: 68, y: 22, tamanho: 12 },
  { x: 74, y: 78, tamanho: 9 },
  { x: 50, y: 10, tamanho: 9 },
  { x: 40, y: 88, tamanho: 11 }
];

export function FundoNatal({ fotos }: { fotos: string[] }) {
  return (
    <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 40%, #155440 0%, #0D3A2C 55%, #082519 100%)" }}>
      {/* brilho dourado bem sutil */}
      <div
        className="absolute inset-0 opacity-[0.22]"
        style={{ backgroundImage: `radial-gradient(${OURO} 1px, transparent 1.6px)`, backgroundSize: "28px 28px" }}
      />
      {/* fio dourado no topo, de onde pendem os enfeites */}
      <div className="absolute top-0 left-0 right-0 h-px" style={{ backgroundColor: OURO, opacity: 0.6 }} />
      {ENFEITES.map((e, i) => (
        <div
          key={i}
          className={`absolute top-0 flex-col items-center ${e.soDesktop ? "hidden md:flex" : e.soCelular ? "flex md:hidden" : "flex"}`}
          style={{ left: `${e.x}%` }}
          aria-hidden
        >
          <div className="w-px" style={{ height: e.fio, backgroundColor: OURO, opacity: 0.8 }} />
          <div className="w-[6px] h-[5px] rounded-[1px]" style={{ backgroundColor: OURO }} />
          <div
            className="rounded-full"
            style={{
              width: e.raio * 2,
              height: e.raio * 2,
              background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.65) 0%, ${e.cor} 38%, ${e.cor} 70%, rgba(0,0,0,0.35) 100%)`,
              boxShadow: "0 2px 6px rgba(0,0,0,0.35)"
            }}
          />
        </div>
      ))}
      {ESTRELAS.map((s, i) => (
        <span
          key={i}
          className="absolute leading-none select-none"
          style={{ left: `${s.x}%`, top: `${s.y}%`, fontSize: s.tamanho, color: OURO, opacity: 0.75 }}
          aria-hidden
        >
          ✦
        </span>
      ))}
      {/* fotos em molduras de arco, so' no computador (lado direito) */}
      {fotos.length > 0 && (
        <div className="hidden md:flex absolute right-[11%] top-[14%] bottom-[12%] items-end gap-4">
          {fotos.slice(0, 3).map((foto, i) => (
            <div
              key={foto}
              className="relative w-[150px] lg:w-[170px] rounded-t-full overflow-hidden bg-white"
              style={{ height: i === 1 ? "100%" : "84%", border: `2px solid ${OURO}` }}
            >
              <Image src={foto} alt="" fill sizes="170px" className="object-cover object-top" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function TextoNatal({
  href,
  label,
  titulo,
  subtitulo,
  botao,
  aviso,
  comFotos
}: {
  href: string;
  label: string;
  titulo: string;
  subtitulo?: string;
  botao: string;
  aviso?: string;
  comFotos: boolean;
}) {
  return (
    <div
      className={`absolute inset-0 flex flex-col items-center justify-end text-center pb-14 px-6 ${
        comFotos ? "md:items-start md:text-left md:justify-center md:pb-0 md:pl-[12%] md:pr-[48%]" : "md:justify-center md:pb-0"
      }`}
    >
      <p className="text-[12.5px] uppercase mb-3" style={{ color: OURO, letterSpacing: "0.35em" }}>
        {label}
      </p>
      <p className="font-serif text-white text-[40px] md:text-[54px] leading-[1.05]" style={{ textWrap: "balance" }}>
        {titulo}
      </p>
      {subtitulo && <p className="text-[14px] text-white/75 mt-3">{subtitulo}</p>}
      <Link
        href={href}
        className="inline-block mt-6 px-8 py-3 text-[12.5px] font-semibold uppercase text-[#0D3A2C] hover:opacity-90 transition-opacity"
        style={{ backgroundColor: OURO, letterSpacing: "0.2em" }}
      >
        {botao}
      </Link>
      {aviso && <p className="text-[12.5px] text-white/70 mt-4">{aviso}</p>}
    </div>
  );
}
