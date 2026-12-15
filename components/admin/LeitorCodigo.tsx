"use client";

import { useEffect, useRef, useState } from "react";

// Leitor de codigo de barras/QR pela camera do celular (06/12/2026) + campo para digitar ou
// para leitor USB/Bluetooth (que "digita" o codigo e da' Enter). Ignora a mesma leitura repetida
// por 2,5 s, porque a camera le o mesmo codigo varias vezes seguidas.
// 15/12/2026: a camera fica ligada a leitura toda. Antes ela desligava e religava a cada peca lida
// (enquanto o painel conferia a peca), e em varios celulares nao voltava - por isso pedido com 2+
// pecas travava depois da primeira. Agora, enquanto confere, so' ignora o que a camera ler.
export default function LeitorCodigo({ aoLer, ativo }: { aoLer: (codigo: string) => void; ativo: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const ultimo = useRef<{ codigo: string; quando: number }>({ codigo: "", quando: 0 });
  const [camera, setCamera] = useState(false);
  const [erroCamera, setErroCamera] = useState<string | null>(null);
  const [digitado, setDigitado] = useState("");
  const aoLerRef = useRef(aoLer);
  aoLerRef.current = aoLer;
  const ativoRef = useRef(ativo);
  ativoRef.current = ativo;

  function entregar(codigo: string) {
    const limpo = codigo.trim();
    if (!limpo || !ativoRef.current) return;
    const agora = Date.now();
    if (limpo === ultimo.current.codigo && agora - ultimo.current.quando < 2500) return;
    ultimo.current = { codigo: limpo, quando: agora };
    aoLerRef.current(limpo);
  }

  useEffect(() => {
    if (!camera || !videoRef.current) return;
    let parar: (() => void) | null = null;
    let cancelado = false;
    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const leitor = new BrowserMultiFormatReader();
        const controles = await leitor.decodeFromConstraints(
          { video: { facingMode: "environment" } },
          videoRef.current!,
          (resultado) => {
            if (resultado) entregar(resultado.getText());
          }
        );
        if (cancelado) controles.stop();
        else parar = () => controles.stop();
      } catch {
        setErroCamera("Não consegui abrir a câmera. Libere a câmera para o site ou digite o código.");
        setCamera(false);
      }
    })();
    return () => {
      cancelado = true;
      parar?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  return (
    <div className="flex flex-col gap-2">
      {camera ? (
        <div className="relative bg-black">
          <video ref={videoRef} className="h-48 w-full object-cover" muted playsInline />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-red-500" />
          <button type="button" onClick={() => setCamera(false)} className="absolute right-2 top-2 bg-white/90 px-2 py-1 text-xs font-semibold">
            Fechar câmera
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={!ativo}
          onClick={() => {
            setErroCamera(null);
            setCamera(true);
          }}
          className="min-h-12 bg-mozz-black px-4 text-sm font-semibold text-white disabled:opacity-40"
        >
          Abrir câmera para ler o código
        </button>
      )}
      {erroCamera && <p className="text-sm text-red-800">{erroCamera}</p>}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          entregar(digitado);
          setDigitado("");
        }}
      >
        <label htmlFor="codigo-digitado" className="sr-only">
          Código da peça ou da etiqueta
        </label>
        <input
          id="codigo-digitado"
          value={digitado}
          onChange={(e) => setDigitado(e.target.value)}
          disabled={!ativo}
          placeholder="Ou digite o código"
          inputMode="text"
          autoComplete="off"
          className="min-h-11 flex-1 border border-stone-300 px-3 text-sm"
        />
        <button type="submit" disabled={!ativo} className="min-h-11 border border-mozz-black px-4 text-sm font-semibold disabled:opacity-40">
          OK
        </button>
      </form>
    </div>
  );
}
