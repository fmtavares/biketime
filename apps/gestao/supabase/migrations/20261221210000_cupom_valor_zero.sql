-- Cupom com valor zero registra a venda e não aplica desconto.

ALTER TABLE public.cupons DROP CONSTRAINT cupons_valor_check;
ALTER TABLE public.cupons
  ADD CONSTRAINT cupons_valor_check CHECK (valor >= 0);

COMMENT ON COLUMN public.cupons.valor IS
  'Desconto do cupom. Zero é válido e não reduz o pedido; o código continua no registro da venda.';
