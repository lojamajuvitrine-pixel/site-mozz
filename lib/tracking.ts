"use client";

import { registrarVisita } from "@/lib/trafego";

// Eventos de ecommerce pro Meta Pixel e Google Analytics - sem isso, o pixel so' sabe que
// alguem visitou o site (PageView), mas nao sabe quem colocou peca na sacola, quem chegou
// perto de comprar ou quem comprou de fato. Sao esses 4 eventos (ViewContent, AddToCart,
// InitiateCheckout, Purchase) que permitem: reengajar quem viu uma peca ou abandonou o
// carrinho com anuncio, otimizar campanha pra gente parecida com quem realmente compra (nao
// so' quem clica), e medir o retorno de cada campanha (ROAS) direito.
//
// window.fbq/gtag so' existem se o Pixel/GA estiverem configurados (ver NEXT_PUBLIC_META_
// PIXEL_ID/NEXT_PUBLIC_GA_ID em app/layout.tsx) - por isso todo disparo aqui usa "?." e
// funciona sem quebrar mesmo antes desses IDs existirem (so' nao manda nada).
//
// Limitacao conhecida: o valor do evento de Purchase usa o subtotal do carrinho no momento
// em que o cliente chega na pagina de sucesso (nao inclui frete, e desconto de cupom so'
// entra se ainda estiver no localStorage) - pra numero exato por pedido, precisaria de
// rastreamento server-side (Conversions API) puxando o valor real do webhook do Mercado
// Pago, o que fica pra depois.
declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
  }
}

export type ItemRastreado = {
  id: string;
  nome: string;
  marca: string;
  preco: number;
  quantidade: number;
};

function itensParaGA(itens: ItemRastreado[]) {
  return itens.map((i) => ({
    item_id: i.id,
    item_name: i.nome,
    item_brand: i.marca,
    price: i.preco,
    quantity: i.quantidade
  }));
}

// Disparado ao ABRIR a pagina de um produto (ver SeletorProduto.tsx) - e' o primeiro passo
// do funil, o que faltava pra completar ViewContent -> AddToCart -> InitiateCheckout ->
// Purchase. Sem isso, o Pixel nao consegue montar publico de remarketing de "quem viu peca
// X mas nao comprou", nem otimizar campanha por quem tem intencao real de compra.
export function rastrearVisualizarProduto(item: ItemRastreado) {
  registrarVisita("ver_peca", item.nome);
  window.fbq?.("track", "ViewContent", {
    content_ids: [item.id],
    content_name: item.nome,
    // 20/12/2026 (Brunno aprovou): o id aqui e' o do produto, que no catalogo da Meta e' o
    // item_group_id - "product_group" faz o remarketing de catalogo achar a peca certa.
    content_type: "product_group",
    value: item.preco,
    currency: "BRL"
  });
  window.gtag?.("event", "view_item", {
    currency: "BRL",
    value: item.preco,
    items: itensParaGA([item])
  });
}

// Ids (peca+cor+tamanho) que ja' dispararam AddToCart nesta visita - tocar varias vezes no mesmo
// item soma a quantidade na sacola normalmente, mas manda UM evento so' pro Meta/GA (17/10/2026:
// 189 "adicionar ao carrinho" no Meta com quase nenhum carrinho aberto - toque repetido inflava).
// Zera ao recarregar a pagina (e' por visita, de proposito).
const jaRastreadosNoCarrinho = new Set<string>();

export function rastrearAdicionarAoCarrinho(item: ItemRastreado) {
  registrarVisita("sacola", item.nome);
  if (jaRastreadosNoCarrinho.has(item.id)) return;
  jaRastreadosNoCarrinho.add(item.id);
  const valor = item.preco * item.quantidade;
  window.fbq?.("track", "AddToCart", {
    content_ids: [item.id],
    content_name: item.nome,
    content_type: "product",
    value: valor,
    currency: "BRL"
  });
  window.gtag?.("event", "add_to_cart", {
    currency: "BRL",
    value: valor,
    items: itensParaGA([item])
  });
}

export function rastrearIniciarCheckout(itens: ItemRastreado[]) {
  registrarVisita("checkout");
  const valor = itens.reduce((soma, i) => soma + i.preco * i.quantidade, 0);
  window.fbq?.("track", "InitiateCheckout", {
    content_ids: itens.map((i) => i.id),
    contents: itens.map((i) => ({ id: i.id, quantity: i.quantidade })),
    value: valor,
    currency: "BRL",
    num_items: itens.reduce((soma, i) => soma + i.quantidade, 0)
  });
  window.gtag?.("event", "begin_checkout", {
    currency: "BRL",
    value: valor,
    items: itensParaGA(itens)
  });
}

