import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sendProposalEmailServer } from "./email.server";

export const sendProposalEmailFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        to: z.string().email("Endereço de e-mail inválido").max(254),
        subject: z.string().min(3).max(200).optional(),
        restaurant: z.string().min(1).max(200),
        contactName: z.string().max(200).nullable().optional(),
        proposalUrl: z
          .string()
          .url("URL de proposta inválido")
          .refine((u) => /^https:\/\//i.test(u), "URL de proposta inválido"),
        customMessage: z.string().max(4000).optional(),
        useTestSender: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    // Só membros da equipa (admin ou consultor) podem enviar propostas por e-mail
    const { data: isStaff, error } = await context.supabase.rpc("is_staff", { _user_id: context.userId });
    if (error || !isStaff) {
      return { success: false, error: "Sem permissão para enviar propostas por e-mail." };
    }
    return sendProposalEmailServer({
      to: data.to,
      restaurant: data.restaurant,
      proposalUrl: data.proposalUrl,
      ...(data.subject !== undefined ? { subject: data.subject } : {}),
      ...(data.contactName !== undefined ? { contactName: data.contactName } : {}),
      ...(data.customMessage !== undefined ? { customMessage: data.customMessage } : {}),
      ...(data.useTestSender !== undefined ? { useTestSender: data.useTestSender } : {}),
    });
  });
