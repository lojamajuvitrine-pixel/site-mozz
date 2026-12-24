// Textos e ficha dos relogios Huawei (24/12/2026). Fonte: paginas de especificacoes da Huawei
// Brasil. O Bling so' tem nome, preco e saldo destes produtos.
export const FICHA_RELOGIO: Record<string, { descricao: string; ficha: string[] }> = {
  "16736944562": {
    descricao:
      "Relógio inteligente leve, com tela AMOLED de 1,82 polegada, GPS e acompanhamento de treino, sono e batimentos. A bateria dura até 10 dias em uso moderado. Funciona com iPhone e Android.",
    ficha: [
      "Tela AMOLED de 1,82 polegada",
      "Caixa em liga de alumínio, cerca de 27 g sem a pulseira",
      "Bateria: até 10 dias em uso moderado e 7 dias em uso típico",
      "Resistência à água 5 ATM, para piscina e atividades rasas",
      "GPS integrado e Bluetooth",
      "Compatível com Android 9 ou superior e iOS 13 ou superior",
      "Pulseira de fluoroelastômero para pulsos de 13 a 21 cm",
      "Na caixa: relógio, base de carregamento com cabo e guia rápido"
    ]
  },
  "16737037501": {
    descricao:
      "Relógio inteligente com tela AMOLED de 1,92 polegada protegida por vidro de safira e moldura em liga de titânio. Tem GPS, acompanhamento de treino, sono e batimentos, e bateria de até 10 dias em uso moderado. Funciona com iPhone e Android.",
    ficha: [
      "Tela AMOLED de 1,92 polegada com vidro de safira",
      "Moldura em liga de titânio, cerca de 30 g sem a pulseira",
      "Bateria: até 10 dias em uso moderado e 7 dias em uso típico",
      "Resistência à água 5 ATM",
      "GPS integrado e Bluetooth",
      "Compatível com Android 9 ou superior e iOS 13 ou superior",
      "Pulseira de fluoroelastômero para pulsos de 13 a 21 cm",
      "Na caixa: relógio, base de carregamento com cabo e guia rápido"
    ]
  },
  "16737039490": {
    descricao:
      "Relógio inteligente preto para corrida, com tela AMOLED de 1,32 polegada, GPS de alta precisão e modo maratona. A bateria dura até 14 dias em uso moderado e 32 horas em treino ao ar livre. Vem com duas pulseiras. Funciona com iPhone e Android.",
    ficha: [
      "Cor: Preto Meia-Noite",
      "Tela AMOLED de 1,32 polegada",
      "Caixa em liga de titânio, cerca de 34,5 g sem a pulseira",
      "Bateria: até 14 dias em uso moderado, 7 dias em uso típico e 32 horas em treino ao ar livre",
      "Resistência à água 5 ATM",
      "GPS integrado e Bluetooth",
      "Compatível com Android 9 ou superior e iOS 13 ou superior",
      "Para pulsos de 12 a 19 cm",
      "Na caixa: relógio com pulseira tecida, pulseira extra de fluoroelastômero, base de carregamento com cabo e guia rápido"
    ]
  }
};

// EAN de cada relogio por cor (lido nas caixas em 24/12/2026 e gravado tambem no Bling). Sem EAN o
// relogio nao entra no anuncio: o Google recusa eletronico de marca sem codigo de barras.
const EAN_RELOGIO: Record<string, string> = {
  "16736944562|preta": "6942103190858",
  "16736944562|branca": "6942103190865",
  "16737037501|preto": "6942103190902",
  "16737037501|branco": "6942103190919"
};
export function eanDoRelogio(produtoId: string, cor: string): string {
  return EAN_RELOGIO[`${produtoId}|${cor.trim().toLowerCase()}`] ?? "";
}
