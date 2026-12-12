import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  MAX_QUESTION_LENGTH,
  MAX_VISITOR_MESSAGES,
  cloneInstructions,
  parseSimulation,
  proposalContext,
  resolveReply,
} from "@/lib/clone";

const input = z.object({
  token: z.string().min(24).max(200),
  session: z.string().regex(/^[\w-]{8,64}$/),
  message: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
  clientMessageId: z.string().regex(/^[\w-]{8,64}$/),
  simulation: z.unknown().optional(),
});
const json = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Streams the clone's answer to a visitor of a proposal; the private token is what authorises the caller. */
export const Route = createFileRoute("/api/proposal-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = input.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ error: "invalid" }, 400);
        const { token, session, message, clientMessageId, simulation: rawSimulation } = parsed.data;
        const { openProposal, ensureConversation, conversationMessages, addMessage, touchConversation } =
          await import("@/lib/clone.server");
        const proposal = await openProposal(token);
        if (!proposal) return json({ error: "expired" }, 404);
        const conversation = await ensureConversation(proposal.meetingId, proposal.leadId, session);
        const before = await conversationMessages(conversation.id);
        if (before.filter((m) => m.role === "user").length >= MAX_VISITOR_MESSAGES)
          return json({ error: "limit" }, 429);
        if (!(await addMessage(conversation.id, "user", message, clientMessageId))) return json({ duplicate: true });
        await touchConversation(conversation.id);
        // While the consultant holds the conversation himself, nothing answers automatically.
        if (conversation.manual) return json({ manual: true });

        const context = proposalContext(proposal.payload, proposal.contactName);
        const simulation = parseSimulation(rawSimulation);
        const { streamResponse } = await import("@lovable.dev/ai-gateway");
        let events;
        try {
          events = await streamResponse({
            model: "openai/gpt-6-astra",
            instructions: cloneInstructions(context, simulation),
            reasoning: { effort: "low" },
            input: [
              ...before
                .slice(-30)
                .map((m) => ({
                  role: m.role === "user" ? ("user" as const) : ("assistant" as const),
                  content: m.content,
                })),
              { role: "user" as const, content: message },
            ],
          });
        } catch (error) {
          console.error("proposal-chat", error instanceof Error ? error.name : "error");
          return json({ error: "unavailable" }, 503);
        }
        const encoder = new TextEncoder();
        const body = new ReadableStream<Uint8Array>({
          async start(controller) {
            let raw = "";
            let sent = 0;
            let visible = false;
            try {
              for await (const event of events) {
                if (event.type !== "response.output_text.delta") continue;
                raw += event.delta;
                // Hold the first characters back until it is clear the answer is not the hand-over mark.
                if (!visible && raw.trimStart().length >= 2) visible = !raw.trimStart().startsWith("[[");
                if (visible) {
                  controller.enqueue(encoder.encode(raw.slice(sent)));
                  sent = raw.length;
                }
              }
            } catch (error) {
              console.error("proposal-chat stream", error instanceof Error ? error.name : "error");
            }
            const reply = resolveReply(raw, context.name);
            try {
              if (reply.text) {
                if (!visible) controller.enqueue(encoder.encode(reply.text));
                await addMessage(conversation.id, "assistant", reply.text);
                await touchConversation(conversation.id, reply.pending ? message : undefined);
              }
            } catch (error) {
              console.error("proposal-chat save", error instanceof Error ? error.message : "error");
            }
            controller.close();
          },
        });
        return new Response(body, {
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
