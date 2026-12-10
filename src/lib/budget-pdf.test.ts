import { expect, it } from "vitest";
import { budgetDocument } from "./budget-pdf";
import { normalizeCalc } from "./sqv";

const plan = { id: "S3", name: "Loja Online + App + Reservas", monthly: 129.9, setup_fee: 399.9, features: ["Loja online e app", "Desconto máximo autorizado 30%"] };
const extras = [
  { id: "multi", name: "SQV Multi", price: 14.9, unit: "mês por loja" },
  { id: "mesa", name: "QR Code Mesa", price: 49.9, unit: "mês" },
  { id: "qr_multi", name: "QR Code Multi", price: 14.9, unit: "mês por morada" },
  { id: "reservas", name: "Sistema de Reservas", price: 49.9, unit: "mês" },
  { id: "reservas_multi", name: "Reservas Multi", price: 14.9, unit: "mês por morada" },
];
const calc = normalizeCalc({ nifs: [1, 2], virtualBrands: [[0], [0, 1]], qrLocations: ["0:0", "1:0", "1:1"], reservationLocations: ["0:0", "1:1"] });
const flat = (v: unknown) => JSON.stringify(v).replace(/\u00a0/g, " ");

it("o PDF mostra o mesmo orçamento do ecrã: 389,40 € mensais e 129,80 € por cada um dos 3 restaurantes físicos", () => {
  const d = budgetDocument({ restaurant: "Art Poke Bowl", plan, extras, calc, structure: { nifs: [{ name: "NIF 1", locations: 1, locationNames: ["Art Poke Bowl"] }, { name: "NIF 2", locations: 2 }] } });
  expect(flat(d.summary)).toContain("799,80 €");
  expect(flat(d.summary)).toContain("389,40 € / mês (+ IVA)");
  expect(flat(d.summary)).toContain("129,80 € / mês");
  expect(flat(d.note)).toContain("3,25 €");
  expect(d.groups).toHaveLength(2);
  expect(flat(d.groups[0]?.rows)).toContain("Incluído no plano");
  expect(d.groups[0]?.names).toBe("Art Poke Bowl");
  expect(d.groups.map((g) => g.title)).toEqual(["NIF 1 · 1 restaurante físico", "NIF 2 · 2 restaurantes físicos + 1 marca virtual"]);
  expect(flat(d.groups[1]?.rows)).toContain("Marca virtual (1)");
  expect(flat(d.groups[1]?.rows)).toContain("QR Code · 2 restaurantes físicos");
  expect(flat(d.groups[1]?.rows)).toContain("Reservas · 1 restaurante físico");
  expect(flat(d.summary)).toContain("Custo médio mensal por restaurante físico");
  expect(flat(d.note)).toContain("4 pontos de venda (3 restaurantes físicos + 1 marca virtual)");
  expect(flat(d)).not.toMatch(/\b1 (locais|marcas|restaurantes)\b|localizaç/);
});

it("o PDF usa a adesão final e nunca mostra descontos internos", () => {
  const d = budgetDocument({ restaurant: null, plan, extras, calc, setupTotal: 639.84 });
  expect(flat(d.summary)).toContain("639,84 €");
  expect(flat(d)).not.toMatch(/autorizad|TR\d\d|%\s*de desconto/i);
});
