import { describe, expect, it } from "vitest";
import { compareServiceCost, computeConfiguredBudget, computeDeliverySimulatorFee, computeStrategy } from "./sqv";

const extras = [
  { id: "multi", name: "SQV Multi", price: 14.9, unit: "/mês" },
  { id: "mesa", name: "QR Code Mesa", price: 49.9, unit: "/mês" },
  { id: "qr_multi", name: "QR Code Multi", price: 14.9, unit: "/mês" },
  { id: "reservas", name: "Reservas", price: 49.9, unit: "/mês" },
  { id: "reservas_multi", name: "Reservas Multi", price: 14.9, unit: "/mês" },
];
const s3 = { id: "S3", monthly: 129.9, setup_fee: 399.9 };
const plans = [s3, { id: "S2", monthly: 100.8 }];
describe("mensalidade isolada do delivery", () => {
  it("1 NIF com 1 restaurante custa 100,80€, nunca 129,90€", () => {
    expect(computeStrategy({ nifs: [1], monthly: 129.9 }).strat.monthly).toBe(100.8);
  });
  it("1 NIF com 2 unidades custa 115,70€", () => {
    expect(computeDeliverySimulatorFee({ nifs: [2] }).monthlyTotal).toBe(115.7);
  });
  it("2 NIFs com 1 unidade cada custam 201,60€", () => {
    expect(computeDeliverySimulatorFee({ nifs: [1, 1] }).monthlyTotal).toBe(201.6);
  });
  it("uma localização adicional aumenta 14,90€", () => {
    expect(computeDeliverySimulatorFee({ nifs: [2] }).monthlyTotal - computeDeliverySimulatorFee({ nifs: [1] }).monthlyTotal).toBeCloseTo(14.9);
  });
  it("uma marca virtual aumenta 14,90€", () => {
    expect(computeDeliverySimulatorFee({ nifs: [1], virtualBrands: [[1]] }).monthlyTotal).toBe(115.7);
    expect(computeDeliverySimulatorFee({ nifs: [1], virtualBrands: [[1]] }).groups[0]?.brandCost).toBe(14.9);
  });
  it("um NIF vazio não paga mensalidade", () => {
    expect(computeDeliverySimulatorFee({ nifs: [0] }).monthlyTotal).toBe(0);
  });
  it("ativar reservas não altera nenhum resultado da estratégia", () => {
    const c = { nifs: [2], orders: 450, orderTicket: 28, monthly: 144.8 };
    expect(computeStrategy({ ...c, reservationLocations: ["0:0", "0:1"], monthly: 159.7 })).toEqual(computeStrategy(c));
  });
  it("ativar QR Code não altera nenhum resultado da estratégia", () => {
    const c = { nifs: [2], orders: 450, orderTicket: 28, monthly: 144.8 };
    expect(computeStrategy({ ...c, qrLocations: ["0:0", "0:1"], monthly: 209.6 })).toEqual(computeStrategy(c));
  });
  it("a reunião mantém a proposta de 389,40€ e calcula delivery de 231,40€", () => {
    const c = { nifs: [1, 2], virtualBrands: [[0], [0, 1]], qrLocations: ["0:0", "1:0", "1:1"], reservationLocations: ["0:0", "1:1"], orders: 450, orderTicket: 28, menuTicket: 21.3, platformTicket: 28, transfer: 30, monthly: 389.4 };
    expect(computeConfiguredBudget(c, s3, extras).monthlyTotal).toBe(389.4);
    const r = computeStrategy(c);
    expect(r.strat.monthly).toBe(231.4);
    expect(r.strat.revenueDiff).toBeCloseTo(229.5);
    expect(r.strat.diff).toBeCloseTo(-1.9);
    expect(r.strat.annual).toBeCloseTo(-22.8);
    expect(c.monthly).toBe(389.4);
  });
});

describe("comparaison indépendante des services", () => {
  it("aucune comparaison sans valeur renseignée", () => {
    expect(compareServiceCost("reservas", { "reservas.servico_ativo": "sim", "reservas.custo_atual": "" }, {}, s3, extras, plans)).toBeNull();
  });
  it("zero est une valeur renseignée et révèle le surcoût", () => {
    expect(compareServiceCost("mesa", { "mesa.servico_ativo": "sim", "mesa.custo_atual": 0 }, { qrLocations: ["0:0"] }, s3, extras, plans)).toMatchObject({ current: 0, monthly: 49.9, difference: -49.9 });
  });
  it("réservations S3 incluent 29,10€ par NIF, sans supplément pour les restaurants suivants", () => {
    expect(compareServiceCost("reservas", { "reservas.servico_ativo": "sim", "reservas.custo_atual": 100, "reservas.servico_atual": "TheFork" }, { nifs: [1, 2], reservationLocations: ["0:0", "1:1"] }, s3, extras, plans)).toMatchObject({ monthly: 58.2, difference: 41.8, service: "TheFork", visible: true });
  });
  it("le commercial peut masquer le comparatif sans modifier les coûts", () => {
    expect(compareServiceCost("mesa", { "mesa.servico_ativo": "sim", "mesa.custo_atual": 25, "mesa.mostrar_comparacao": "nao" }, { qrLocations: ["0:0"] }, s3, extras, plans)).toMatchObject({ monthly: 49.9, difference: -24.9, visible: false });
  });
  it("réservations S2 sont facturées 49,90€ une seule fois par NIF", () => {
    expect(compareServiceCost("reservas", { "reservas.servico_ativo": "sim", "reservas.custo_atual": 100 }, { nifs: [2], reservationLocations: ["0:0", "0:1"] }, { ...s3, id: "S2", monthly: 100.8 }, extras, plans)?.monthly).toBe(49.9);
  });
  it("une réponse Non ne réutilise pas les anciens coûts", () => {
    expect(compareServiceCost("mesa", { "mesa.servico_ativo": "nao", "mesa.custo_atual": 100 }, {}, s3, extras, plans)).toBeNull();
  });
});