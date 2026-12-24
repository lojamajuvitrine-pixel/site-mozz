import Nav from "@/components/Nav";
import { listarProdutos, generoDaMarca, MARCA_RELOGIOS } from "@/lib/produtos";
import {
  DEPARTAMENTOS_ACESSORIOS,
  DEPARTAMENTOS_FEMININO,
  DEPARTAMENTOS_MASCULINO,
  DEPARTAMENTO_MODA_PRAIA,
  departamentosComEstoque
} from "@/lib/departamentos";

// Cabecalho do site: calcula no servidor quais departamentos tem peca em estoque (menu por
// departamentos aprovado pelo Brunno em 29/11/2026) e entrega pro Nav. Se o catalogo falhar, o
// menu continua funcionando so' com os links fixos (listas vazias), sem derrubar a pagina.
export default async function MenuTopo() {
  let departamentosFeminino: string[] = [];
  let departamentosMasculino: string[] = [];
  let departamentosAcessorios: string[] = [];
  let temModaPraia = false;
  try {
    const produtos = await listarProdutos();
    const feminino = produtos.filter((p) => p.marca !== MARCA_RELOGIOS && generoDaMarca(p.marca) === "Feminino");
    const masculino = produtos.filter((p) => p.marca !== MARCA_RELOGIOS && generoDaMarca(p.marca) === "Masculino");
    departamentosFeminino = departamentosComEstoque(feminino, DEPARTAMENTOS_FEMININO);
    departamentosMasculino = departamentosComEstoque(masculino, DEPARTAMENTOS_MASCULINO);
    departamentosAcessorios = departamentosComEstoque(produtos, DEPARTAMENTOS_ACESSORIOS);
    temModaPraia = departamentosComEstoque(feminino, [DEPARTAMENTO_MODA_PRAIA]).length > 0;
  } catch (erro) {
    console.error("[menu] nao consegui calcular os departamentos do menu:", erro);
  }

  return (
    <Nav
      departamentosFeminino={departamentosFeminino}
      departamentosMasculino={departamentosMasculino}
      departamentosAcessorios={departamentosAcessorios}
      temModaPraia={temModaPraia}
    />
  );
}
