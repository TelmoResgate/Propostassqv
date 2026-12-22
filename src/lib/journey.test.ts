import { describe, it, expect } from "vitest";
import {
  recommendPlan,
  locationLabels,
  hiddenSlides,
  RES_KEY,
  RES_LOCS,
  QR_KEY,
  BRANDS_KEY,
  discoveryCalc,
  discoveryDeck,
  isDerivedSlide,
  moduleTopic,
} from "./journey";

const group = {
  kind: "group" as const,
  nifs: [
    { name: "NIF 1", locations: 2 },
    { name: "NIF 2", locations: 1 },
  ],
};

describe("journey", () => {
  it("labels locations per NIF", () => {
    expect(locationLabels(group)).toEqual(["NIF 1 · Loja 1", "NIF 1 · Loja 2", "NIF 2 · Loja 1"]);
    expect(locationLabels({ kind: "single", nifs: [{ name: "NIF 1", locations: 1 }] })).toEqual(["O meu restaurante"]);
  });
  it("reservas em todas as lojas sugere S3", () => {
    expect(recommendPlan({ [RES_KEY]: "sim", [RES_LOCS]: locationLabels(group) }, group)).toEqual({
      kind: "S3",
      locations: 3,
    });
  });
  it("sem reservas sugere S2 e oculta o slide", () => {
    expect(recommendPlan({ [RES_KEY]: "nao" }, group)).toEqual({ kind: "S2", locations: 3 });
    expect(hiddenSlides({ [RES_KEY]: "nao" })).toEqual(["reservas"]);
  });
  it("reservas parciais sugerem S3 sem cobrar um plano por restaurante", () => {
    expect(recommendPlan({ [RES_KEY]: "sim", [RES_LOCS]: ["NIF 1 · Loja 1"] }, group)).toEqual({
      kind: "S3",
      locations: 3,
    });
  });
  it("saltar mostra comparador", () => {
    expect(recommendPlan({ [RES_KEY]: "saltar" }, group)).toEqual({ kind: "compare" });
  });
});

describe("descoberta progressiva", () => {
  it("insere testemunhos e ficou por ver uma única vez antes do plano", () => {
    expect(discoveryDeck(["intro", "plano", "fim"], [])).toEqual([
      "intro",
      "testemunhos",
      "ficou_por_ver",
      "plano",
      "fim",
    ]);
  });
  const modules = [
    { id: "mod_res", title: "Reservas de mesa sem comissões" },
    { id: "mod_qr", title: "Peça e pague diretamente na mesa, por QR Code" },
    { id: "mod_multi", title: "Vários restaurantes. Várias marcas. Uma só APP para os seus clientes." },
  ];
  it("reconhece os módulos reais da Biblioteca sem depender de IDs fixos", () => {
    expect(modules.map(moduleTopic)).toEqual(["reservas", "mesa", "multi"]);
  });
  it("não aceitar reservas salta o módulo real de reservas", () => {
    expect(hiddenSlides({ [RES_KEY]: "nao" }, modules)).toEqual(["mod_res"]);
  });
  it("não querer QR Code salta o módulo real de QR Code", () => {
    expect(hiddenSlides({ [QR_KEY]: "nao" }, modules)).toEqual(["mod_qr"]);
  });
  it("um restaurante sem marcas não vê Multi", () => {
    expect(
      hiddenSlides({ [BRANDS_KEY]: "sim" }, modules, { nifs: [{ name: "NIF 1", locations: 1, virtualBrands: [0] }] }),
    ).toEqual(["mod_multi"]);
  });
  it("um restaurante com marcas virtuais continua com uma única localização física", () => {
    const c = discoveryCalc(
      {},
      { nifs: [{ name: "NIF 1", locations: 1, virtualBrands: [2] }] },
      { [RES_KEY]: "sim", [RES_LOCS]: ["0:0"] },
    );
    expect(c.nifs).toEqual([1]);
    expect(c.virtualBrands).toEqual([[2]]);
    expect(c.reservationLocations).toEqual(["0:0"]);
  });
  it("reservas e QR selecionam apenas os restaurantes indicados", () => {
    const c = discoveryCalc({}, group, { [RES_KEY]: "sim", [RES_LOCS]: ["0:1"], [QR_KEY]: "nao" });
    expect(c.reservationLocations).toEqual(["0:1"]);
    expect(c.qrLocations).toEqual([]);
  });
  it("segue a ordem da Biblioteca, preservando as exclusões explícitas do comercial", () => {
    expect(discoveryDeck(["plano", "mod_multi", "mod_res", "fim"], modules)).toEqual([
      "servicos",
      "mod_res",
      "mod_multi",
      "testemunhos",
      "plano",
      "fim",
    ]);
  });
  it("os testemunhos ficam antes do plano e só existem quando há plano", () => {
    expect(discoveryDeck(["mod_res", "plano", "fim"], modules)).toEqual([
      "servicos",
      "mod_res",
      "testemunhos",
      "plano",
      "fim",
    ]);
    expect(discoveryDeck(["mod_res", "fim"], modules)).toEqual(["servicos", "mod_res", "fim"]);
    expect(isDerivedSlide("testemunhos")).toBe(true);
  });
});
