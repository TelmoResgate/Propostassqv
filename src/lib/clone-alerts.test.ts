import { describe, expect, it } from "vitest";
import { chatInLast24Hours, cloneAlertsByLead, hasPendingQuestion, MANUAL_REPLY_PATCH, pendingFirst } from "./clone-alerts";
const now = Date.parse("2026-12-12T15:00:00Z");
const conversation = (id: string, pending_question: string | null, updated_at: string) => ({ id, lead_id: "lead", pending_question, updated_at });
describe("alertas do Clone", () => {
  it("só considera perguntas não vazias pendentes", () => {
    expect(hasPendingQuestion({ pending_question: "Qual equipamento?" })).toBe(true);
    expect(hasPendingQuestion({ pending_question: "  " })).toBe(false);
    expect(hasPendingQuestion({ pending_question: null })).toBe(false);
  });
  it("conserva uma pergunta de uma conversa antiga mesmo havendo outra recente", () => {
    const result = cloneAlertsByLead([
      conversation("old", "Preciso de ajuda", "2026-12-10T10:00:00Z"),
      conversation("new", null, "2026-12-12T14:00:00Z"),
      conversation("other", "Outra questão", "2026-12-11T12:00:00Z"),
    ], now).get("lead");
    expect(result?.pending.map((c) => c.id)).toEqual(["old", "other"]);
    expect(result?.recent).toBe(true);
    expect(result?.lastAt).toBe("2026-12-12T14:00:00Z");
  });
  it("24h exclui datas antigas, inválidas e futuras", () => {
    expect(chatInLast24Hours("2026-12-11T15:00:01Z", now)).toBe(true);
    expect(chatInLast24Hours("2026-12-11T15:00:00Z", now)).toBe(false);
    expect(chatInLast24Hours("2026-12-12T16:00:00Z", now)).toBe(false);
    expect(chatInLast24Hours("invalid", now)).toBe(false);
    expect(chatInLast24Hours(null, now)).toBe(false);
  });
  it("uma pendente vem antes de uma lead sem perguntas independentemente da pontuação", () => {
    const rows = [{ pending: 0, score: 100 }, { pending: 1, score: 0 }];
    expect(rows.sort((a, b) => pendingFirst(a.pending, b.pending) || b.score - a.score)[0]?.pending).toBe(1);
    expect(pendingFirst(1, 2)).toBe(0);
  });
  it("responder como Telmo assume a conversa e resolve a pergunta", () => {
    expect(MANUAL_REPLY_PATCH).toEqual({ manual: true, handoff: false, pending_question: null });
  });
});
