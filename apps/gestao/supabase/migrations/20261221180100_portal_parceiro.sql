-- Portal do parceiro: login próprio e bikes de venda isoladas.
-- A equipe continua vendo o estoque. O parceiro só mexe nas bikes com o próprio parceiro_id.

ALTER TABLE public.parceiros
  ADD COLUMN IF NOT EXISTS user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS email text;

COMMENT ON COLUMN public.parceiros.user_id IS
  'Login do parceiro em /parceiros. Nulo enquanto a loja ainda não liberou o acesso.';

ALTER TABLE public.bikes_estoque
  ADD COLUMN IF NOT EXISTS parceiro_id uuid REFERENCES public.parceiros(id);

CREATE INDEX IF NOT EXISTS idx_bikes_estoque_parceiro_id
  ON public.bikes_estoque (parceiro_id);

COMMENT ON COLUMN public.bikes_estoque.parceiro_id IS
  'Nulo quando a bike é da loja. Preenchido quando o parceiro cadastrou a bike de venda.';

/**
 * Id do parceiro ativo ligado ao usuário autenticado.
 * SECURITY DEFINER para a política não depender da leitura de parceiros.
 */
CREATE OR REPLACE FUNCTION public.parceiro_id_do_usuario()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id
  FROM public.parceiros p
  WHERE p.user_id = (SELECT auth.uid())
    AND p.ativo = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.parceiro_id_do_usuario() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parceiro_id_do_usuario() TO authenticated;

/**
 * Conta nova: cliente, parceiro ou vendedor.
 * Parceiro não recebe papel de equipe.
 */
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    NEW.email
  )
  ON CONFLICT (id) DO NOTHING;

  IF COALESCE(NEW.raw_user_meta_data->>'tipo', '') = 'cliente' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'cliente')
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSIF COALESCE(NEW.raw_user_meta_data->>'tipo', '') = 'parceiro' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'parceiro')
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'vendedor')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

/**
 * Parceiro não grava custo nem troca o dono da bike.
 * Na inclusão, o parceiro_id fica o do usuário logado.
 */
CREATE OR REPLACE FUNCTION public.proteger_bike_parceiro()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  pid uuid;
BEGIN
  IF (SELECT public.is_staff((SELECT auth.uid()))) THEN
    RETURN NEW;
  END IF;

  pid := public.parceiro_id_do_usuario();
  IF pid IS NULL THEN
    RAISE EXCEPTION 'Somente a equipe ou o parceiro da bike pode gravar esta ficha';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.parceiro_id := pid;
    NEW.created_by := (SELECT auth.uid());
    NEW.custo_bike := 0;
    NEW.frete := 0;
    NEW.seguro := 0;
    NEW.montagem := 0;
    NEW.revisao_inicial := 0;
    NEW.custos_adicionais := 0;
    NEW.valor_minimo := NULL;
    NEW.override_icms_pct := NULL;
    NEW.override_imposto_venda_pct := NULL;
    NEW.override_taxa_financeira_pct := NULL;
    NEW.override_comissao_pct := NULL;
    NEW.override_markup_pct := NULL;
  ELSE
    NEW.parceiro_id := OLD.parceiro_id;
    NEW.created_by := OLD.created_by;
    NEW.custo_bike := OLD.custo_bike;
    NEW.frete := OLD.frete;
    NEW.seguro := OLD.seguro;
    NEW.montagem := OLD.montagem;
    NEW.revisao_inicial := OLD.revisao_inicial;
    NEW.custos_adicionais := OLD.custos_adicionais;
    NEW.valor_minimo := OLD.valor_minimo;
    NEW.override_icms_pct := OLD.override_icms_pct;
    NEW.override_imposto_venda_pct := OLD.override_imposto_venda_pct;
    NEW.override_taxa_financeira_pct := OLD.override_taxa_financeira_pct;
    NEW.override_comissao_pct := OLD.override_comissao_pct;
    NEW.override_markup_pct := OLD.override_markup_pct;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_bike_parceiro ON public.bikes_estoque;
CREATE TRIGGER trg_proteger_bike_parceiro
  BEFORE INSERT OR UPDATE ON public.bikes_estoque
  FOR EACH ROW
  EXECUTE FUNCTION public.proteger_bike_parceiro();

-- Parceiro lê o próprio cadastro (nome na página).
DROP POLICY IF EXISTS parceiros_read_own ON public.parceiros;
CREATE POLICY parceiros_read_own
  ON public.parceiros FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- Estoque: equipe vê tudo; parceiro só as bikes dele.
DROP POLICY IF EXISTS bikes_estoque_read ON public.bikes_estoque;
DROP POLICY IF EXISTS bikes_estoque_read_staff ON public.bikes_estoque;
DROP POLICY IF EXISTS bikes_estoque_read_parceiro ON public.bikes_estoque;
CREATE POLICY bikes_estoque_read_staff
  ON public.bikes_estoque FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));
CREATE POLICY bikes_estoque_read_parceiro
  ON public.bikes_estoque FOR SELECT TO authenticated
  USING (parceiro_id = (SELECT public.parceiro_id_do_usuario()));

