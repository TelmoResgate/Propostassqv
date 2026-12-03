import { describe, expect, it } from "vitest";
import { computeStrategy, withMenuTicket } from "@/lib/sqv";
import { strategyBenefitState } from "./Slide";

const scenario = { ...withMenuTicket({ orderTicket: 28 }, 21.3), lossCommission: 30, sqvPrice: 100, discount: 0 };

describe("vantagens reais por pedido", () => {
  it("21,30€ vs 28€ mostra 6,70€ de poupança e 23,9%", () => {
    const result = computeStrategy(scenario);
    expect(result.vsCurrent.eur).toBeCloseTo(6.7);
    expect(result.vsCurrent.pct).toBeCloseTo(23.9, 1);
    expect(strategyBenefitState(result).showSaving).toBe(true);
  });
  it("30% de comissão deixa 19,60€ nas plataformas e 21,30€ diretamente: ganho de 1,70€", () => {
    const result = computeStrategy(scenario);
    expect(result.netPerOrderPlatform).toBeCloseTo(19.6);
    expect(result.netPerOrderSqv).toBeCloseTo(21.3);
    expect(strategyBenefitState(result).restaurantGain).toBeCloseTo(1.7);
    expect(strategyBenefitState(result).showGain).toBe(true);
  });
  it.each([21.3, 20])("não anuncia poupança se o preço das plataformas é %s€", (platformTicket) => {
    expect(strategyBenefitState(computeStrategy({ ...scenario, ...withMenuTicket({ orderTicket: platformTicket }, 21.3) })).showSaving).toBe(false);
  });
  it("10% de promoção muda preço final para 19,17€ e poupança para 8,83€", () => {
    const result = computeStrategy({ ...scenario, discount: 10 });
    expect(result.final).toBeCloseTo(19.17);
    expect(result.vsCurrent.eur).toBeCloseTo(8.83);
    expect(strategyBenefitState(result).showSaving).toBe(true);
    expect(strategyBenefitState(result).showGain).toBe(false);
    expect(strategyBenefitState(result).keepsRevenue).toBe(false);
  });
  it("não anuncia ganho por pedido quando a receita é igual nos dois canais", () => {
    const result = computeStrategy({ ...scenario, ...withMenuTicket({ orderTicket: 28 }, 19.6) });
    expect(strategyBenefitState(result).showGain).toBe(false);
    expect(strategyBenefitState(result).keepsRevenue).toBe(true);
  });
});