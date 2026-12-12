import { describe, expect, it } from "vitest";
import {
  applyLeadNumbers,
  completeLeadNumbers,
  computeScenario,
  leadNumbers,
  normalizeCalc,
  splitConsultantCalc,
  CALC_DEFAULTS,
} from "./sqv";
import { discoveryDeck } from "./journey";

const estimate = normalizeCalc({ orders: 2000, orderTicket: 28, commission: 30, lossCommission: 30 });

describe("números da lead", () => {
  it("dois de três calculam o terceiro", () => {
    expect(completeLeadNumbers({ orders: 1000, ticket: 20 })).toMatchObject({
      values: { revenue: 20000 },
      calculated: "revenue",
      mismatch: false,
    });
    expect(completeLeadNumbers({ orders: 1000, revenue: 20000 })).toMatchObject({
      values: { ticket: 20 },
      calculated: "ticket",
    });
    expect(completeLeadNumbers({ ticket: 20, revenue: 20000 })).toMatchObject({
      values: { orders: 1000 },
      calculated: "orders",
    });
    expect(completeLeadNumbers({ orders: 1000 }).calculated).toBeNull();
  });
  it("três valores com diferença acima de 10% avisam e prevalece a faturação", () => {
    expect(completeLeadNumbers({ orders: 1000, ticket: 20, revenue: 21000 }).mismatch).toBe(false);
    expect(completeLeadNumbers({ orders: 1000, ticket: 20, revenue: 25000 }).mismatch).toBe(true);
    const r = applyLeadNumbers(estimate, {
      "numeros.encomendas": 1000,
      "numeros.ticket": 20,
      "numeros.faturacao": 25000,
    });
    expect(computeScenario(r.calc).revenue).toBe(25000);
  });
  it("o valor da lead prevalece sobre a estimativa do comercial, campo a campo", () => {
    const r = applyLeadNumbers(estimate, { "numeros.encomendas": 800 });
    expect(r.calc.orders).toBe(800);
    expect(r.calc.orderTicket).toBe(28);
    expect(r.calc.lossCommission).toBe(30);
    expect(r.fields.orders).toMatchObject({ lead: 800, estimate: 2000, used: 800, source: "lead" });
    expect(r.fields.ticket).toMatchObject({ estimate: 28, used: 28, source: "estimativa" });
    expect(r.origin).toBe("misto");
  });
  it("sem números da lead usa a estimativa e, sem estimativa, o valor por defeito", () => {
    expect(applyLeadNumbers(estimate, {}).calc).toEqual(estimate);
    expect(applyLeadNumbers(estimate, {}).origin).toBe("estimativa");
    expect(applyLeadNumbers({}, {}).calc.lossCommission).toBe(CALC_DEFAULTS.lossCommission);
    expect(leadNumbers({ "numeros.encomendas": "", "numeros.ticket": 0, "numeros.comissao": "30" })).toEqual({});
  });
  it("todos os campos da lead dão a etiqueta «os seus números»", () => {
    const r = applyLeadNumbers(estimate, { "numeros.encomendas": 1000, "numeros.ticket": 20, "numeros.comissao": 27 });
    expect(r.origin).toBe("lead");
    expect(r.fields.revenue).toMatchObject({ used: 20000, source: "calculado" });
    expect(r.calc.commission).toBe(27);
    expect(r.calc.lossCommission).toBe(27);
  });
  it("a % a transferir nunca vem dos números da lead e começa em 30%", () => {
    expect(CALC_DEFAULTS.transfer).toBe(30);
    expect(
      applyLeadNumbers({ ...estimate, transfer: 45 }, { "numeros.encomendas": 1000, "numeros.transferir": 80 }).calc
        .transfer,
    ).toBe(45);
  });
  it("o comercial simula outros valores sem perder a sua estimativa guardada", () => {
    const r = applyLeadNumbers(estimate, { "numeros.encomendas": 800 });
    const split = splitConsultantCalc({ ...r.calc, orders: 1200, transfer: 50 }, r.calc, estimate, r.keys);
    expect(split.whatIf).toEqual({ orders: 1200 });
    expect(split.calc.orders).toBe(2000);
    expect(split.calc.transfer).toBe(50);
  });
});

describe("posição do ecrã «Os seus números»", () => {
  const modules = [
    { id: "m_loja", title: "Loja online", sort: 1 },
    { id: "m_stats", title: "Decida com números", sort: 2 },
  ];
  it("fica imediatamente antes de «Decida com números»", () => {
    expect(discoveryDeck(["m_loja", "m_stats", "calculadora", "estrategia", "plano"], modules)).toEqual([
      "m_loja",
      "numeros",
      "m_stats",
      "calculadora",
      "estrategia",
      "testemunhos",
      "plano",
    ]);
  });
  it("sem esse módulo fica antes do primeiro simulador", () => {
    expect(discoveryDeck(["m_loja", "intro", "calculadora", "plano"], modules)).toEqual([
      "m_loja",
      "intro",
      "numeros",
      "calculadora",
      "testemunhos",
      "plano",
    ]);
  });
  it("sem simuladores não aparece", () => {
    expect(discoveryDeck(["m_loja", "m_stats", "plano"], modules)).toEqual([
      "m_loja",
      "m_stats",
      "testemunhos",
      "plano",
    ]);
  });
});
