// Campanha de Natal 2026 (aprovada pelo Brunno em 09/12/2026). A postagem e' sempre no dia
// util seguinte a compra, e o prazo do SEDEX conta em dias uteis a partir do dia util seguinte
// a postagem (regra dos Correios). A meta e' chegar ate' 23/12, vespera da vespera.

const CHEGADA_LIMITE = "2026-12-23";
const FERIADOS = new Set(["2026-12-25", "2027-01-01"]);

// Data (AAAA-MM-DD) de hoje no horario de Brasilia, nao no do navegador.
function hojeEmBrasilia(agora: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
}

function proximoDiaUtil(data: string): string {
  const d = new Date(`${data}T12:00:00Z`);
  do {
    d.setUTCDate(d.getUTCDate() + 1);
  } while (d.getUTCDay() === 0 || d.getUTCDay() === 6 || FERIADOS.has(d.toISOString().slice(0, 10)));
  return d.toISOString().slice(0, 10);
}

// Texto da faixa preta do topo, ou null quando a campanha ja' passou.
export function mensagemNatal(agora = new Date()): string | null {
  const hoje = hojeEmBrasilia(agora);
  if (hoje <= "2026-12-15") return "Natal: compre até 15/12 com SEDEX e receba antes do dia 24";
  if (hoje <= "2026-12-17") return "Sul, Sudeste e Centro-Oeste: ainda dá tempo com SEDEX até 17/12";
  // 12/12/2026 (Brunno aprovou): depois do ultimo prazo do SEDEX, so' retirada na loja ate' 24/12.
  // 23/12/2026 noite (Brunno aprovou): frete gratis no site todo (configuracoes_loja = 0) - a faixa passa a dizer isso. Se o frete gratis sair, trocar este texto e o "sobre" do banner em app/page.tsx.
  // 23/12/2026 (Brunno aprovou): o prazo dos Correios ja' nao alcanca a virada e a faixa de
  // "retire na loja" afastava quem vem de outros estados - vira a faixa de verao/ferias.
  if (hoje <= "2026-12-30") return "Frete grátis para todo o Brasil · Troca em 30 dias";
  return null;
}

// Selo do SEDEX no carrinho: so' aparece quando o prazo calculado para o CEP da cliente cabe
// ate' 23/12, contando a postagem no dia util seguinte a compra.
function dataDeChegada(prazoDias: number, agora: Date): string {
  const postagem = proximoDiaUtil(hojeEmBrasilia(agora));
  let chegada = postagem;
  for (let i = 0; i < prazoDias; i++) chegada = proximoDiaUtil(chegada);
  return chegada;
}

export function chegaAntesDoNatal(prazoDias: number, agora = new Date()): boolean {
  if (!prazoDias || prazoDias <= 0) return false;
  return dataDeChegada(prazoDias, agora) <= CHEGADA_LIMITE;
}

// Reveillon (20/12/2026): selo "Chega antes da virada" quando o SEDEX para o CEP chega ate' 30/12.
const CHEGADA_LIMITE_REVEILLON = "2026-12-30";

export function chegaAntesDoReveillon(prazoDias: number, agora = new Date()): boolean {
  if (!prazoDias || prazoDias <= 0) return false;
  return dataDeChegada(prazoDias, agora) <= CHEGADA_LIMITE_REVEILLON;
}

// 23/12/2026 (Brunno aprovou): quando o prazo nao alcanca a virada, o frete mostra que a peca
// chega em janeiro. So' ate' 30/12 - depois disso o selo some sozinho.
export function chegaEmJaneiro(prazoDias: number, agora = new Date()): boolean {
  if (!prazoDias || prazoDias <= 0) return false;
  if (hojeEmBrasilia(agora) > CHEGADA_LIMITE_REVEILLON) return false;
  const chegada = dataDeChegada(prazoDias, agora);
  return chegada > CHEGADA_LIMITE_REVEILLON && chegada <= "2027-01-31";
}
