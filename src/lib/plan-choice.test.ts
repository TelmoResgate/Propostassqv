import { describe, expect, it } from "vitest";
import { PLAN_KEY, RES_KEY, planChoice, planChoicePatch } from "./journey";
import { computeConfiguredBudget, hasOnlineStore, normalizeCalc, reservationUpgrade, setupForPlan } from "./sqv";

const plans = [
  { id: "S1", monthly: 56.2, setup_fee: 159.9 },
  { id: "S2", monthly: 100.8, setup_fee: 399.9 },
  { id: "S3", monthly: 129.9, setup_fee: 399.9 },
];
const extras = [
  { id: "multi", name: "SQV Multi", price: 14.9, unit: null },
  { id: "mesa", name: "QR Code Mesa", price: 49.9, unit: null },
  { id: "qr_multi", name: "QR Code Multi", price: 14.9, unit: null },
  { id: "reservas", name: "Sistema de Reservas", price: 49.9, unit: null },
  { id: "reservas_multi", name: "Reservas Multi", price: 14.9, unit: null },
];
const s3 = plans[2]!;
const one = { kind: "single" as const, nifs: [{ name: "NIF 1", locations: 1 }] };
const calc = normalizeCalc({ nifs: [1], reservationLocations: ["0:0"] });
const uses = { [RES_KEY]: "sim" };

describe("plano sugerido e plano escolhido", () => {
  it("começa no plano da reunião e mantém a sugestão das respostas", () => {
    const c = planChoice(uses, s3, plans, calc, one);
    expect(c.plan?.id).toBe("S3");
    expect(c.suggestedId).toBe("S3");
    expect(c.ownChoice).toBe(false);
  });
  it("a lead muda de plano sem mexer na sugestão nem nas respostas", () => {
    const answers = { ...uses, ...planChoicePatch("S2", s3) };
    const c = planChoice(answers, s3, plans, calc, one);
    expect(c.plan?.id).toBe("S2");
    expect(c.suggestedId).toBe("S3");
    expect(answers[RES_KEY]).toBe("sim");
    // S2 chosen by the lead: no reservations add-on is pushed into the budget.
    expect(c.calc.reservationLocations).toEqual([]);
    expect(c.wantedReservations).toEqual(["0:0"]);
    expect(computeConfiguredBudget(c.calc, c.plan!, extras).monthlyTotal).toBe(100.8);
  });
  it("voltar ao plano sugerido repõe o orçamento anterior", () => {
    const back = planChoice({ ...uses, ...planChoicePatch("S2", s3), ...planChoicePatch("S3", s3) }, s3, plans, calc, one);
    expect(back.plan?.id).toBe("S3");
    expect(back.calc.reservationLocations).toEqual(["0:0"]);
    expect(computeConfiguredBudget(back.calc, back.plan!, extras).monthlyTotal).toBe(129.9);
  });
  it("uma alteração posterior do comercial anula a escolha da lead", () => {
    const answers = { ...uses, ...planChoicePatch("S1", s3) };
    expect(planChoice(answers, plans[1]!, plans, calc, one).plan?.id).toBe("S2");
    expect(planChoice({ ...answers, [PLAN_KEY]: "" }, s3, plans, calc, one).plan?.id).toBe("S3");
  });
  it("S2 escolhido pelo comercial mantém as reservas configuradas", () => {
    const c = planChoice(uses, plans[1]!, plans, calc, one);
    expect(computeConfiguredBudget(c.calc, c.plan!, extras).monthlyTotal).toBe(150.7);
  });
});

describe("nota do S2 com reservas", () => {
  it("um restaurante: 150,70 € no S2 com reservas contra 129,90 € no S3", () => {
    expect(reservationUpgrade(calc, ["0:0"], plans, extras)).toEqual({ withAddon: 150.7, bundled: 129.9, saving: 20.8 });
  });
  it("dois restaurantes com reservas: 165,60 € contra 144,80 €", () => {
    expect(reservationUpgrade(normalizeCalc({ nifs: [2] }), ["0:0", "0:1"], plans, extras)).toEqual({ withAddon: 165.6, bundled: 144.8, saving: 20.8 });
  });
  it("não aparece sem restaurantes com reservas nem sem poupança", () => {
    expect(reservationUpgrade(calc, [], plans, extras)).toBeNull();
    expect(reservationUpgrade(calc, ["0:0"], [plans[1]!, { ...s3, monthly: 160 }], extras)).toBeNull();
  });
});

describe("regras por plano", () => {
  it("só o S1 fica sem loja online", () => {
    expect(plans.map((p) => hasOnlineStore(p.id))).toEqual([false, true, true]);
  });
  it("a adesão de outro plano mantém a proporção da adesão da reunião", () => {
    expect(setupForPlan(399.9, 399.9, 159.9, 1, 1)).toBe(159.9);
    expect(setupForPlan(279.93, 399.9, 159.9, 1, 1)).toBe(111.93);
    expect(setupForPlan(399.9, 399.9, 399.9, 1, 2)).toBe(799.8);
    expect(setupForPlan(null, 399.9, 159.9, 1, 1)).toBeNull();
  });
});
