import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fetchProposalPublicMeta } from "./proposal-meta.server";

export const getPublicProposalMeta = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ token: z.string() }).parse(input))
  .handler(async ({ data }) => {
    return fetchProposalPublicMeta(data.token);
  });
