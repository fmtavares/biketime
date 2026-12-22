-- Guarda o QR Code e o copia e cola do Pix para mostrar na página do pedido.

ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS asaas_pix_payload text,
  ADD COLUMN IF NOT EXISTS asaas_pix_imagem text,
  ADD COLUMN IF NOT EXISTS asaas_pix_expira text;

COMMENT ON COLUMN public.pedidos.asaas_pix_payload IS
  'Código Pix copia e cola devolvido pelo ASAAS.';
COMMENT ON COLUMN public.pedidos.asaas_pix_imagem IS
  'QR Code do Pix em base64, para exibir na página do pedido.';
COMMENT ON COLUMN public.pedidos.asaas_pix_expira IS
  'Validade informada pelo ASAAS para esse QR Code.';
