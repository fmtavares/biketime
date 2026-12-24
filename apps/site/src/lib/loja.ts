import type { Tables } from "@/integrations/supabase/types";
import { urlWhatsappVendas } from "@/lib/contato";

export type LojaBike = Tables<"loja_bikes">;
export type LojaProduto = Tables<"loja_produtos">;

/** Formata preço em BRL. */
export function fmtPreco(n: number | null | undefined) {
  return (Number(n) || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export type PrecoPromocional = {
  mercado: number;
  promocional: number;
  /** Percentual inteiro de desconto (ex.: 18). Null se não houver oferta. */
  descontoPct: number | null;
};

/**
 * Calcula desconto entre valor de mercado e preço promocional.
 * Só retorna % se mercado > promocional > 0.
 */
export function calcDesconto(
  valorMercado: number | null | undefined,
  valorPromocional: number | null | undefined,
): PrecoPromocional {
  const mercado = Number(valorMercado) || 0;
  const promocional = Number(valorPromocional) || 0;
  const temDesconto = mercado > promocional && promocional > 0;
  const descontoPct = temDesconto
    ? Math.round(((mercado - promocional) / mercado) * 100)
    : null;
  return { mercado, promocional, descontoPct };
}

export type EntradaPrecoVitrine = {
  normal?: number | null;
  promocional?: number | null;
  valorMercado?: number | null;
  descontoPixPct?: number | null;
  divideCartao?: boolean | null;
  parcelasMax?: number | null;
};

export type PrecoVitrine = {
  /** Preço riscado. É o normal quando há promocional, ou o mercado na reserva antiga. */
  riscado: number | null;
  /** Preço do cartão e do pedido: promocional válido, senão o normal. */
  cartao: number;
  descontoPct: number | null;
  pix: number | null;
  pixPct: number | null;
  /** Vezes no cartão. Sem número no cadastro, fica 1. */
  parcelas: number;
  valorParcela: number | null;
};

/**
 * Resolve o preço da vitrine.
 * Promocional só vale se for maior que zero e menor que o normal.
 * Sem promocional, o valor de mercado maior que o normal continua riscado.
 * O Pix incide sobre o preço do cartão. Zero esconde a linha.
 * Sem parcelamento informado, o cartão aparece como 1x.
 */
export function precoVitrine(entrada: EntradaPrecoVitrine): PrecoVitrine {
  const normal = Number(entrada.normal) || 0;
  const promo = Number(entrada.promocional) || 0;
  const mercado = Number(entrada.valorMercado) || 0;
  const promoValido = promo > 0 && normal > 0 && promo < normal;
  const mercadoValido = !promoValido && mercado > normal && normal > 0;
  const cartao = promoValido ? promo : normal;
  const riscado = promoValido ? normal : mercadoValido ? mercado : null;
  const descontoPct =
    riscado && cartao > 0 && riscado > cartao
      ? Math.round(((riscado - cartao) / riscado) * 100)
      : null;
  const pixPct = Math.min(100, Math.max(0, Number(entrada.descontoPixPct) || 0));
  const pix =
    pixPct > 0 && cartao > 0 ? Math.round(cartao * (1 - pixPct / 100) * 100) / 100 : null;
  const max = Number(entrada.parcelasMax) || 0;
  const parcelas = entrada.divideCartao && max >= 2 && max <= 12 ? max : 1;
  const valorParcela = cartao > 0 ? Math.round((cartao / parcelas) * 100) / 100 : null;
  return {
    riscado,
    cartao,
    descontoPct,
    pix,
    pixPct: pix != null ? pixPct : null,
    parcelas,
    valorParcela,
  };
}

/** Texto curto do preço que o cliente vê em destaque. */
export function textoPrecoVitrine(preco: PrecoVitrine) {
  if (preco.pix != null) return `${fmtPreco(preco.pix)} no Pix`;
  return fmtPreco(preco.cartao);
}

/**
 * Diz se a bike ainda pode ser comprada no showroom.
 * Vendida ou fora de estoque passa a oferecer encomenda.
 */
export function bikeDisponivel(bike: Pick<LojaBike, "status">) {
  return !bike.status || bike.status === "em_estoque";
}

/**
 * Diz se o produto publicado ainda tem estoque para compra imediata.
 * Estoque zero ou negativo oferece encomenda.
 */
export function produtoDisponivel(produto: Pick<LojaProduto, "estoque_atual">) {
  if (produto.estoque_atual == null) return true;
  return Number(produto.estoque_atual) > 0;
}

/** Texto curto do selo quando o item não está disponível para compra. */
export function rotuloIndisponivelBike(bike: Pick<LojaBike, "status">) {
  return bike.status === "vendida" ? "Vendida" : "Indisponível";
}

/** Monta URL de WhatsApp de vendas com interesse na bike do showroom. */
export function whatsappInteresse(
  bike: Pick<
    LojaBike,
    | "marca"
    | "modelo"
    | "valor_proposto"
    | "valor_promocional"
    | "valor_mercado"
    | "desconto_pix_pct"
  >,
) {
  const nome = `${bike.marca} ${bike.modelo}`.trim();
  const preco = textoPrecoVitrine(
    precoVitrine({
      normal: bike.valor_proposto,
      promocional: bike.valor_promocional,
      valorMercado: bike.valor_mercado,
      descontoPixPct: bike.desconto_pix_pct,
    }),
  );
  const text = `Olá! Tenho interesse na bike: ${nome} — ${preco} (showroom BikeTime)`;
  return urlWhatsappVendas(text);
}

/**
 * Monta o WhatsApp de vendas para encomendar ou negociar uma bike indisponível.
 */
export function whatsappEncomendaBike(
  bike: Pick<
    LojaBike,
    | "marca"
    | "modelo"
    | "valor_proposto"
    | "valor_promocional"
    | "valor_mercado"
    | "desconto_pix_pct"
    | "status"
  >,
) {
  const nome = `${bike.marca} ${bike.modelo}`.trim();
  const preco = textoPrecoVitrine(
    precoVitrine({
      normal: bike.valor_proposto,
      promocional: bike.valor_promocional,
      valorMercado: bike.valor_mercado,
      descontoPixPct: bike.desconto_pix_pct,
    }),
  );
  const motivo = bike.status === "vendida" ? "vendida" : "indisponível";
  const text = `Olá! Tenho interesse em encomendar e negociar a bike: ${nome} — ${preco}. Ela aparece como ${motivo} no showroom BikeTime.`;
  return urlWhatsappVendas(text);
}

/** Monta URL de WhatsApp de vendas com interesse em produto/acessório do showroom. */
export function whatsappInteresseProduto(
  produto: Pick<
    LojaProduto,
    | "nome"
    | "marca"
    | "modelo"
    | "preco_venda"
    | "valor_promocional"
    | "valor_mercado"
    | "desconto_pix_pct"
  >,
  tamanho?: string | null,
) {
  const nome = [produto.marca, produto.nome || produto.modelo].filter(Boolean).join(" ").trim();
  const preco = textoPrecoVitrine(
    precoVitrine({
      normal: produto.preco_venda,
      promocional: produto.valor_promocional,
      valorMercado: produto.valor_mercado,
      descontoPixPct: produto.desconto_pix_pct,
    }),
  );
  const tam = tamanho?.trim() ? ` · Tam. ${tamanho.trim()}` : "";
  const text = `Olá! Tenho interesse no produto: ${nome}${tam} — ${preco} (showroom BikeTime)`;
  return urlWhatsappVendas(text);
}

/**
 * Monta o WhatsApp de vendas para encomendar ou negociar um produto sem estoque.
 */
export function whatsappEncomendaProduto(
  produto: Pick<
    LojaProduto,
    | "nome"
    | "marca"
    | "modelo"
    | "preco_venda"
    | "valor_promocional"
    | "valor_mercado"
    | "desconto_pix_pct"
  >,
  tamanho?: string | null,
) {
  const nome = [produto.marca, produto.nome || produto.modelo].filter(Boolean).join(" ").trim();
  const preco = textoPrecoVitrine(
    precoVitrine({
      normal: produto.preco_venda,
      promocional: produto.valor_promocional,
      valorMercado: produto.valor_mercado,
      descontoPixPct: produto.desconto_pix_pct,
    }),
  );
  const tam = tamanho?.trim() ? ` · Tam. ${tamanho.trim()}` : "";
  const text = `Olá! Tenho interesse em encomendar e negociar o produto: ${nome}${tam} — ${preco}. Ele está sem estoque no showroom BikeTime.`;
  return urlWhatsappVendas(text);
}

/** Primeira foto do array de fotos do produto. */
export function fotoProduto(produto: Pick<LojaProduto, "fotos">) {
  return produto.fotos?.[0] ?? null;
}

/**
 * Retorna o texto da etiqueta de condição para o showroom
 * (seminova / usada). Null se for nova ou vazia.
 */
export function etiquetaCondicao(condicao: string | null | undefined): string | null {
  const c = (condicao ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim();
  if (!c) return null;
  if (c.includes("seminov")) return "Seminova";
  if (c.includes("usad")) return "Usada";
  return null;
}

const SITE_ORIGIN = "https://biketime.com.br";

/** URL canônica de uma bike no showroom. */
export function urlShowroomBike(id: string) {
  return `${SITE_ORIGIN}/loja/${id}`;
}

/** URL canônica de um produto no showroom. */
export function urlShowroomProduto(id: string) {
  return `${SITE_ORIGIN}/loja/produto/${id}`;
}

/** Título curto para compartilhar / Open Graph (bike). */
export function tituloCompartilharBike(
  bike: Pick<LojaBike, "marca" | "modelo">,
) {
  return `${bike.marca} ${bike.modelo}`.trim();
}

/** Descrição curta e marketeira para OG / Web Share (bike). */
export function descricaoCompartilharBike(
  bike: Pick<
    LojaBike,
    | "ano"
    | "tamanho"
    | "cor"
    | "condicao"
    | "categoria"
    | "valor_proposto"
    | "valor_promocional"
    | "valor_mercado"
    | "desconto_pix_pct"
  >,
) {
  const meta = [
    bike.ano && String(bike.ano),
    bike.tamanho && `Tam. ${bike.tamanho}`,
    bike.cor,
    bike.condicao,
    bike.categoria,
  ]
    .filter(Boolean)
    .join(" · ");
  const preco = bike.valor_proposto
    ? textoPrecoVitrine(
        precoVitrine({
          normal: bike.valor_proposto,
          promocional: bike.valor_promocional,
          valorMercado: bike.valor_mercado,
          descontoPixPct: bike.desconto_pix_pct,
        }),
      )
    : null;
  const partes = [
    meta || null,
    preco ? `${preco} no showroom BikeTime` : "Disponível no showroom BikeTime",
  ].filter(Boolean);
  return partes.join(" — ");
}

/** Texto do Web Share / clipboard para bike. */
export function textoCompartilharBike(
  bike: Pick<LojaBike, "id" | "marca" | "modelo">,
) {
  const nome = tituloCompartilharBike(bike);
  return `${nome} · Showroom BikeTime\n${urlShowroomBike(bike.id)}`;
}

/** Título curto para compartilhar / Open Graph (produto). */
export function tituloCompartilharProduto(
  produto: Pick<LojaProduto, "nome" | "marca">,
) {
  return [produto.marca, produto.nome].filter(Boolean).join(" ").trim();
}

/** Descrição curta para OG / Web Share (produto). */
export function descricaoCompartilharProduto(
  produto: Pick<
    LojaProduto,
    | "categoria"
    | "modelo"
    | "preco_venda"
    | "descricao"
    | "valor_promocional"
    | "valor_mercado"
    | "desconto_pix_pct"
  >,
) {
  const meta = [produto.categoria, produto.modelo].filter(Boolean).join(" · ");
  const preco = produto.preco_venda
    ? textoPrecoVitrine(
        precoVitrine({
          normal: produto.preco_venda,
          promocional: produto.valor_promocional,
          valorMercado: produto.valor_mercado,
          descontoPixPct: produto.desconto_pix_pct,
        }),
      )
    : null;
  const gancho =
    produto.descricao?.trim().split(/\n/)[0]?.slice(0, 120) ||
    (preco ? `${preco} no showroom BikeTime` : "Disponível no showroom BikeTime");
  return [meta || null, gancho].filter(Boolean).join(" — ");
}

/** Texto do Web Share / clipboard para produto. */
export function textoCompartilharProduto(
  produto: Pick<LojaProduto, "id" | "nome" | "marca">,
) {
  const nome = tituloCompartilharProduto(produto);
  return `${nome} · Showroom BikeTime\n${urlShowroomProduto(produto.id)}`;
}

type MetaTag =
  | { title: string }
  | { name: string; content: string }
  | { property: string; content: string };

/**
 * Meta tags Open Graph / Twitter para um item do showroom (preview no WhatsApp).
 */
export function metaTagsShowroom(opts: {
  title: string;
  description: string;
  url: string;
  image?: string | null;
}): MetaTag[] {
  const title = `${opts.title} · Showroom BikeTime`;
  const tags: MetaTag[] = [
    { title },
    { name: "description", content: opts.description },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "BikeTime" },
    { property: "og:title", content: title },
    { property: "og:description", content: opts.description },
    { property: "og:url", content: opts.url },
    { name: "twitter:card", content: opts.image ? "summary_large_image" : "summary" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: opts.description },
  ];
  if (opts.image) {
    tags.push(
      { property: "og:image", content: opts.image },
      { name: "twitter:image", content: opts.image },
    );
  }
  return tags;
}
