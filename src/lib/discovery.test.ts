import { describe, expect, it } from "vitest";
import { executiveSummary, findDivergences, structureTotals } from "./discovery";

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
