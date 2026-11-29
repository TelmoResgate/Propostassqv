import { describe, expect, it } from "vitest";
import { leadHeat, summarize } from "./telemetry";
const base = { opens: 1, joins: 0, seenPct: 0.2, videos: 0, lastAt: 0, now: 0 };
describe("leadHeat", () => {
  it("clique em Aderir é quente", () => expect(leadHeat({ ...base, joins: 1 })).toBe("quente"));
  it("3 aberturas é quente", () => expect(leadHeat({ ...base, opens: 3 })).toBe("quente"));
  it("viu mais de 60% é interessada", () => expect(leadHeat({ ...base, seenPct: 0.7 })).toBe("interessada"));
  it("uma abertura rápida é fria", () => expect(leadHeat(base)).toBe("fria"));
});
it("soma tempo por slide e conta aberturas por sessão", () => {
  const ev = (session_id: string, type: string, slide: string | null, data = {}) => ({ session_id, type, slide, data, created_at: "2026-11-15T00:00:00Z" });
  const s = summarize([ev("a", "open", null), ev("a", "slide", "calculadora", { seconds: 30 }), ev("b", "open", null), ev("b", "slide", "calculadora", { seconds: 15 })], 4);
  expect(s.opens).toBe(2);
  expect(s.slideTime["calculadora"]).toBe(45);
  expect(s.slideViews["calculadora"]).toBe(2);
});
