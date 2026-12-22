/** Situações em que o dinheiro já entrou ou o cartão foi confirmado. */
const STATUS_PAGO = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);

/**
 * Diz se a cobrança do ASAAS já foi paga.
 * O status da loja (aguardando, confirmado, cancelado) fica de fora.
 */
export function pagamentoRecebido(status: string | null | undefined) {
  return STATUS_PAGO.has(status ?? "");
}

/**
 * Texto curto do pagamento para o cliente e para a loja.
 * Sem cobrança, devolve null.
 */
export function textoPagamentoAsaas(status: string | null | undefined, temCobranca: boolean) {
  if (pagamentoRecebido(status)) return "Pago";
  if (status === "REFUNDED") return "Estornado";
  if (status === "OVERDUE") return "Vencido";
  if (temCobranca) return "Aguardando pagamento";
  return null;
}
