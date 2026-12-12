"use client";

import { lerOrigemVisita } from "@/lib/origemVisita";

// 12/12/2026 (Brunno): contagem propria de visitas. Guarda um codigo aleatorio do aparelho (sem
// nome, e-mail, CPF ou telefone), a pagina, de onde veio e o tipo de aparelho. Vai pro banco
// (tabela visitas_site) e aparece em /admin/trafego. Nunca quebra a loja: qualquer erro e' ignorado.
export type TipoVisita = "pagina" | "ver_peca" | "sacola" | "checkout" | "compra" | "whatsapp";

function codigo(armazem: Storage, chave: string): string {
  let valor = armazem.getItem(chave);
  if (!valor) {
    valor = (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/-/g, "").slice(0, 24);
    armazem.setItem(chave, valor);
  }
  return valor;
}

export function registrarVisita(tipo: TipoVisita, produto?: string): void {
  try {
    if (typeof window === "undefined") return;
    const caminho = window.location.pathname;
    if (caminho.startsWith("/admin")) return;
    const corpo = JSON.stringify({
      visitante: codigo(localStorage, "mozz_vid"),
      sessao: codigo(sessionStorage, "mozz_sid"),
      tipo,
      caminho,
      origem: lerOrigemVisita() ?? null,
      dispositivo: window.matchMedia("(max-width: 767px)").matches ? "celular" : "computador",
      produto: produto ? produto.slice(0, 120) : null
    });
    const blob = new Blob([corpo], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/trafego", blob)) {
      void fetch("/api/trafego", { method: "POST", body: corpo, headers: { "Content-Type": "application/json" }, keepalive: true });
    }
  } catch {
    /* sem armazenamento ou rede: segue sem registrar */
  }
}
