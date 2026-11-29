import { describe, expect, it } from "vitest";
import { deckFromPublic } from "./deck";

describe("catálogo público", () => {
  it("preserva todos os planos e preços trimestrais validados do payload", () => {
    const plans = [
      { id: "S1", monthly: 56.2, quarterly: 160.17, setup_fee: 159.9 },
      { id: "S2", monthly: 100.8, quarterly: 287.28, setup_fee: 399.9 },
      { id: "S3", monthly: 129.9, quarterly: 370.22, setup_fee: 399.9 },
    ];
    const result = deckFromPublic({ plans, plan: plans[1], calc: { monthly: 100.8 } });
    expect(result.data.plans).toEqual(plans);
    expect(result.data.plan?.id).toBe("S2");
    expect(result.data.calc.monthly).toBe(100.8);
  });
  it("não adiciona preços fictícios a ligações sem catálogo", () => {
    expect(deckFromPublic({}).data.plans).toEqual([]);
  });
});