import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { ehAdmin } from "@/lib/admin";
import ImprimirAoAbrir from "@/components/admin/ImprimirAoAbrir";
import { clienteServico, COLUNAS_PEDIDO, linkDoPedidoNoPainel, montarPedido, type LinhaPedido, type PedidoOperacao } from "@/lib/operacao";

export const dynamic = "force-dynamic";

// Etiquetas internas Mozz 10x15 cm (06/12/2026): uma por pedido, com o QR que abre o pedido no
// painel (e e' lido na embalagem) e as pecas com o SKU. Abre e chama a impressao do navegador.
export default async function PaginaEtiquetasInternas({ searchParams }: { searchParams: { p?: string } }) {
  const supabaseUsuario = createClient();
  const {
    data: { user }
  } = await supabaseUsuario.auth.getUser();
  if (!user) redirect("/conta/entrar?next=/admin/operacao");
  if (!(await ehAdmin(user.email))) redirect("/");
  if (!(await ehAdmin(user.email, "operacao"))) redirect("/admin");

  const numeros = (searchParams.p ?? "").split(",").map((n) => n.trim()).filter(Boolean).slice(0, 40);
  const supabase = clienteServico();
  const etiquetas: Array<{ pedido: PedidoOperacao; qr: string }> = [];
  if (supabase && numeros.length > 0) {
    const { data } = await supabase.from("pedidos").select(COLUNAS_PEDIDO).in("numero_pedido", numeros);
    for (const linha of (data ?? []) as unknown as LinhaPedido[]) {
      const pedido = await montarPedido(supabase, linha, { buscarCodigos: true });
      const qr = await QRCode.toString(linkDoPedidoNoPainel(pedido.numero), { type: "svg", margin: 0, errorCorrectionLevel: "M" });
      etiquetas.push({ pedido, qr });
    }
  }
  const data = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

  return (
    <>
      <style>{`
        @page { size: 100mm 150mm; margin: 0; }
        @media print {
          header, footer, nav, .nao-imprimir { display: none !important; }
          body { background: #fff !important; }
        }
        .etiqueta-mozz { width: 100mm; height: 150mm; box-sizing: border-box; padding: 6mm; page-break-after: always; break-after: page; background: #fff; color: #000; display: flex; flex-direction: column; gap: 4mm; border: 1px dashed #bbb; }
        @media print { .etiqueta-mozz { border: none; } }
        .etiqueta-mozz svg { width: 32mm; height: 32mm; }
      `}</style>
      <div className="nao-imprimir mx-auto flex max-w-md flex-col gap-2 py-4">
        <p className="text-sm">
          {etiquetas.length} etiqueta(s) interna(s). Configure a impressora para papel 10x15 cm, sem margem.
        </p>
        {etiquetas.length > 0 && <ImprimirAoAbrir />}
      </div>
      <div className="flex flex-col items-center gap-4">
        {etiquetas.map(({ pedido, qr }) => {
          const envio = pedido.formaEnvio === "correios" ? (pedido.servico ?? "Correios") : "Retirada";
          const pecas = pedido.itens.reduce((s, i) => s + i.quantidade, 0);
          return (
            <div key={pedido.numero} className="etiqueta-mozz">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "2px solid #000", paddingBottom: "2mm" }}>
                <div>
                  <p style={{ margin: 0, fontFamily: "Georgia, serif", fontSize: "22pt", letterSpacing: "4px", fontWeight: 600 }}>MOZZ</p>
                  <p style={{ margin: 0, fontSize: "8pt" }}>Etiqueta interna · não é etiqueta de envio</p>
                </div>
                <span style={{ border: "2px solid #000", padding: "1mm 2mm", fontSize: "10pt", fontWeight: 700 }}>{envio.toUpperCase()}</span>
              </div>
              <div style={{ display: "flex", gap: "4mm", alignItems: "center" }}>
                <div dangerouslySetInnerHTML={{ __html: qr }} />
                <div style={{ display: "flex", flexDirection: "column", gap: "1mm" }}>
                  <span style={{ fontSize: "8pt", fontWeight: 600, letterSpacing: "1px" }}>PEDIDO</span>
                  <span style={{ fontSize: "14pt", fontWeight: 700 }}>{pedido.numero}</span>
                  <span style={{ fontSize: "10pt" }}>
                    {pedido.nome} · {pedido.cidade ?? "-"}/{pedido.uf ?? ""}
                  </span>
                  <span style={{ fontSize: "10pt" }}>
                    {data} · {pecas} {pecas === 1 ? "peça" : "peças"}
                  </span>
                </div>
              </div>
              <div style={{ borderTop: "2px solid #000" }}>
                {pedido.itens.map((item) => (
                  <div key={item.indice} style={{ display: "flex", gap: "3mm", padding: "2mm 0", borderBottom: "1px solid #000" }}>
                    <span style={{ width: "4mm", height: "4mm", border: "2px solid #000", flexShrink: 0 }} />
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      <span style={{ fontSize: "10pt", fontWeight: 700 }}>
                        {item.nome}
                        {item.marca ? ` · ${item.marca}` : ""}
                      </span>
                      <span style={{ fontSize: "9pt" }}>
                        {[item.cor, item.tamanho && `Tamanho ${item.tamanho}`, `${item.quantidade} un.`].filter(Boolean).join(" · ")}
                      </span>
                      <span style={{ fontSize: "9pt", fontFamily: "monospace" }}>SKU {item.codigo ?? "sem código"}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: "3mm", fontSize: "9pt" }}>
                <span>Separado por: ______________________</span>
                <span>Conferido por: ______________________</span>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
