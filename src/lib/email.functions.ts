import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { sendProposalEmailServer } from "./email.server";

export const sendProposalEmailFn = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        to: z.string().email("Endereço de e-mail inválido"),
        subject: z.string().min(3).optional(),
        restaurant: z.string().min(1),
        contactName: z.string().nullable().optional(),
        proposalUrl: z.string().url("URL de proposta inválido"),
        customMessage: z.string().optional(),
        useTestSender: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    // Validação de segurança no servidor via supabaseAdmin
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
