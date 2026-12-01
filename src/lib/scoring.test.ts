import { describe, expect, it } from "vitest";
import { decayFactor, leadIntent, NO_ENGAGEMENT, scoreLead, temperature, type Engagement, type Intent } from "./scoring";

const now = new Date("2026-12-01T09:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const none: Intent = { ownNumbers: false, ownPlan: false, includedService: false, validated: false };
const engaged = (lastDays: number, extra: Partial<Engagement> = {}): Engagement => ({ ...NO_ENGAGEMENT, sessions: 3, lastAt: daysAgo(lastDays), decisionSeconds: 400, ...extra });
const all: Intent = { ownNumbers: true, ownPlan: true, includedService: true, validated: true };

describe("decaimento temporal", () => {
  it("sem interações há 3 dias perde 10%, há 7 dias perde 25%, há 14 dias perde 50%", () => {
    expect(decayFactor(2)).toBe(1);
    expect(decayFactor(3)).toBe(0.9);
    expect(decayFactor(7)).toBe(0.75);
    expect(decayFactor(14)).toBe(0.5);
  });
  it("a mesma lead desce no ranking à medida que o tempo passa", () => {
    const fresh = scoreLead(engaged(0), all, now).score;
    const week = scoreLead(engaged(8), all, now).score;
    const old = scoreLead(engaged(20), all, now).score;
    expect(fresh).toBeGreaterThan(week);
    expect(week).toBeGreaterThan(old);
  });
  it("uma lead antiga muito envolvida não fica acima de 50", () => {
    expect(scoreLead(engaged(20, { joins: 1, videos: 2 }), all, now).score).toBeLessThanOrEqual(50);
  });
});

describe("temperatura", () => {
  it("a ferver 80-100, quente 60-79, morno 40-59, frio abaixo de 40", () => {
    expect(temperature(100)).toBe("a_ferver");
    expect(temperature(80)).toBe("a_ferver");
    expect(temperature(79)).toBe("quente");
    expect(temperature(60)).toBe("quente");
    expect(temperature(59)).toBe("morno");
    expect(temperature(40)).toBe("morno");
    expect(temperature(39)).toBe("frio");
  });
});

describe("prioridade da lead", () => {
  it("quem nunca abriu a proposta fica com 0", () => {
    const p = scoreLead(NO_ENGAGEMENT, none, now);
    expect(p.score).toBe(0);
    expect(p.temperature).toBe("frio");
  });
  it("fica sempre entre 0 e 100", () => {
    const p = scoreLead(engaged(0, { joins: 3, videos: 5, reactivatedAt: daysAgo(3) }), all, now);
    expect(p.score).toBeLessThanOrEqual(100);
    expect(p.score).toBeGreaterThanOrEqual(0);
  });
  it("lead adormecida que reativa o link vai para o topo com alerta", () => {
    const p = scoreLead({ ...NO_ENGAGEMENT, sessions: 1, lastAt: daysAgo(0), reactivatedAt: daysAgo(0) }, none, now);
    expect(p.score).toBeGreaterThanOrEqual(95);
    expect(p.temperature).toBe("a_ferver");
    expect(p.alert).toBe("reativou");
  });
  it("o alerta de reativação termina ao fim de dois dias", () => {
    const p = scoreLead({ ...NO_ENGAGEMENT, sessions: 1, lastAt: daysAgo(3), reactivatedAt: daysAgo(3) }, none, now);
    expect(p.alert).toBeNull();
    expect(p.score).toBeLessThan(95);
  });
  it("clicar em aderir vale mais do que só abrir", () => {
    const base = { ...NO_ENGAGEMENT, sessions: 1, lastAt: daysAgo(0) };
    expect(scoreLead({ ...base, joins: 1 }, none, now).score).toBeGreaterThan(scoreLead(base, none, now).score);
    expect(scoreLead({ ...base, joins: 1 }, none, now).alert).toBe("aderir");
  });
  it("preencher os números e escolher plano aumenta a prioridade", () => {
    const e = engaged(1);
    expect(scoreLead(e, { ...none, ownNumbers: true, ownPlan: true }, now).score).toBeGreaterThan(scoreLead(e, none, now).score);
  });
});

describe("intenção nas respostas da lead", () => {
  it("lê números próprios, plano escolhido e respostas confirmadas", () => {
    const i = leadIntent({ "numeros.atualizado_em": "2026-11-30T10:00:00Z", "plano.escolhido": "s2" }, { responseStatus: "validated" });
    expect(i).toMatchObject({ ownNumbers: true, ownPlan: true, validated: true, includedService: false });
  });
  it("sem respostas não há intenção", () => {
    expect(leadIntent(null, null)).toEqual(none);
  });
});
