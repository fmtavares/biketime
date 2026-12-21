-- Papel do portal do parceiro. O valor novo só pode ser usado depois desta migration.
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'parceiro';
