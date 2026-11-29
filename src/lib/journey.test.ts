import { describe, it, expect } from "vitest";
import { recommendPlan, locationLabels, hiddenSlides, RES_KEY, RES_LOCS } from "./journey";

const group = { kind: "group" as const, nifs: [{ name: "NIF 1", locations: 2 }, { name: "NIF 2", locations: 1 }] };

describe("journey", () => {
  it("labels locations per NIF", () => {
    expect(locationLabels(group)).toEqual(["NIF 1 · Loja 1", "NIF 1 · Loja 2", "NIF 2 · Loja 1"]);
    expect(locationLabels({ kind: "single", nifs: [{ name: "NIF 1", locations: 1 }] })).toEqual(["O meu restaurante"]);
  });
  it("reservas em todas as lojas sugere S3", () => {
    expect(recommendPlan({ [RES_KEY]: "sim", [RES_LOCS]: locationLabels(group) }, group)).toEqual({ kind: "S3", locations: 3 });
  });
  it("sem reservas sugere S2 e oculta o slide", () => {
    expect(recommendPlan({ [RES_KEY]: "nao" }, group)).toEqual({ kind: "S2", locations: 3 });
    expect(hiddenSlides({ [RES_KEY]: "nao" })).toEqual(["reservas"]);
  });
  it("misto devolve composição S3 + S2", () => {
    expect(recommendPlan({ [RES_KEY]: "sim", [RES_LOCS]: ["NIF 1 · Loja 1"] }, group)).toEqual({ kind: "mixed", s3: ["NIF 1 · Loja 1"], s2: ["NIF 1 · Loja 2", "NIF 2 · Loja 1"] });
  });
  it("saltar mostra comparador", () => {
    expect(recommendPlan({ [RES_KEY]: "saltar" }, group)).toEqual({ kind: "compare" });
  });
});
