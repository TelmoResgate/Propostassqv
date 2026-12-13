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
    return sendProposalEmailServer({
      to: data.to,
      subject: data.subject,
      restaurant: data.restaurant,
      contactName: data.contactName,
      proposalUrl: data.proposalUrl,
      customMessage: data.customMessage,
      useTestSender: data.useTestSender,
    });
  });
