-- Showroom: bikes vendidas continuam visíveis para encomenda.
-- Produtos publicados passam a expor o estoque, para o site saber quando oferecer encomenda.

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
  desconto_pix_pct,
  status
FROM public.bikes_estoque
WHERE visivel_ecommerce = true
  AND status IN ('em_estoque', 'vendida');

COMMENT ON VIEW public.loja_bikes IS
  'Catálogo público do showroom (/loja). Inclui bikes em estoque e bikes vendidas ainda divulgadas, para encomenda.';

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
  p.desconto_pix_pct,
  p.estoque_atual
FROM public.produtos p
LEFT JOIN public.produto_categorias c ON c.id = p.categoria_id
LEFT JOIN public.produto_marcas m ON m.id = p.marca_id
WHERE p.ativo = true
  AND p.visivel_ecommerce = true
  AND p.bike_estoque_id IS NULL;

COMMENT ON VIEW public.loja_produtos IS
  'Catálogo público de acessórios do showroom (/loja). Expõe o estoque para compra ou encomenda.';

GRANT SELECT ON public.loja_produtos TO anon, authenticated;
