import { describe, expect, it } from "vitest";
import { billingPrice, computeScenario, computeStrategy, CALC_DEFAULTS, computeBudget, computeLoss, computeProfit, computeSavings, normalizeCalc, planMonthly, recommendModules, recommendPlan, withMenuTicket } from "./sqv";

describe("preços mensais e trimestrais do catálogo", () => {
  it.each([
    ["S1", 56.2, 160.17],
    ["S2", 100.8, 287.28],
    ["S3", 129.9, 370.22],
  ])("%s mostra os valores guardados sem recalcular o trimestre", (_id, monthly, quarterly) => {
    const plan = { monthly, quarterly };
    expect(billingPrice(plan, "monthly")).toBe(monthly);
    expect(billingPrice(plan, "quarterly")).toBe(quarterly);
    expect(plan.monthly).toBe(monthly);
  });
  it("não inventa preço trimestral quando não está definido", () => {
    expect(billingPrice({ monthly: 56.2, quarterly: null }, "quarterly")).toBeNull();
  });
});

describe("recomendação de plano", () => {
  it("delivery/takeaway → S2", () => expect(recommendPlan(["comissoes"], ["delivery"]).plan).toBe("S2"));
  it("delivery + reservas → S3", () => expect(recommendPlan(["comissoes", "reservas"], []).plan).toBe("S3"));
  it("só website e reservas → S1", () => expect(recommendPlan(["website", "reservas"], []).plan).toBe("S1"));
});

describe("calculadora", () => {
  it.each([
    ["A", 100, 0, 1202.10, 14425.20],
    ["B", 85, 0, 1985.63, 23827.55],
    ["C", 85, 15, 1202.10, 14425.20],
  ])("teste %s: benefício mensal e anual", (_name, platformPrice, discount, monthly, annual) => {
    const r = computeSavings({ revenue: 11100, commission: 30, transfer: 40, platformPrice, discount, monthly: 129.90 });
    expect(Number(r.diff.toFixed(2))).toBe(monthly);
    expect(Number(r.annual.toFixed(2))).toBe(annual);
  });
  it("comissões evitadas são 1332€", () => expect(computeSavings({ revenue: 11100, transfer: 40 }).avoided).toBe(1332));
  it("promoção de 15% no cenário C custa 783,53€", () => expect(computeSavings({ revenue: 11100, transfer: 40, platformPrice: 85, discount: 15 }).promotions).toBeCloseTo(783.5294117647));
  it("valores predefinidos: comissão 30, migração 30, preço 100, desconto 0", () => {
    expect(CALC_DEFAULTS.commission).toBe(30);
    expect(CALC_DEFAULTS.transfer).toBe(30);
    expect(CALC_DEFAULTS.platformPrice).toBe(100);
    expect(CALC_DEFAULTS.discount).toBe(0);
  });
  it.each([
    ["transfer", -1, 0], ["transfer", 101, 100],
    ["platformPrice", 69, 70], ["platformPrice", 151, 150],
    ["discount", -1, 0], ["discount", 31, 30],
  ] as const)("limite %s: %s → %s", (key, input, expected) => {
    expect(normalizeCalc({ [key]: input })[key]).toBe(expected);
  });
  it("aceita comissão e migração zero", () => {
    expect(normalizeCalc({ commission: 0, transfer: 0 }).commission).toBe(0);
    expect(computeSavings({ revenue: 11100, transfer: 0, monthly: 129.9 }).diff).toBe(-129.9);
  });
  it("mensalidade vem do plano mais duas lojas do catálogo", () => expect(planMonthly(129.9, 14.9, 2)).toBe(159.7));
  it("preço ajustado cobre a comissão, canal próprio aplica o desconto", () => {
    const r = computeSavings({ ...withMenuTicket({ orderTicket: 100 }, 100), commission: 30, discount: 15 });
    expect(r.futurePlatformPrice).toBeCloseTo(142.857142857);
    expect(r.ownPrice).toBe(85);
    expect(r.customerSavingPct).toBeCloseTo(40.5);
  });
  it("6000€ a 30% com 50% transferido e S2 100,80€", () => {
    const r = computeSavings({ revenue: 6000, commission: 30, transfer: 50, monthly: 100.8 });
    expect(r.avoided).toBe(900);
    expect(r.diff).toBeCloseTo(799.2);
    expect(r.annual).toBeCloseTo(9590.4);
  });
});

