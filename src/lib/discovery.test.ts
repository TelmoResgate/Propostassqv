import { describe, expect, it } from "vitest";
import { executiveSummary, findDivergences, nifComposition, setBrands, setPhysical, setPointsOfSale, SIMPLEST_STRUCTURE, structureTotals } from "./discovery";

const mods = [
  { id: "comissoes", title: "C", discovery_questions: [{ id: "pedidos", text: "x", type: "number", maps: "avg_orders" }] },
  { id: "entregas", title: "E", discovery_questions: [{ id: "estafetas", text: "y", type: "single", options: ["Não tenho estafetas"] }] },
];

describe("discovery", () => {
  it("flags numeric answers more than 10% away from the lead", () => {
    expect(findDivergences(mods, { "comissoes.pedidos": 2500 }, { avg_orders: 2000 })).toHaveLength(1);
    expect(findDivergences(mods, { "comissoes.pedidos": 2100 }, { avg_orders: 2000 })).toHaveLength(0);
  });
  it("counts NIFs and locations", () => {
    expect(structureTotals({ nifs: [{ name: "A", locations: 2 }, { name: "B", locations: 1 }] })).toEqual({ nifs: 2, locations: 3 });
  });
  it("suggests the courier fleet when the lead has no couriers", () => {
    const s = executiveSummary(mods, { "entregas.estafetas": "Não tenho estafetas" }, {}, []);
    expect(s.some((l) => l.includes("Uber Direct"))).toBe(true);
  });
});

describe("composição por NIF", () => {
  const one = { name: "NIF 1", locations: 1 };
  it("1 ponto de venda é 1 restaurante físico sem marcas virtuais", () => {
    expect(nifComposition(one)).toEqual({ physical: 1, brands: [0], virtual: 0, points: 1 });
    expect(nifComposition(SIMPLEST_STRUCTURE.nifs![0]!)).toMatchObject({ physical: 1, virtual: 0, points: 1 });
  });
  it("pontos de venda = físicos + virtuais (2 físicos + 1 marca virtual = 3)", () => {
    const n = setBrands(setPhysical(setPointsOfSale(one, 3), 2), 0, 1);
    expect(nifComposition(n)).toEqual({ physical: 2, brands: [1, 0], virtual: 1, points: 3 });
  });
  it("indicar menos físicos mantém o total: a diferença passa a marca virtual", () => {
    expect(nifComposition(setPhysical(setPointsOfSale(one, 3), 2))).toMatchObject({ physical: 2, virtual: 1, points: 3 });
  });
  it("mínimo de 1 restaurante físico e de 1 ponto de venda", () => {
    expect(nifComposition(setPhysical(setPointsOfSale(one, 3), 0))).toMatchObject({ physical: 1, virtual: 2, points: 3 });
    expect(nifComposition(setPointsOfSale(one, 0))).toMatchObject({ physical: 1, points: 1 });
  });
  it("responder Não às marcas virtuais retira-as dos pontos de venda", () => {
    const n = setBrands(setBrands(setPointsOfSale(one, 2), 0, 2), 0, 0);
    expect(nifComposition(n)).toMatchObject({ physical: 2, virtual: 0, points: 2 });
  });
  it("respostas antigas com nomes e moradas: lê só a contagem e assume 0 marcas virtuais", () => {
    const old = { name: "Grupo", locations: 2, locationNames: ["Lisboa", "Porto"], locationAddresses: ["Rua A", "Rua B"] };
    expect(nifComposition(old)).toEqual({ physical: 2, brands: [0, 0], virtual: 0, points: 2 });
    expect(setPointsOfSale(old, 3)).toEqual({ name: "Grupo", locations: 3, virtualBrands: [0, 0, 0] });
  });
});