export function rastrearCompra(pedidoId: string, itens: ItemRastreado[]) {
  registrarVisita("compra");
  const valor = itens.reduce((soma, i) => soma + i.preco * i.quantidade, 0);
  window.fbq?.("track", "Purchase", {
    content_ids: itens.map((i) => i.id),
    contents: itens.map((i) => ({ id: i.id, quantity: i.quantidade })),
    value: valor,
    currency: "BRL"
  }, { eventID: pedidoId }); // mesmo event_id da API de Conversoes (lib/metaCapi.ts) - sem duplicar
  // A compra no Google Analytics (evento "purchase") NAO sai mais daqui desde 07/11/2026: quem
  // manda agora e' o servidor, quando o Mercado Pago aprova o pagamento (lib/ga4.ts) - com o valor
  // real e contando tambem o Pix pago depois, com a pagina fechada. Mandar dos dois lugares
  // contaria a mesma venda duas vezes com valores diferentes.
  // Conversao de compra do Google Ads - so' dispara se as duas variaveis estiverem na Vercel
  const gadsId = process.env.NEXT_PUBLIC_GADS_ID;
  const gadsLabel = process.env.NEXT_PUBLIC_GADS_PURCHASE_LABEL;
  if (gadsId && gadsLabel) {
    window.gtag?.("event", "conversion", {
      send_to: `${gadsId}/${gadsLabel}`,
      value: valor,
      currency: "BRL",
      transaction_id: pedidoId
    });
  }
}

// Codigos do visitante no Google Analytics (cookies "_ga" e "_ga_<ID>") - vao junto com o pedido
// pro servidor conseguir avisar o Analytics da compra quando o Mercado Pago aprovar o pagamento,
// mesmo com a pagina fechada (Pix pago depois) - ver lib/ga4.ts. Sem os cookies (bloqueador,
// cookie recusado), devolve undefined e a compra entra no Analytics sem ligar a um anuncio.
// Cadastro do acesso antecipado da Black Friday (22/11/2026) - evento "Lead" pro Meta otimizar
// campanhas de cadastro, e "generate_lead" pro Google Analytics.
export function rastrearCadastro(origem: string) {
  window.fbq?.("track", "Lead", { content_name: origem });
  window.gtag?.("event", "generate_lead", { lead_source: origem });
}

export function lerIdsGoogleAnalytics(): { gaClientId?: string; gaSessionId?: string } | undefined {
  if (typeof document === "undefined") return undefined;
  const cookies = new Map<string, string>();
  for (const parte of document.cookie.split(";")) {
    const posicao = parte.indexOf("=");
    if (posicao <= 0) continue;
    try {
      cookies.set(parte.slice(0, posicao).trim(), decodeURIComponent(parte.slice(posicao + 1).trim()));
    } catch {
      // cookie com caractere estranho - ignora
    }
  }

  // _ga = "GA1.1.1234567890.1700000000" -> codigo do visitante = "1234567890.1700000000"
  const partesGa = (cookies.get("_ga") ?? "").split(".");
  const gaClientId =
    partesGa.length >= 4 ? `${partesGa[partesGa.length - 2]}.${partesGa[partesGa.length - 1]}` : undefined;
  if (!gaClientId || !/^\d+\.\d+$/.test(gaClientId)) return undefined;

  // _ga_<ID> = "GS1.1.1700000000.3...." (formato antigo) ou "GS2.1.s1700000000$o3$..." (novo)
  const idMedicao = (process.env.NEXT_PUBLIC_GA_ID ?? "").replace(/^G-/, "");
  const sessao = idMedicao ? cookies.get(`_ga_${idMedicao}`) : undefined;
  let gaSessionId: string | undefined;
  if (sessao) {
    const formatoNovo = sessao.match(/\.s(\d+)/);
    gaSessionId = formatoNovo ? formatoNovo[1] : sessao.split(".")[2];
    if (!gaSessionId || !/^\d+$/.test(gaSessionId)) gaSessionId = undefined;
  }
  return { gaClientId, gaSessionId };
}

// Clique em qualquer link de conversa no WhatsApp da loja (wa.me / api.whatsapp.com) - e' o
// principal jeito que a cliente da regiao entra em contato. Vira conversao no Google Ads
// (importada do GA4 como "contato_whatsapp") e evento "Contact" no Pixel da Meta. Disparado
// pelo components/RastreioWhatsapp.tsx, que escuta cliques no site inteiro.
export function rastrearContatoWhatsapp(origem: string) {
  registrarVisita("whatsapp");
  window.fbq?.("track", "Contact", { content_name: origem });
  window.gtag?.("event", "contato_whatsapp", { pagina_origem: origem });
}

// Clique no convite do Grupo VIP (chat.whatsapp.com) - sinal de interesse, mas nao e'
// pedido de atendimento, entao fica como evento separado (nao conversao).
export function rastrearEntrarGrupoVip(origem: string) {
  window.gtag?.("event", "entrar_grupo_vip", { pagina_origem: origem });
}
