import { describe, expect, it } from "vitest";
import { computeConfiguredBudget, normalizeCalc, publicConditions } from "./sqv";
import { SETUP_DISCOUNTS } from "./commercial-discounts";

const extras = [
  { id: "multi", name: "SQV Multi", price: 14.9, unit: "/mês" },
  { id: "mesa", name: "QR Code Mesa", price: 49.9, unit: "/mês" },
  { id: "qr_multi", name: "QR Code Multi", price: 14.9, unit: "/mês" },
  { id: "reservas", name: "Sistema de Reservas", price: 49.9, unit: "/mês" },
  { id: "reservas_multi", name: "Reservas Multi", price: 14.9, unit: "/mês" },
];
const s3 = { id: "S3", monthly: 129.9, setup_fee: 399.9 };
describe("regras comerciais por localização física", () => {
  it("419,20€ com dois físicos e uma marca contribui para ambas as médias", () => {
    const b = computeConfiguredBudget({ nifs: [1, 1], virtualBrands: [[1], [0]] }, { ...s3, monthly: 202.15 }, extras);
    expect(b.monthlyTotal).toBe(419.2);
    expect(b.setupTotal).toBe(799.8);
    expect(b.averagePerLocation).toBe(209.6);
    expect(b.storefronts).toBe(3);
    expect(b.dailyPerStorefront).toBe(4.66);
  });
  it("S3 com 3 restaurantes no mesmo NIF, todos com reservas: 159,70€ mensais e adesão de 399,90€", () => {
    const b = computeConfiguredBudget({ nifs: [3], reservationLocations: ["0:0", "0:1", "0:2"] }, s3, extras);
    expect(b.monthlyTotal).toBe(159.7);
    expect(b.setupTotal).toBe(399.9);
    expect(b.groups[0]).toMatchObject({ base: 159.7, reservationCost: 0 });
  });
  it("QR Code é cobrado uma vez por NIF, com oferta nas localizações seguintes", () => {
    const b = computeConfiguredBudget({ nifs: [2], qrLocations: ["0:0", "0:1"], reservationLocations: ["0:0", "0:1"] }, s3, extras);
    expect(b.groups[0]).toMatchObject({ base: 144.8, qrCost: 49.9, reservationCost: 0 });
    expect(b.monthlyTotal).toBe(194.7);
  });
  it.each(["S1", "S2"])("reservas no %s custam 49,90€ uma vez por NIF, com oferta nas localizações seguintes", (id) => {
    const b = computeConfiguredBudget({ nifs: [2], reservationLocations: ["0:0", "0:1"] }, { ...s3, id, monthly: 100.8 }, extras);
    expect(b.groups[0]?.reservationCost).toBe(49.9);
    expect(b.monthlyTotal).toBe(165.6);
  });
  it("S2 com 2 restaurantes, reservas e QR Code em ambos: 215,50€ mensais", () => {
    const b = computeConfiguredBudget({ nifs: [2], qrLocations: ["0:0", "0:1"], reservationLocations: ["0:0", "0:1"] }, { ...s3, id: "S2", monthly: 100.8 }, extras);
    expect(b.monthlyTotal).toBe(215.5);
  });
  it("cada NIF com QR Code paga o seu próprio adicional", () => {
    expect(computeConfiguredBudget({ nifs: [1, 1], qrLocations: ["0:0", "1:0"] }, s3, extras).monthlyTotal).toBe(359.6);
  });
  it("marcas virtuais custam Multi mas não multiplicam reservas nem QR", () => {
    const b = computeConfiguredBudget({ nifs: [1], virtualBrands: [[2]], qrLocations: ["0:0"], reservationLocations: ["0:0"] }, s3, extras);
    expect(b.groups[0]).toMatchObject({ brandCost: 29.8, qrCost: 49.9, reservationCost: 0 });
    expect(b.monthlyTotal).toBe(209.6);
  });
  it("cada NIF paga uma adesão e uma mensalidade base", () => {
    const b = computeConfiguredBudget({ nifs: [1, 1], reservationLocations: ["0:0", "1:0"] }, s3, extras);
    expect(b.setupTotal).toBe(799.8);
    expect(b.monthlyTotal).toBe(259.8);
  });
  it("serviços não selecionados não são cobrados", () => {
    expect(computeConfiguredBudget({ nifs: [2] }, s3, extras).monthlyTotal).toBe(144.8);
  });
  it("reservas S3 só na segunda localização não acrescentam nada ao Multi", () => {
    const b = computeConfiguredBudget({ nifs: [2], reservationLocations: ["0:1"] }, s3, extras);
    expect(b.groups[0]?.reservationCost).toBe(0);
    expect(b.monthlyTotal).toBe(144.8);
  });
  it.each(SETUP_DISCOUNTS)("$code aplica $percent% só sobre a adesão", (discount) => {
    const b = computeConfiguredBudget({ setupDiscountCode: discount.code, setupDiscountPct: discount.percent }, s3, extras);
    expect(b.setupTotal).toBe(Math.round(399.9 * (1 - discount.percent / 100) * 100) / 100);
    expect(b.monthlyTotal).toBe(129.9);
  });
  it("guarda e recupera marcas e serviços no cenário da reunião", () => {
    const c = normalizeCalc({ nifs: [2], virtualBrands: [[1, 2]], qrLocations: ["0:0"], reservationLocations: ["0:1"] });
    expect(normalizeCalc(JSON.parse(JSON.stringify(c)))).toEqual(c);
  });
  it("nunca expõe tetos nem códigos internos nas condições públicas", () => {
    expect(publicConditions("IVA 23%; Desconto máximo autorizado 30%; TR50 50%; Contrato anual.")).toBe("IVA 23%; Contrato anual.");
  });
  it("mantém o desconto público trimestral e não confunde promoções de menu", () => {
    expect(publicConditions("Trimestral: 5% OFF. Promoções no menu." )).toBe("Trimestral: 5% OFF. Promoções no menu.");
  });
});