describe("módulos", () => {
  it("ordena todos os ativos por sort, excluindo apenas os inativos por defeito", () => {
    expect(recommendModules([], [], 1, [
      { id: "loja", needs: [], sort: 3, active: true },
      { id: "inativo", needs: [], sort: 2, active: false },
      { id: "mundo", needs: [], sort: 1, active: true },
    ])).toEqual(["mundo", "loja", "calculadora", "estrategia", "lucro", "plano", "fim"]);
  });
  const mods = [
    { id: "comissoes", needs: ["comissoes"], sort: 1, active: true },
    { id: "reservas", needs: ["reservas"], sort: 7, active: true },
  ];
  it("inclui toda a Biblioteca antes do orçamento independentemente das necessidades", () => {
    const d = recommendModules(["comissoes"], [], 1, mods);
    expect(d[0]).toBe("comissoes");
    expect(d.at(-1)).toBe("fim");
    expect(d).toContain("calculadora");
    expect(d).toContain("reservas");
  });
});

describe("orçamento multi-NIF", () => {
  it("NIF1 com 2 locais e NIF2 com 1: 57,85€/loc, 100,80€, adesão 799,80€, média 72,17€", () => {
    const b = computeBudget([2, 1], 100.8, 399.9, 14.9);
    expect(b.groups[0]).toMatchObject({ total: 115.7, perLocation: 57.85 });
    expect(b.groups[1]).toMatchObject({ total: 100.8, perLocation: 100.8 });
    expect(b.setupTotal).toBe(799.8);
    expect(b.monthlyTotal).toBe(216.5);
    expect(b.averagePerLocation).toBe(72.17);
  });
  it("3 NIFs (2,1,1): adesão 1199,70€ e 317,30€/mês", () => {
    const b = computeBudget([2, 1, 1], 100.8, 399.9, 14.9);
    expect(b.setupTotal).toBe(1199.7);
    expect(b.monthlyTotal).toBe(317.3);
  });
  it("3 locais no mesmo NIF: 43,53€ por localização", () => expect(computeBudget([3], 100.8, 399.9, 14.9).groups[0]!.perLocation).toBe(43.53));
});

describe("perda por preços incorretos", () => {
  it("carta 20€, plataformas 20€, comissão 30%, 500 pedidos: 6€/pedido, 3000€/mês, 36000€/ano", () => {
    const l = computeLoss({ ...withMenuTicket({ orderTicket: 20 }, 20), lossCommission: 30, orders: 500 });
    expect(l.lossPerOrder).toBeCloseTo(6);
    expect(l.monthly).toBeCloseTo(3000);
    expect(l.annual).toBeCloseTo(36000);
    expect(l.adjustedPrice).toBeCloseTo(28.5714, 3);
  });
  it("comissão limitada a 40%", () => expect(normalizeCalc({ lossCommission: 55 }).lossCommission).toBe(40));
});

describe("preço de venda SQV e lucro do canal próprio", () => {
  it("poupança usa o ticket real: carta 20€, plataformas 26€, comissão 30%", () => {
    const r = computeSavings({ ...withMenuTicket({ orderTicket: 26 }, 20), commission: 30 });
    expect(r.futurePlatformPrice).toBeCloseTo(28.5714, 3);
    expect(r.ownPrice).toBe(20);
    expect(r.customerSavingCurrent).toBe(6);
  });
  it("desconto incide sobre o preço de venda SQV (110% e 10% → 19,80€)", () => {
    expect(computeSavings({ ...withMenuTicket({ orderTicket: 20 }, 20), sqvPrice: 110, discount: 10 }).ownPrice).toBeCloseTo(19.8);
  });
  it("preço SQV acima da carta aumenta o recebido no canal próprio", () => {
    const a = computeSavings({ revenue: 10000, transfer: 50, sqvPrice: 100 });
    const b = computeSavings({ revenue: 10000, transfer: 50, sqvPrice: 110 });
    expect(b.futureOwn).toBeCloseTo(a.futureOwn * 1.1);
  });
  it("9000€ fixos, ticket 15€, food cost 30% → 33 refeições/dia em 26 dias", () => {
    const p = computeProfit({ fixedCosts: 9000, avgTicket: 15, foodCost: 30, openDays: 26 });
    expect(p.margin).toBeCloseTo(10.5);
    expect(Math.ceil(p.breakEvenDay)).toBe(33);
    expect(Math.ceil(p.breakEvenDayMinus1)).toBe(36);
  });
  it("+10 pedidos/dia dão 2730€/mês de margem", () => {
    expect(computeProfit({ avgTicket: 15, foodCost: 30, openDays: 26, extraOrders: 10 }).extraProfit).toBeCloseTo(2730);
  });
});

