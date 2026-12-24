/**
 * Contatos públicos da Bike Time.
 * Oficina/loja permanece no número atual; vendas usa um telefone próprio.
 */

/** Telefone e WhatsApp da oficina/loja, como já estava no site. */
export const TELEFONE_OFICINA_EXIBICAO = "11 96168-0346";
export const TELEFONE_OFICINA_E164 = "+5511961680346";
export const WHATSAPP_OFICINA = "5511961680346";

/** Telefone exclusivo de vendas. */
export const TELEFONE_VENDAS_EXIBICAO = "11 98659-3003";
export const TELEFONE_VENDAS_E164 = "+5511986593003";
export const WHATSAPP_VENDAS = "5511986593003";

/** Link para ligar na oficina/loja. */
export function urlTelefoneOficina() {
  return `tel:${TELEFONE_OFICINA_E164}`;
}

/** Link para ligar no telefone de vendas. */
export function urlTelefoneVendas() {
  return `tel:${TELEFONE_VENDAS_E164}`;
}

/**
 * Monta o link do WhatsApp da oficina/loja.
 * Sem texto, abre a conversa vazia.
 */
export function urlWhatsappOficina(texto?: string) {
  return montarUrlWhatsapp(WHATSAPP_OFICINA, texto);
}

/**
 * Monta o link do WhatsApp de vendas.
 * Usado no showroom, quando o cliente demonstra interesse em bike ou produto.
 */
export function urlWhatsappVendas(texto?: string) {
  return montarUrlWhatsapp(WHATSAPP_VENDAS, texto);
}

/** Monta a URL do WhatsApp com número internacional e mensagem opcional. */
function montarUrlWhatsapp(numero: string, texto?: string) {
  const base = `https://wa.me/${numero}`;
  if (!texto?.trim()) return base;
  return `${base}?text=${encodeURIComponent(texto)}`;
}
