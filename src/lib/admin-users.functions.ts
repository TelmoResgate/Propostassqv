import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type SetPasswordInput = {
  userId: string;
  password: string;
};

export const adminSetUserPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: SetPasswordInput) => {
    const userId = typeof input?.userId === "string" ? input.userId.trim() : "";
    const password = typeof input?.password === "string" ? input.password : "";

    if (!userId) {
      throw new Error("Utilizador inválido.");
    }
    if (password.length < 6) {
      throw new Error("A palavra-passe deve ter pelo menos 6 carateres.");
    }

    return { userId, password };
  })
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });

    if (roleError || !isAdmin) {
      throw new Error("Apenas administradores podem definir palavras-passe.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      password: data.password,
    });

    if (error) {
      throw new Error("Não foi possível atualizar a palavra-passe: " + error.message);
    }

    return { ok: true };
  });