describe("estratégia sincronizada", () => {
  const base = { ...withMenuTicket({ orderTicket: 26 }, 20), lossCommission: 30, orders: 300, transfer: 40, monthly: 100.8 };
  it("faturação = pedidos × ticket médio", () => expect(computeScenario(base).revenue).toBe(7800));
  it("cenário de referência ignora preço SQV e desconto", () => {
    const r = computeStrategy({ ...base, sqvPrice: 110, discount: 10 });
    // 3120 transferidos; líquido plataformas 2184; equivalente carta 3120/1.3
    expect(r.base.currentNet).toBeCloseTo(2184);
    expect(r.base.futureOwn).toBeCloseTo(3120 / 1.3);
    expect(r.base.diff).toBeCloseTo(3120 / 1.3 - 2184 - 100.8);
  });
  it("preço SQV 105% com 10% desconto em 13,90 € dá 13,14 €", () => {
    expect(computeStrategy({ ...withMenuTicket({ orderTicket: 13.9 }, 13.9), sqvPrice: 105, discount: 10 }).final).toBeCloseTo(13.1355);
  });
  it("poupança face ao preço atual nunca aparece positiva quando o cliente paga mais", () => {
    const r = computeStrategy({ ...withMenuTicket({ orderTicket: 20 }, 20), sqvPrice: 120 });
    expect(r.vsCurrent.eur).toBeLessThan(0);
  });
});

import { computeMarkup } from "./sqv";
describe("margem x markup", () => {
  it("5 € compra, 15 € venda: lucro 10 €, margem 66,7%, markup 200%", () => {
    const m = computeMarkup({ costPrice: 5, salePrice: 15, commission: 30 });
    expect(m.profit).toBe(10);
    expect(m.marginPct).toBeCloseTo(66.67, 1);
    expect(m.markupPct).toBe(200);
    expect(m.platformProfit).toBeCloseTo(5.5, 5);
  });
  it("prejuízo nas plataformas fica vermelho", () => {
    expect(computeMarkup({ costPrice: 12, salePrice: 15, commission: 30 }).tone).toBe("bad");
  });
  it("preço marketplace começa igual à carta e acompanha alterações até ser editado", () => {
    expect(normalizeCalc({ salePrice: 18 }).unitPlatformPrice).toBe(18);
    const saved = normalizeCalc({ salePrice: 15, unitPlatformPrice: 22, unitPlatformIndependent: true });
    expect(normalizeCalc({ ...saved, salePrice: 18 }).unitPlatformPrice).toBe(22);
  });
  it("sem comissão e preços iguais os canais têm paridade", () => {
    const m = computeMarkup({ costPrice: 5, salePrice: 15, commission: 0 });
    expect(m.platformProfit).toBe(m.profit);
    expect(m.platformMarginPct).toBe(m.marginPct);
    expect(m.platformMarkupPct).toBe(m.markupPct);
  });
  it("15€ na carta e comissão 25% exigem 20€ para equilíbrio exato", () => {
    const m = computeMarkup({ costPrice: 5, salePrice: 15, commission: 25, unitPlatformPrice: 20, unitPlatformIndependent: true });
    expect(m.equilibriumPrice).toBe(20);
    expect(m.platformProfit).toBe(10);
    expect(m.platformMarginPct).toBe(50);
    expect(m.platformMarkupPct).toBe(200);
  });
  it.each([15, 20, 25, 30, 35])("equilíbrio preserva lucro com comissão %s%%", (commission) => {
    const base = computeMarkup({ salePrice: 15, costPrice: 5, commission });
    const m = computeMarkup({ salePrice: 15, costPrice: 5, commission, unitPlatformPrice: base.equilibriumPrice, unitPlatformIndependent: true });
    expect(m.platformProfit).toBeCloseTo(10, 10);
  });
  it("alerta vermelho quando qualquer canal tem lucro negativo", () => {
    const m = computeMarkup({ costPrice: 16, salePrice: 15, commission: 30 });
    expect(m.ownLoss).toBe(true);
    expect(m.platformLoss).toBe(true);
    expect(m.marginPct).toBeLessThan(0);
    expect(m.platformMarginPct).toBeLessThan(0);
    expect(m.tone).toBe("bad");
  });
  it.each([[4.8, "good"], [6, "fair"], [7, "warn"], [12, "bad"]] as const)("mantém diagnóstico em quatro patamares: custo %s", (costPrice, tone) => {
    expect(computeMarkup({ costPrice, salePrice: 15, commission: 30 }).tone).toBe(tone);
  });
  it("preço e custo zero não produzem percentagens infinitas", () => {
    const m = computeMarkup({ costPrice: 0, salePrice: 0 });
    expect(m.marginPct).toBe(0);
    expect(m.platformMarkupPct).toBe(0);
    expect(m.equilibriumPrice).toBe(0);
  });
});

