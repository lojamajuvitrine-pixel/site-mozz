// E-mail automatico "sua sacola ficou guardada" (pedido do Brunno em 17/12/2026): 30 minutos
// depois de a cliente parar no checkout, ela recebe UMA vez a peca que deixou na sacola, com
// link para a peca, e ate' 6 pecas parecidas da mesma marca no tamanho dela. Quem chama e'
// scripts/alertas-checkout.mjs (o mesmo que avisa a loja do checkout parado).
import { readFileSync } from "node:fs";

const SITE = "https://lojamozz.com.br";
const WHATSAPP_LOJA = "5542988351888";
const UNICO = new Set(["Único", "Unico", "U", "UN"]);
const escapar = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const brl = (v) => Number(v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const titulo = (n) => String(n).replace(/\s*-\s*nv\d+\s*$/i, "").toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
const nomeCurto = (n) => {
  const t = titulo(n);
  return t.length <= 30 ? t : t.slice(0, 29).replace(/\s+\S*$/, "");
};
const primeiroNome = (n) => {
  const p = String(n ?? "").trim().split(/\s+/)[0] ?? "";
  return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
};

// linhasSite: linhas de produtos_site (produto_id, preco_especial, ativo)
export function criarMontadorEmailSacola(linhasSite) {
  const produtos = JSON.parse(readFileSync(new URL("../data/produtos.json", import.meta.url), "utf8"));
  const precoEspecial = new Map();
  const inativos = new Set();
  for (const s of linhasSite ?? []) {
    if (s.ativo === false) inativos.add(String(s.produto_id));
    if (s.preco_especial != null) precoEspecial.set(String(s.produto_id), Number(s.preco_especial));
  }
  const link = (id) => `${SITE}/produto/${id}?origem=email-sacola`;
  const precoHtml = (x) =>
    x.especial && x.especial < x.preco
      ? `<span style="color:#999;text-decoration:line-through;font-size:11px">${brl(x.preco)}</span> <b style="color:#1a1a1a">${brl(x.especial)}</b>`
      : `<b style="color:#1a1a1a">${brl(x.preco)}</b>`;

  function pecaNoTamanho(p, tamanho) {
    if (!p.temEstoque || inativos.has(String(p.id))) return null;
    for (const c of p.cores ?? []) {
      if (!c.imagens?.length) continue;
      if (c.tamanhosDisponiveis.includes(tamanho) || (UNICO.has(tamanho) && c.tamanhosDisponiveis.some((t) => UNICO.has(t)))) {
        return { id: String(p.id), nome: p.nome, marca: p.marca, preco: p.preco, especial: precoEspecial.get(String(p.id)), img: c.imagens[0] };
      }
    }
    return null;
  }

  return function montar({ nome, itens }) {
    const cliente = primeiroNome(nome);
    const item = (itens ?? []).find((i) => i?.id && i?.tamanho);
    if (!cliente || !item) return null;
    const original = produtos.find((x) => String(x.id) === String(item.id).split("--")[0]);
    if (!original) return null;
    const guardada = pecaNoTamanho(original, item.tamanho);
    const precoRef = guardada ? guardada.especial ?? guardada.preco : original.preco;
    const vistas = new Set();
    const parecidas = produtos
      .filter((p) => p.marca === original.marca && String(p.id) !== String(original.id))
      .map((p) => pecaNoTamanho(p, item.tamanho))
      .filter(Boolean)
      .sort((a, b) => Math.abs(a.preco - precoRef) - Math.abs(b.preco - precoRef))
      .filter((x) => {
        const base = x.nome.split(" - ")[0].trim().toLowerCase();
        if (vistas.has(base)) return false;
        vistas.add(base);
        return true;
      })
      .slice(0, 6);
    if (!guardada && parecidas.length < 3) return null;

    const celulas = parecidas.map(
      (x) => `<td width="33%" valign="top" style="padding:4px"><a href="${link(x.id)}" style="text-decoration:none;color:#1a1a1a"><img src="${SITE}${x.img}" alt="${escapar(nomeCurto(x.nome))}" width="180" style="display:block;width:100%;height:auto;border:1px solid #c9a45c"><div style="font:italic 12px Georgia,serif;margin:6px 2px 2px;line-height:1.25">${escapar(nomeCurto(x.nome))}</div><div style="font:13px Arial,sans-serif;margin:0 2px 8px">${precoHtml(x)}</div></a></td>`
    );
    while (celulas.length % 3) celulas.push(`<td width="33%"></td>`);
    let grade = "";
    for (let i = 0; i < celulas.length; i += 3) grade += `<tr>${celulas.slice(i, i + 3).join("")}</tr>`;

    const abertura = guardada
      ? `Vi que você deixou <b>${escapar(titulo(guardada.nome))} (${escapar(item.tamanho)})</b> na sacola do site. Ela ainda está disponível:`
      : `A peça que você deixou na sacola (${escapar(titulo(original.nome))}) acabou no tamanho ${escapar(item.tamanho)}, mas separei peças <b>${escapar(original.marca)}</b> parecidas no seu tamanho.`;
    const destaque = guardada
      ? `<tr><td style="padding:4px 18px 14px;text-align:center"><a href="${link(guardada.id)}" style="text-decoration:none;color:#1a1a1a"><img src="${SITE}${guardada.img}" alt="${escapar(nomeCurto(guardada.nome))}" width="300" style="display:block;margin:0 auto;width:60%;height:auto;border:1px solid #c9a45c"><div style="font:italic 16px Georgia,serif;margin:10px 0 4px">${escapar(titulo(guardada.nome))} · ${escapar(item.tamanho)}</div><div style="font:15px Arial">${precoHtml(guardada)}</div><div style="display:inline-block;margin-top:12px;background:#111;color:#fff;font:bold 14px Arial;padding:12px 24px">FINALIZAR MINHA COMPRA</div></a></td></tr>`
      : "";
    const blocoParecidas = parecidas.length
      ? `${guardada ? `<tr><td style="padding:8px 18px 4px;font:15px/1.5 Arial;color:#333">Se quiser ver outras opções, separei mais peças <b>${escapar(original.marca)}</b> no seu tamanho:</td></tr>` : ""}<tr><td style="padding:4px 10px"><table width="100%" cellpadding="0" cellspacing="0" role="presentation">${grade}</table></td></tr>`
      : "";
    const zap = `https://wa.me/${WHATSAPP_LOJA}?text=${encodeURIComponent(`Oi! Deixei ${titulo(original.nome)} na sacola do site e quero ajuda para finalizar.`)}`;
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f4f1ec">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#f4f1ec"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;background:#fff">
<tr><td style="background:#111;padding:26px 20px;text-align:center">
<div style="font:13px Arial;letter-spacing:6px;color:#c9a45c">MOZZ</div>
<div style="font:italic 26px Georgia,serif;color:#fff;margin-top:10px">${escapar(cliente)}, sua sacola ficou guardada</div></td></tr>
<tr><td style="padding:20px 18px 8px;font:15px/1.5 Arial;color:#333">Oi, ${escapar(cliente)}! Aqui é o Brunno, proprietário da Mozz.<br><br>${abertura}</td></tr>
${destaque}
${blocoParecidas}
<tr><td style="padding:8px 18px"><div style="background:#111;color:#fff;text-align:center;padding:16px;font:14px/1.6 Arial">10% off no Pix · até 10x sem juros · primeira troca grátis</div></td></tr>
<tr><td align="center" style="padding:14px 18px"><a href="${zap}" style="display:inline-block;background:#c9a45c;color:#111;font:bold 14px Arial;padding:13px 26px;text-decoration:none">FALAR COM A LOJA NO WHATSAPP</a></td></tr>
<tr><td style="padding:6px 18px 24px;font:14px Arial;color:#333">Um abraço,<br><b>Brunno</b> · Mozz, Reserva-PR<br><span style="font-size:11px;color:#999">Você recebeu este e-mail porque começou uma compra na loja online da Mozz (lojamozz.com.br). É um aviso único sobre a sua sacola. Se não quiser receber e-mails da Mozz, responda "sair".</span></td></tr>
</table></td></tr></table></body></html>`;
    const assunto = guardada ? `${cliente}, sua ${nomeCurto(guardada.nome)} ainda está aqui` : `${cliente}, separei peças ${original.marca} no seu tamanho`;
    return { assunto, html };
  };
}
