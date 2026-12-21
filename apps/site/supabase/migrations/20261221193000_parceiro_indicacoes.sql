-- O parceiro lê os próprios cupons e as vendas deles.
-- O nome do cliente sai só pela função. A ficha do cliente continua da equipe.

DROP POLICY IF EXISTS cupons_read_parceiro ON public.cupons;
CREATE POLICY cupons_read_parceiro
  ON public.cupons
  FOR SELECT
  TO authenticated
  USING (parceiro_id = (SELECT public.parceiro_id_do_usuario()));

COMMENT ON POLICY cupons_read_parceiro ON public.cupons IS
  'O parceiro consulta os cupons ligados a ele. Não cria, não altera e não apaga.';

/**
 * Vendas do showroom do parceiro logado.
 * Devolve o nome do cliente e os itens, sem o restante da ficha.
 * Sem parceiro ativo, não devolve linha.
 */
CREATE OR REPLACE FUNCTION public.indicacoes_do_parceiro()
RETURNS TABLE (
  pedido_id uuid,
  numero integer,
  status text,
  desconto numeric,
  total numeric,
  codigo_cupom text,
  cupom_id uuid,
  created_at timestamptz,
  cliente_nome text,
  itens jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH pid AS (
    SELECT public.parceiro_id_do_usuario() AS id
  )
  SELECT
    p.id,
    p.numero,
    p.status,
    p.desconto,
    p.total,
    p.codigo_cupom,
    p.cupom_id,
    p.created_at,
    c.nome,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', i.id,
            'nome', i.nome,
            'tamanho', i.tamanho,
            'quantidade', i.quantidade
          )
          ORDER BY i.nome
        )
        FROM public.pedido_itens i
        WHERE i.pedido_id = p.id
      ),
      '[]'::jsonb
    )
  FROM public.pedidos p
  JOIN pid ON pid.id IS NOT NULL AND p.parceiro_id = pid.id
  JOIN public.clientes c ON c.id = p.cliente_id
  ORDER BY p.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.indicacoes_do_parceiro() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.indicacoes_do_parceiro() TO authenticated;

COMMENT ON FUNCTION public.indicacoes_do_parceiro() IS
  'Vendas do cupom do parceiro logado, com o nome do cliente e os itens.';
