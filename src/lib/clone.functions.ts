import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { chatHistory } from "./clone.server";

export const chatIdentity = z.object({ token: z.string().min(24).max(200), session: z.string().regex(/^[\w-]{8,64}$/) });

/** The visitor's own thread on a proposal: restores it after a reload and brings the consultant's manual replies. */
export const getProposalChat = createServerFn({ method: "GET" })
  .inputValidator((d) => chatIdentity.parse(d))
  .handler(async ({ data }) => chatHistory(data.token, data.session));
