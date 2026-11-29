import { describe, expect, it, vi } from "vitest";
import { leadHeat, summarize, runBackground } from "./telemetry";
const base = { opens: 1, joins: 0, seenPct: 0.2, videos: 0, lastAt: 0, now: 0 };
it.each(["open", "slide", "link", "join", "discovery"])("executa pedidos lazy de %s", async () => {
  let calls = 0;
  const lazy = { then: <TResult1 = { error: unknown }, TResult2 = never>(resolve?: ((value: { error: unknown }) => TResult1 | PromiseLike<TResult1>) | null, reject?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null) => {
    calls++;
    return Promise.resolve({ error: null }).then(resolve, reject);
  } };
  await runBackground(lazy);
  expect(calls).toBe(1);
});
it("trata erros de API e falhas de rede sem rejeição não tratada", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await runBackground(Promise.resolve({ error: { message: "denied" } }));
    await runBackground(Promise.reject(new Error("offline")));
    expect(log).toHaveBeenCalledTimes(2);
  } finally { log.mockRestore(); }
});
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
