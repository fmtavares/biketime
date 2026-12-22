-- Liga o pedido do showroom a uma cobrança do ASAAS.
-- O status da loja continua separado: pagar não confirma a retirada.

ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS asaas_customer_id text;

COMMENT ON COLUMN public.clientes.asaas_customer_id IS
  'Cliente correspondente no ASAAS. A chave da API não fica no banco.';

ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS asaas_payment_id text,
  ADD COLUMN IF NOT EXISTS asaas_invoice_url text,
  ADD COLUMN IF NOT EXISTS asaas_status text,
  ADD COLUMN IF NOT EXISTS pago_em timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS pedidos_asaas_payment_id_idx
  ON public.pedidos (asaas_payment_id)
  WHERE asaas_payment_id IS NOT NULL;

COMMENT ON COLUMN public.pedidos.asaas_payment_id IS
  'Cobrança no ASAAS. O webhook usa este id para marcar o pagamento.';
COMMENT ON COLUMN public.pedidos.asaas_invoice_url IS
  'Página do ASAAS onde o cliente paga o total já gravado no pedido.';
COMMENT ON COLUMN public.pedidos.asaas_status IS
  'Situação da cobrança no ASAAS. Não substitui o status da loja.';
COMMENT ON COLUMN public.pedidos.pago_em IS
  'Quando o webhook do ASAAS avisou que o pagamento entrou.';
