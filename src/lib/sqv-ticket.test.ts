import { describe, expect, it } from "vitest";
import { computeLoss, computeStrategy, normalizeCalc, withCommission, withPlatformMarkup } from "./sqv";

const scenario = (commission: number, platformMarkup = 12.5) => normalizeCalc({
  orderTicket: 20,
  commission,
  lossCommission: commission,
  platformMarkup,
  markupAdjusted: true,
  orders: 600,
  transfer: 30,
  monthly: 100.8,
});

describe("ticket médio, carta e sobrepreço partilhados", () => {
  it("ticket 20 €, comissão 30% e sobrepreço 12,5% → carta 17,78 €, perda 3,78 € e recomendado 25,40 €", () => {
    const result = computeLoss(scenario(30));
    expect(result.menuTicket).toBeCloseTo(17.78, 2);
    expect(result.lossPerOrder).toBeCloseTo(3.78, 2);
    expect(result.adjustedPrice).toBeCloseTo(25.4, 2);
  });

  it("com 30% de comissão, um sobrepreço de 42,9% já não apresenta alerta de perda", () => {
    const result = computeLoss(scenario(30, 42.9));
    expect(result.covered).toBe(true);
    expect(result.lossPerOrder).toBe(0);
    expect(result.monthly).toBe(0);
  });

  it("mudar o sobrepreço no primeiro ecrã muda a diferença de receita da estratégia", () => {
    const before = scenario(30);
    const after = withPlatformMarkup(before, 25);
    expect(after.orderTicket).toBe(20);
    expect(after.menuTicket).not.toBe(before.menuTicket);
    expect(computeStrategy(after).strat.revenueDiff).not.toBe(computeStrategy(before).strat.revenueDiff);
  });

  it("mudar a comissão recalcula perda, recomendado e estratégia sem mudar o ticket da carta", () => {
    const before = scenario(30);
    const after = withCommission(before, 25);
    expect(after.menuTicket).toBe(before.menuTicket);
    expect(computeLoss(after).lossPerOrder).not.toBe(computeLoss(before).lossPerOrder);
    expect(computeLoss(after).adjustedPrice).not.toBe(computeLoss(before).adjustedPrice);
    expect(computeStrategy(after).strat.revenueDiff).not.toBe(computeStrategy(before).strat.revenueDiff);
  });

  it("a rentabilidade por produto começa com o ticket médio e só se separa após edição explícita", () => {
    const initial = normalizeCalc({ orderTicket: 20 });
    expect(initial.avgTicket).toBe(20);
    const changed = normalizeCalc({ ...initial, orderTicket: 28 });
    expect(changed.avgTicket).toBe(28);
    const independent = normalizeCalc({ ...changed, avgTicket: 22, avgTicketIndependent: true });
    expect(normalizeCalc({ ...independent, orderTicket: 30 }).avgTicket).toBe(22);
  });
});

describe("a comissão da lead define a perda, o recomendado e o limiar", () => {
  it.each([
    [20, 1.78, 22.22, 25, 25],
    [25, 2.78, 23.7, 33.3333, 33.3],
    [30, 3.78, 25.4, 42.8571, 42.9],
    // O cálculo usa a carta exata (20 / 1,125), sem arredondar 17,78 € antes de dividir.
    [33, 4.38, 26.53, 49.2537, 49.3],
  ])("comissão %i%% → perda e recomendado calculados; alerta desaparece a %f%%", (commission, loss, recommended, exactThreshold, shownThreshold) => {
    const result = computeLoss(scenario(commission));
    expect(result.lossPerOrder).toBeCloseTo(loss, 2);
    expect(result.adjustedPrice).toBeCloseTo(recommended, 2);
    expect(result.breakEvenMarkup).toBeCloseTo(exactThreshold, 3);
    expect(computeLoss(scenario(commission, shownThreshold)).covered).toBe(true);
    if (shownThreshold > 25) expect(computeLoss(scenario(commission, shownThreshold - 0.1)).covered).toBe(false);
  });
});
