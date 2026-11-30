import { describe, it, expect } from "vitest";
import { compareServiceCost, computeConfiguredBudget, reservationUpgrade } from "./sqv";
import { discoveryCalc, hiddenSlides, includePatch, moduleInterestPatch, moduleSeenPatch, planChoice, planChoicePatch, serviceAnswerPatch, serviceDecision, shownServiceTopics } from "./journey";
import type { Answers } from "./discovery";

const plans = [{ id: "S2", monthly: 100.8, setup_fee: 399.9 }, { id: "S3", monthly: 129.9, setup_fee: 399.9 }];
const s3 = plans[1]!;
const extras = [
  { id: "multi", name: "SQV Multi", price: 14.9, unit: null },
  { id: "mesa", name: "QR Code Mesa", price: 49.9, unit: null },
  { id: "qr_multi", name: "QR Code Multi", price: 14.9, unit: null },
  { id: "reservas", name: "Sistema de Reservas", price: 49.9, unit: null },
  { id: "reservas_multi", name: "Reservas Multi", price: 14.9, unit: null },
];
const one = { nifs: [{ name: "NIF 1", locations: 1 }] };
const modules = [{ id: "m_res", title: "Reservas de mesa sem comissões" }, { id: "m_qr", title: "Peça e pague na mesa, por QR Code" }];
const at = "2026-11-30T00:40:00.000Z";
const total = (answers: Answers) => computeConfiguredBudget(discoveryCalc({}, one, answers), s3, extras).monthlyTotal;
const qrCost = (answers: Answers) => compareServiceCost("mesa", answers, discoveryCalc({}, one, answers), s3, extras, plans);

describe("Já usa / Quer ver", () => {
  it("Sim: mostra o módulo com a comparação e entra no orçamento", () => {
    const answers = { ...serviceAnswerPatch("mesa", "sim", {}, one), "mesa.custo_atual": 39.9 };
    expect(hiddenSlides(answers, modules, one)).toEqual([]);
    expect(qrCost(answers)).toMatchObject({ current: 39.9, monthly: 49.9 });
    expect(total(answers)).toBeCloseTo(179.8);
  });
  it("Não + Sim, quero ver: mostra o módulo, sem comparação e fora do orçamento", () => {
    const answers = { ...serviceAnswerPatch("mesa", "nao", {}, one), ...moduleInterestPatch("mesa", "sim"), "mesa.custo_atual": 39.9 };
    expect(hiddenSlides(answers, modules, one)).toEqual([]);
    expect(qrCost(answers)).toBeNull();
    expect(total(answers)).toBeCloseTo(129.9);
  });
  it("Não + Não: salta o módulo e retira-o do orçamento", () => {
    const included = { ...serviceAnswerPatch("mesa", "sim", {}, one) };
    const answers = { ...included, ...serviceAnswerPatch("mesa", "nao", included, one), ...moduleInterestPatch("mesa", "nao") };
    expect(hiddenSlides(answers, modules, one)).toEqual(["m_qr"]);
    expect(total(answers)).toBeCloseTo(129.9);
  });
  it("respostas antigas com Não continuam a saltar o módulo", () => {
    const old = { "reservas.servico_ativo": "nao", "reservas.jornada": "nao", "reservas.lojas": [] };
    expect(hiddenSlides(old, modules, one)).toEqual(["m_res"]);
    expect(shownServiceTopics(modules, old)).toEqual(["mesa"]);
  });
  it("mudar para Sim e voltar a Não conserva a resposta ao Quer ver", () => {
    const wants = { ...serviceAnswerPatch("mesa", "nao", {}, one), ...moduleInterestPatch("mesa", "sim") };
    const uses = { ...wants, ...serviceAnswerPatch("mesa", "sim", wants, one) };
    const back = { ...uses, ...serviceAnswerPatch("mesa", "nao", uses, one) };
    expect(back["mesa.quer_ver"]).toBe("sim");
    expect(hiddenSlides(back, modules, one)).toEqual([]);
    expect(total(back)).toBeCloseTo(129.9);
  });
});

describe("ver o módulo não é incluí-lo no orçamento", () => {
  const wants: Answers = { ...serviceAnswerPatch("mesa", "nao", {}, one), ...moduleInterestPatch("mesa", "sim") };
  it("Quero incluir soma o QR Code ao total; a comparação continua ausente", () => {
    const answers = { ...wants, ...includePatch("mesa", true, wants, one, at) };
    expect(total(answers)).toBeCloseTo(179.8);
    expect(qrCost(answers)).toBeNull();
  });
  it("quem já usa pode retirar: sai do total e da comparação, sem apagar respostas", () => {
    const uses: Answers = { ...serviceAnswerPatch("mesa", "sim", {}, one), "mesa.servico_atual": "QPlato", "mesa.custo_atual": 39.9 };
    const answers = { ...uses, ...includePatch("mesa", false, uses, one, at) };
    expect(total(answers)).toBeCloseTo(129.9);
    expect(qrCost(answers)).toBeNull();
    expect(hiddenSlides(answers, modules, one)).toEqual([]);
    expect(answers).toMatchObject({ "mesa.servico_ativo": "sim", "mesa.servico_atual": "QPlato", "mesa.custo_atual": 39.9 });
  });
  it("uma decisão tomada no módulo resiste a rever o ecrã de serviços", () => {
    const uses: Answers = serviceAnswerPatch("mesa", "sim", {}, one);
    const declined = { ...uses, ...includePatch("mesa", false, uses, one, at) };
    expect(total({ ...declined, ...serviceAnswerPatch("mesa", "sim", declined, one) })).toBeCloseTo(129.9);
  });
  it("o comercial vê se a lead viu, se incluiu e quando decidiu", () => {
    expect(serviceDecision("mesa", wants)).toEqual({ uses: "nao", shown: true, seenAt: null, included: false, decidedAt: null });
    const answers = { ...wants, ...moduleSeenPatch("mesa", at), ...includePatch("mesa", true, wants, one, at) };
    expect(serviceDecision("mesa", answers)).toEqual({ uses: "nao", shown: true, seenAt: at, included: true, decidedAt: at });
  });
  it("Quero incluir Reservas com o S2 escolhido passa para o S3, com 20,80 €/mês de mais-valia", () => {
    const uses: Answers = { ...serviceAnswerPatch("reservas", "sim", {}, one), ...planChoicePatch("S2", s3) };
    const choice = (answers: Answers) => planChoice(answers, s3, plans, discoveryCalc({}, one, answers), one);
    expect(choice(uses)).toMatchObject({ plan: { id: "S2" }, upgraded: false });
    const wants = choice({ ...uses, ...includePatch("reservas", true, uses, one, at) });
    expect(wants).toMatchObject({ plan: { id: "S3" }, upgraded: true });
    expect(computeConfiguredBudget(wants.calc, wants.plan!, extras).monthlyTotal).toBe(129.9);
    expect(reservationUpgrade(wants.calc, wants.calc.reservationLocations, plans, extras)?.saving).toBe(20.8);
    const without = choice({ ...uses, ...includePatch("reservas", false, uses, one, at) });
    expect(without).toMatchObject({ plan: { id: "S2" }, upgraded: false });
    expect(computeConfiguredBudget(without.calc, without.plan!, extras).monthlyTotal).toBe(100.8);
  });
});
