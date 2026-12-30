// Foto quadrada para o anuncio de catalogo do Meta (30/12/2026, pedido do Brunno: "certifique-se
// que as pecas nao ficarao cortadas"). O carrossel do Meta mostra cada peca num quadrado e corta
// pelo meio a foto que nao e' quadrada; 645 das 649 fotos de capa do site sao em pe' (2:3), entao
// o corte tirava cabeca e barra da peca. Aqui a foto inteira entra no quadrado, sem cortar nada,
// e as laterais sao preenchidas com a propria foto bem desfocada (em fundo de estudio vira a cor
// do fundo). Modulo usado so' pela rota /api/foto-quadrada - nao importar em pagina.
import sharp from "sharp";

export type MedidasDaFoto = { largura: number; altura: number };

export async function medidasDaFoto(original: Buffer): Promise<MedidasDaFoto> {
  const meta = await sharp(original).rotate().metadata();
  const girada = (meta.orientation ?? 1) >= 5;
  const largura = (girada ? meta.height : meta.width) ?? 0;
  const altura = (girada ? meta.width : meta.height) ?? 0;
  if (!(largura > 0) || !(altura > 0)) throw new Error("foto sem medida");
  return { largura, altura };
}

export async function fotoQuadrada(original: Buffer, lado = 1080): Promise<Buffer> {
  await medidasDaFoto(original);
  const inteira = await sharp(original).rotate().resize(lado, lado, { fit: "inside" }).toBuffer();
  // fundo: a mesma foto cobrindo o quadrado, reduzida e desfocada (rapido e sem detalhe nenhum)
  // e com pouca cor, para objeto colorido na beira da foto nao virar uma faixa chamativa
  const pequeno = await sharp(original).rotate().resize(48, 48, { fit: "cover" }).blur(6).toBuffer();
  const fundo = await sharp(pequeno)
    .resize(lado, lado, { fit: "fill", kernel: "cubic" })
    .blur(12)
    .modulate({ saturation: 0.3, brightness: 1.05 })
    .toBuffer();
  return sharp(fundo)
    .composite([{ input: inteira, gravity: "centre" }])
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
}
