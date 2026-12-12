"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { registrarVisita } from "@/lib/trafego";

// Conta cada pagina aberta (inclui troca de pagina sem recarregar). Nao mostra nada na tela.
export default function RastreioVisitas() {
  const caminho = usePathname();
  useEffect(() => {
    registrarVisita("pagina");
  }, [caminho]);
  return null;
}