DROP POLICY IF EXISTS bikes_estoque_insert_parceiro ON public.bikes_estoque;
CREATE POLICY bikes_estoque_insert_parceiro
  ON public.bikes_estoque FOR INSERT TO authenticated
  WITH CHECK (parceiro_id = (SELECT public.parceiro_id_do_usuario()));

DROP POLICY IF EXISTS bikes_estoque_update_parceiro ON public.bikes_estoque;
CREATE POLICY bikes_estoque_update_parceiro
  ON public.bikes_estoque FOR UPDATE TO authenticated
  USING (parceiro_id = (SELECT public.parceiro_id_do_usuario()))
  WITH CHECK (parceiro_id = (SELECT public.parceiro_id_do_usuario()));

DROP POLICY IF EXISTS bikes_estoque_delete_parceiro ON public.bikes_estoque;
CREATE POLICY bikes_estoque_delete_parceiro
  ON public.bikes_estoque FOR DELETE TO authenticated
  USING (parceiro_id = (SELECT public.parceiro_id_do_usuario()));

-- Catálogo interno: equipe. Parceiro só o espelho da própria bike, exigido pelo trigger.
DROP POLICY IF EXISTS produtos_read ON public.produtos;
DROP POLICY IF EXISTS produtos_read_staff ON public.produtos;
DROP POLICY IF EXISTS produtos_read_parceiro ON public.produtos;
CREATE POLICY produtos_read_staff
  ON public.produtos FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));
CREATE POLICY produtos_read_parceiro
  ON public.produtos FOR SELECT TO authenticated
  USING (
    bike_estoque_id IN (
      SELECT b.id
      FROM public.bikes_estoque b
      WHERE b.parceiro_id = (SELECT public.parceiro_id_do_usuario())
    )
  );

DROP POLICY IF EXISTS produtos_insert_parceiro ON public.produtos;
CREATE POLICY produtos_insert_parceiro
  ON public.produtos FOR INSERT TO authenticated
  WITH CHECK (
    bike_estoque_id IN (
      SELECT b.id
      FROM public.bikes_estoque b
      WHERE b.parceiro_id = (SELECT public.parceiro_id_do_usuario())
    )
  );

DROP POLICY IF EXISTS produtos_update_parceiro ON public.produtos;
CREATE POLICY produtos_update_parceiro
  ON public.produtos FOR UPDATE TO authenticated
  USING (
    bike_estoque_id IN (
      SELECT b.id
      FROM public.bikes_estoque b
      WHERE b.parceiro_id = (SELECT public.parceiro_id_do_usuario())
    )
  )
  WITH CHECK (
    bike_estoque_id IN (
      SELECT b.id
      FROM public.bikes_estoque b
      WHERE b.parceiro_id = (SELECT public.parceiro_id_do_usuario())
    )
  );

DROP POLICY IF EXISTS fin_settings_read ON public.financial_settings;
CREATE POLICY fin_settings_read
  ON public.financial_settings FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));

DROP POLICY IF EXISTS bike_est_obs_read ON public.bike_estoque_observations;
CREATE POLICY bike_est_obs_read
  ON public.bike_estoque_observations FOR SELECT TO authenticated
  USING ((SELECT public.is_staff((SELECT auth.uid()))));

DROP POLICY IF EXISTS bike_est_obs_insert ON public.bike_estoque_observations;
CREATE POLICY bike_est_obs_insert
  ON public.bike_estoque_observations FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (SELECT public.is_staff((SELECT auth.uid())))
  );

-- Foto da bike do parceiro: a pasta do arquivo é o id da bike.
DROP POLICY IF EXISTS bikes_estoque_photos_insert_parceiro ON storage.objects;
CREATE POLICY bikes_estoque_photos_insert_parceiro
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'bikes-estoque-photos'
    AND (storage.foldername(name))[1] IN (
      SELECT b.id::text
      FROM public.bikes_estoque b
      WHERE b.parceiro_id = (SELECT public.parceiro_id_do_usuario())
    )
  );

DROP POLICY IF EXISTS bikes_estoque_photos_update_parceiro ON storage.objects;
CREATE POLICY bikes_estoque_photos_update_parceiro
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'bikes-estoque-photos'
    AND (storage.foldername(name))[1] IN (
      SELECT b.id::text
      FROM public.bikes_estoque b
      WHERE b.parceiro_id = (SELECT public.parceiro_id_do_usuario())
    )
  )
  WITH CHECK (
    bucket_id = 'bikes-estoque-photos'
    AND (storage.foldername(name))[1] IN (
      SELECT b.id::text
      FROM public.bikes_estoque b
      WHERE b.parceiro_id = (SELECT public.parceiro_id_do_usuario())
    )
  );

DROP POLICY IF EXISTS bikes_estoque_photos_delete_parceiro ON storage.objects;
CREATE POLICY bikes_estoque_photos_delete_parceiro
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'bikes-estoque-photos'
    AND (storage.foldername(name))[1] IN (
      SELECT b.id::text
      FROM public.bikes_estoque b
      WHERE b.parceiro_id = (SELECT public.parceiro_id_do_usuario())
    )
  );
