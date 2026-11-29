import { describe, expect, it } from "vitest";
import { recommendModules, savings } from "./sqv-data";

describe("sqv", () => {
  it("300 orders of 20€ at 30% = 1800€ commissions", () => {
    expect(savings(300, 20, 30).commissions).toBe(1800);
  });
  it("comissões pain brings the savings module", () => {
    expect(recommendModules(["comissoes"])).toContain("poupanca");
  });
  it("always ends with plans", () => {
    const r = recommendModules([]);
    expect(r[r.length - 1]).toBe("planos");
  });
});