import { adherenceByMonth, confirmedAt, type AdherenceActivity, type AdherenceLead } from "./sqv";

const NOW = new Date("2026-11-29T12:00:00");
const lead = (id: string, status: string, updated_at: string): AdherenceLead => ({ id, status, updated_at });
const estado = (lead_id: string, label: string, created_at: string): AdherenceActivity => ({
  lead_id, type: "estado", description: `Estado alterado para ${label}`, created_at,
});

describe("adesões confirmadas por mês", () => {
  it("confirmação registada a 10 de novembro conta neste mês", () => {
    const leads = [lead("a", "confirmada", "2026-11-10T09:00:00")];
    const acts = [estado("a", "Adesão Confirmada", "2026-11-10T09:00:00")];
    expect(adherenceByMonth(leads, acts, NOW)).toEqual({ thisMonth: 1, lastMonth: 0, total: 1 });
  });
  it("confirmada em outubro mas editada em novembro conta no mês passado", () => {
    const leads = [lead("b", "confirmada", "2026-11-20T09:00:00")];
    const acts = [estado("b", "Adesão Confirmada", "2026-10-05T09:00:00")];
    expect(adherenceByMonth(leads, acts, NOW)).toEqual({ thisMonth: 0, lastMonth: 1, total: 1 });
  });
  it("sem registo de mudança de estado usa a última edição da lead", () => {
    const leads = [lead("c", "confirmada", "2026-11-02T09:00:00")];
    expect(adherenceByMonth(leads, [], NOW)).toEqual({ thisMonth: 1, lastMonth: 0, total: 1 });
  });
  it("lead ainda não confirmada não conta", () => {
    const leads = [lead("d", "proposta", "2026-11-02T09:00:00")];
    expect(adherenceByMonth(leads, [], NOW)).toEqual({ thisMonth: 0, lastMonth: 0, total: 0 });
    expect(confirmedAt(lead("d", "proposta", "2026-11-02T09:00:00"), [])).toBeNull();
  });
  it("reconfirmação usa a mudança de estado mais recente", () => {
    const leads = [lead("e", "confirmada", "2026-11-02T09:00:00")];
    const acts = [
      estado("e", "Adesão Confirmada", "2026-10-01T09:00:00"),
      estado("e", "Não Avançou", "2026-10-20T09:00:00"),
      estado("e", "Adesão Confirmada", "2026-11-03T09:00:00"),
    ];
    expect(confirmedAt(leads[0]!, acts)).toBe("2026-11-03T09:00:00");
    expect(adherenceByMonth(leads, acts, NOW)).toEqual({ thisMonth: 1, lastMonth: 0, total: 1 });
  });
  it("mês transfronteiriço: dezembro compara com novembro", () => {
    const leads = [
      lead("f", "confirmada", "2026-12-02T09:00:00"),
      lead("g", "confirmada", "2026-11-28T09:00:00"),
    ];
    const acts = [estado("f", "Adesão Confirmada", "2026-12-02T09:00:00"), estado("g", "Adesão Confirmada", "2026-11-28T09:00:00")];
    expect(adherenceByMonth(leads, acts, new Date("2026-12-15T12:00:00"))).toEqual({ thisMonth: 1, lastMonth: 1, total: 2 });
  });
});
