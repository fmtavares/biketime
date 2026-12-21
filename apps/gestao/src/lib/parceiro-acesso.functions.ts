import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const acessoSchema = z.object({
  parceiroId: z.string().uuid(),
  email: z.string().email("E-mail inválido"),
  password: z.string().min(6, "Senha deve ter pelo menos 6 caracteres"),
});

/**
 * Cria ou redefine o login do parceiro em /parceiros.
 * Só administrador. Não usa o cadastro de usuários da equipe, para o parceiro não virar vendedor.
 */
export const definirAcessoParceiro = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => acessoSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: admin, error: adminErr } = await supabaseAdmin.rpc("has_role", {
      _user_id: userId,
      _role: "admin",
    });
    if (adminErr || admin !== true) {
      return { ok: false as const, error: "Somente o administrador pode liberar o acesso do parceiro" };
    }

    const email = data.email.trim().toLowerCase();
    const { data: parceiro, error: parceiroErr } = await supabaseAdmin
      .from("parceiros")
      .select("id, nome, user_id, email")
      .eq("id", data.parceiroId)
      .maybeSingle();

    if (parceiroErr || !parceiro) {
      return { ok: false as const, error: "Parceiro não encontrado" };
    }

    const { data: outro } = await supabaseAdmin
      .from("parceiros")
      .select("id")
      .ilike("email", email)
      .neq("id", parceiro.id)
      .maybeSingle();
    if (outro) {
      return { ok: false as const, error: "Este e-mail já está em outro parceiro" };
    }

    let authUserId = parceiro.user_id as string | null;

    if (authUserId) {
      const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
        email,
        password: data.password,
        email_confirm: true,
        user_metadata: { full_name: parceiro.nome, tipo: "parceiro" },
      });
      if (updErr) {
        return { ok: false as const, error: updErr.message || "Erro ao atualizar o acesso" };
      }
    } else {
      const { data: perfilExistente } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .ilike("email", email)
        .maybeSingle();

      if (perfilExistente?.id) {
        return {
          ok: false as const,
          error: "Este e-mail já tem conta. Use um e-mail só do parceiro.",
        };
      }

      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: data.password,
        email_confirm: true,
        user_metadata: { full_name: parceiro.nome, tipo: "parceiro" },
      });
      if (createErr || !created.user) {
        return { ok: false as const, error: createErr?.message || "Erro ao criar o acesso" };
      }
      authUserId = created.user.id;
    }

    const { data: papeis } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", authUserId);
    const roles = (papeis ?? []).map((r) => r.role);
    if (roles.some((r) => r === "admin" || r === "vendedor" || r === "tecnico" || r === "cliente")) {
      return { ok: false as const, error: "Este e-mail já pertence à equipe ou a um cliente" };
    }
    if (!roles.includes("parceiro")) {
      await supabaseAdmin.from("user_roles").insert({ user_id: authUserId, role: "parceiro" });
    }

    const { error: linkErr } = await supabaseAdmin
      .from("parceiros")
      .update({ user_id: authUserId, email })
      .eq("id", parceiro.id);
    if (linkErr) {
      return { ok: false as const, error: linkErr.message || "Erro ao vincular o acesso" };
    }

    return { ok: true as const, userId: authUserId };
  });
