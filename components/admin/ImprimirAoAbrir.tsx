"use client";

import { useEffect } from "react";

// Abre a janela de impressao sozinho quando a pagina de etiquetas carrega (06/12/2026).
export default function ImprimirAoAbrir() {
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        window.print();
      } catch {
        /* sem impressao */
      }
    }, 600);
    return () => clearTimeout(t);
  }, []);
  return null;
}
