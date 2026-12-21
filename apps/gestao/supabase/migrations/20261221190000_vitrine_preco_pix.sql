-- Preço promocional, parcelamento e desconto Pix da vitrine.
-- O preço de venda atual permanece: valor_proposto na bike e preco_venda no produto.

ALTER TABLE public.bikes_estoque
  ADD COLUMN IF NOT EXISTS valor_promocional numeric,
  ADD COLUMN IF NOT EXISTS divide_cartao boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS parcelas_max smallint,
  ADD COLUMN IF NOT EXISTS desconto_pix_pct numeric NOT NULL DEFAULT 3;

ALTER TABLE public.bikes_estoque
  DROP CONSTRAINT IF EXISTS bikes_estoque_parcelas_max_check;
ALTER TABLE public.bikes_estoque
  ADD CONSTRAINT bikes_estoque_parcelas_max_check
  CHECK (parcelas_max IS NULL OR parcelas_max BETWEEN 2 AND 12);

ALTER TABLE public.bikes_estoque
  DROP CONSTRAINT IF EXISTS bikes_estoque_desconto_pix_pct_check;
ALTER TABLE public.bikes_estoque
  ADD CONSTRAINT bikes_estoque_desconto_pix_pct_check
  CHECK (desconto_pix_pct >= 0 AND desconto_pix_pct <= 100);

ALTER TABLE public.produtos
  ADD COLUMN IF NOT EXISTS valor_promocional numeric,
  ADD COLUMN IF NOT EXISTS divide_cartao boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS parcelas_max smallint,
  ADD COLUMN IF NOT EXISTS desconto_pix_pct numeric NOT NULL DEFAULT 3;

ALTER TABLE public.produtos
  DROP CONSTRAINT IF EXISTS produtos_parcelas_max_check;
ALTER TABLE public.produtos
  ADD CONSTRAINT produtos_parcelas_max_check
  CHECK (parcelas_max IS NULL OR parcelas_max BETWEEN 2 AND 12);

ALTER TABLE public.produtos
  DROP CONSTRAINT IF EXISTS produtos_desconto_pix_pct_check;
ALTER TABLE public.produtos
  ADD CONSTRAINT produtos_desconto_pix_pct_check
  CHECK (desconto_pix_pct >= 0 AND desconto_pix_pct <= 100);

COMMENT ON COLUMN public.bikes_estoque.valor_promocional IS
  'Preço promocional da vitrine. Só aparece se for maior que zero e menor que o valor proposto.';
COMMENT ON COLUMN public.bikes_estoque.divide_cartao IS
  'Quando verdadeiro, a vitrine mostra o preço do cartão dividido em até parcelas_max.';
COMMENT ON COLUMN public.bikes_estoque.desconto_pix_pct IS
  'Percentual de desconto do Pix sobre o preço do cartão. Zero esconde a linha do Pix.';
COMMENT ON COLUMN public.produtos.valor_promocional IS
  'Preço promocional da vitrine. Só aparece se for maior que zero e menor que o preço de venda.';
COMMENT ON COLUMN public.produtos.divide_cartao IS
  'Quando verdadeiro, a vitrine mostra o preço do cartão dividido em até parcelas_max.';
COMMENT ON COLUMN public.produtos.desconto_pix_pct IS
  'Percentual de desconto do Pix sobre o preço do cartão. Zero esconde a linha do Pix.';

-- Colunas novas no final, para o CREATE OR REPLACE VIEW aceitar a troca.
CREATE OR REPLACE VIEW public.loja_bikes AS
SELECT
  id,
  marca,
  modelo,
  ano,
  tamanho,
  cor,
  categoria,
  condicao,
  valor_proposto,
  foto_completa,
  observacoes_tecnicas,
  valor_mercado,
  valor_promocional,
  divide_cartao,
  parcelas_max,
  desconto_pix_pct
FROM public.bikes_estoque
WHERE visivel_ecommerce = true
  AND status = 'em_estoque';

COMMENT ON VIEW public.loja_bikes IS
  'Catálogo público do showroom (/loja). Filtra bikes_estoque elegíveis.';

GRANT SELECT ON public.loja_bikes TO anon, authenticated;

CREATE OR REPLACE VIEW public.loja_produtos AS
SELECT
  p.id,
  p.nome,
  COALESCE(m.nome, p.marca) AS marca,
  p.modelo,
  c.nome AS categoria,
  c.slug AS categoria_slug,
  p.descricao,
  p.preco_venda,
  p.fotos,
  p.observacoes,
  p.valor_mercado,
  p.valor_promocional,
  p.divide_cartao,
  p.parcelas_max,
  p.desconto_pix_pct
FROM public.produtos p
LEFT JOIN public.produto_categorias c ON c.id = p.categoria_id
LEFT JOIN public.produto_marcas m ON m.id = p.marca_id
WHERE p.ativo = true
  AND p.visivel_ecommerce = true
  AND p.bike_estoque_id IS NULL;

COMMENT ON VIEW public.loja_produtos IS
  'Catálogo público de acessórios do showroom (/loja). Bikes ficam em loja_bikes.';

GRANT SELECT ON public.loja_produtos TO anon, authenticated;
