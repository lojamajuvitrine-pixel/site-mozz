import { categoriaDoProduto } from "@/lib/categorias";
import { coresDoProduto, tamanhosDisponiveisDoColor, type Produto } from "@/lib/produtos";

// Departamentos do menu (aprovado pelo Brunno em 29/11/2026). Cada departamento junta uma ou
// mais categorias de peca (as de lib/categorias.ts, tiradas do NOME da peca). O link do menu
// abre a pagina do genero com ?departamento=<nome>, e a vitrine (GradeProdutos) marca no filtro
// todas as categorias do departamento.
export type Departamento = { nome: string; categorias: string[] };

export const DEPARTAMENTOS_FEMININO: Departamento[] = [
  { nome: "Vestidos", categorias: ["Vestidos", "Chemises", "Kaftans"] },
  {
    nome: "Blusas, camisas e regatas",
    categorias: ["Blusas", "Camisas", "Regatas", "Tops", "Bodies", "Camisetas", "Tricôs", "Suéteres"]
  },
  { nome: "Calças", categorias: ["Calças", "Leggings"] },
  { nome: "Saias", categorias: ["Saias"] },
  { nome: "Shorts", categorias: ["Shorts", "Bermudas"] },
  { nome: "Macacões e macaquinhos", categorias: ["Macacões"] },
  { nome: "Conjuntos", categorias: ["Conjuntos"] },
  {
    nome: "Jaquetas, blazers e casacos",
    categorias: ["Jaquetas", "Blazers", "Casacos", "Cardigans", "Coletes", "Moletons", "Kimonos"]
  }
];

export const DEPARTAMENTO_MODA_PRAIA: Departamento = { nome: "Moda praia", categorias: ["Biquínis", "Maiôs"] };

export const DEPARTAMENTOS_MASCULINO: Departamento[] = [
  { nome: "Camisetas", categorias: ["Camisetas", "Regatas", "Tops"] },
  { nome: "Polos", categorias: ["Polos"] },
  { nome: "Camisas", categorias: ["Camisas"] },
  { nome: "Bermudas", categorias: ["Bermudas", "Shorts"] },
  { nome: "Calças", categorias: ["Calças"] },
  {
    nome: "Casacos e moletons",
    categorias: ["Jaquetas", "Casacos", "Moletons", "Blazers", "Cardigans", "Suéteres", "Tricôs", "Coletes"]
  }
];

// Acessorios: departamento proprio, de qualquer genero (pedido do Brunno: garrafa, meias e
// cuecas entram aqui).
export const DEPARTAMENTOS_ACESSORIOS: Departamento[] = [
  { nome: "Bolsas e necessaires", categorias: ["Bolsas", "Carteiras", "Necessaires"] },
  { nome: "Relógios", categorias: ["Relógios"] },
  { nome: "Cintos", categorias: ["Cintos"] },
  { nome: "Garrafas", categorias: ["Garrafas"] },
  { nome: "Meias", categorias: ["Meias"] },
  { nome: "Cuecas", categorias: ["Cuecas"] },
  { nome: "Calçados", categorias: ["Sandálias", "Tênis", "Sapatos", "Botas"] },
  { nome: "Outros acessórios", categorias: ["Óculos", "Lenços", "Chapéus", "Boinas", "Pulseiras", "Esteiras"] }
];

export const CATEGORIAS_ACESSORIOS = DEPARTAMENTOS_ACESSORIOS.flatMap((d) => d.categorias);

const TODOS = [...DEPARTAMENTOS_FEMININO, DEPARTAMENTO_MODA_PRAIA, ...DEPARTAMENTOS_MASCULINO, ...DEPARTAMENTOS_ACESSORIOS];

// Categorias de um departamento pelo nome (usado pela vitrine ao ler ?departamento= da URL).
// Nome repetido entre generos (ex: "Calças") junta as categorias dos dois.
export function categoriasDoDepartamento(nome: string): string[] {
  const achados = TODOS.filter((d) => d.nome === nome);
  return Array.from(new Set(achados.flatMap((d) => d.categorias)));
}

function temEstoque(produto: Produto): boolean {
  return coresDoProduto(produto).some((cor) => tamanhosDisponiveisDoColor(cor).length > 0);
}

// So' os departamentos que tem pelo menos uma peca em estoque, na ordem da lista.
export function departamentosComEstoque(produtos: Produto[], lista: Departamento[]): string[] {
  const categoriasComPeca = new Set(produtos.filter(temEstoque).map((p) => categoriaDoProduto(p)));
  return lista.filter((d) => d.categorias.some((c) => categoriasComPeca.has(c))).map((d) => d.nome);
}

export function ehAcessorio(produto: Pick<Produto, "nome">): boolean {
  return CATEGORIAS_ACESSORIOS.includes(categoriaDoProduto(produto));
}
