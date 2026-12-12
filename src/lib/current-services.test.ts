import { describe, it, expect } from "vitest";
import { compareServiceCost, computeDeliverySimulatorFee, serviceCostBasis } from "./sqv";
import {
  completeServiceAnswers,
  consultantOnlyAnswer,
  discoveryCalc,
  discoveryDeck,
  hiddenSlides,
  serviceAnswerPatch,
} from "./journey";

const s3 = { id: "S3", monthly: 129.9, setup_fee: 399.9 };
const plans = [{ id: "S2", monthly: 100.8 }, s3];
const extras = [
  { id: "multi", name: "SQV Multi", price: 14.9, unit: "mês por loja" },
  { id: "mesa", name: "QR Code Mesa", price: 49.9, unit: "mês" },
  { id: "qr_multi", name: "QR Code Multi", price: 14.9, unit: "mês por morada" },
  { id: "reservas", name: "Sistema de Reservas", price: 49.9, unit: "mês" },
  { id: "reservas_multi", name: "Reservas Multi", price: 14.9, unit: "mês por morada" },
];
// Three physical restaurants on two NIFs plus one virtual brand.
const structure = {
  nifs: [
    { name: "NIF 1", locations: 1 },
    { name: "NIF 2", locations: 2, virtualBrands: [1, 0] },
  ],
};
const all = ["0:0", "1:0", "1:1"];
const modules = [
  { id: "m_res", title: "Reservas de mesa sem comissões", sort: 3 },
  { id: "m_qr", title: "Peça e pague na mesa, por QR Code", sort: 4 },
  { id: "m_loja", title: "Loja online", sort: 1 },
];

describe("valor pago pelos serviços atuais", () => {
  it("QPlato a 39,90 € com 3 restaurantes físicos soma 119,70 €/mês", () => {
    const answers = {
      ...serviceAnswerPatch("mesa", "sim", {}, structure),
      "mesa.servico_atual": "QPlato",
      "mesa.custo_atual": 39.9,
    };
    const r = compareServiceCost("mesa", answers, discoveryCalc({}, structure, answers), s3, extras, plans);
    expect(r).toMatchObject({
      basis: "por_restaurante_fisico",
      count: 3,
      current: 119.7,
      monthly: 99.8,
      difference: 19.9,
    });
  });
  it("TheFork a 650 € com 3 restaurantes físicos não multiplica e dá cerca de 216,67 € por restaurante", () => {
    const answers = {
      ...serviceAnswerPatch("reservas", "sim", {}, structure),
      "reservas.servico_atual": "TheFork",
      "reservas.custo_atual": 650,
    };
    const r = compareServiceCost("reservas", answers, discoveryCalc({}, structure, answers), s3, extras, plans);
    expect(r).toMatchObject({
      basis: "total_negocio",
      count: 3,
      current: 650,
      perRestaurant: 216.67,
      monthly: 58.2,
      difference: 591.8,
    });
  });
  it("outro serviço de reservas multiplica pelos restaurantes físicos", () => {
    const answers = {
      ...serviceAnswerPatch("reservas", "sim", {}, structure),
      "reservas.servico_atual": "Dish",
      "reservas.custo_atual": 50,
    };
    expect(
      compareServiceCost("reservas", answers, discoveryCalc({}, structure, answers), s3, extras, plans)?.current,
    ).toBe(150);
  });
  it("o comercial pode corrigir a base indicada pela lead", () => {
    expect(
      serviceCostBasis("reservas", {
        "reservas.servico_atual": "TheFork",
        "reservas.base_valor": "por_restaurante_fisico",
      }),
    ).toBe("por_restaurante_fisico");
    expect(serviceCostBasis("mesa", { "mesa.servico_atual": "QPlato", "mesa.base_valor": "total_negocio" })).toBe(
      "total_negocio",
    );
  });
  it("marcas virtuais nunca contam para Reservas nem QR Code", () => {
    const answers = { ...serviceAnswerPatch("mesa", "sim", {}, structure), "mesa.custo_atual": 10 };
    const withBrands = {
      nifs: [
        { name: "NIF 1", locations: 1, virtualBrands: [4] },
        { name: "NIF 2", locations: 2, virtualBrands: [3, 2] },
      ],
    };
    expect(
      compareServiceCost("mesa", answers, discoveryCalc({}, withBrands, answers), s3, extras, plans),
    ).toMatchObject({ count: 3, current: 30, monthly: 99.8 });
  });
  it("os valores dos serviços não alteram a mensalidade do simulador de delivery", () => {
    const before = computeDeliverySimulatorFee(discoveryCalc({}, structure, {})).monthlyTotal;
    expect(before).toBe(231.4);
    const answers = {
      ...serviceAnswerPatch("reservas", "sim", {}, structure),
      "reservas.custo_atual": 650,
      ...serviceAnswerPatch("mesa", "sim", {}, structure),
      "mesa.custo_atual": 39.9,
    };
    const c = discoveryCalc({}, structure, answers);
    expect(computeDeliverySimulatorFee(c).monthlyTotal).toBe(231.4);
  });
});

describe("ecrã único de serviços atuais", () => {
  it("surge antes do primeiro módulo de Reservas ou QR Code", () => {
    expect(discoveryDeck(["m_loja", "m_res", "m_qr", "plano"], modules)).toEqual([
      "m_loja",
      "servicos",
      "m_res",
      "m_qr",
      "testemunhos",
      "plano",
    ]);
    expect(discoveryDeck(["m_loja", "plano"], modules)).toEqual(["m_loja", "testemunhos", "plano"]);
  });
  it("Não às duas salta ambos os módulos e retira-os do orçamento", () => {
    const answers = {
      ...serviceAnswerPatch("reservas", "nao", {}, structure),
      ...serviceAnswerPatch("mesa", "nao", {}, structure),
    };
    expect(hiddenSlides(answers, modules, structure)).toEqual(["m_res", "m_qr"]);
    const c = discoveryCalc({ qrLocations: all, reservationLocations: all }, structure, answers);
    expect(c.qrLocations).toEqual([]);
    expect(c.reservationLocations).toEqual([]);
  });
  it("Sim ativa todos os restaurantes físicos por defeito e mantém o módulo", () => {
    const answers = serviceAnswerPatch("mesa", "sim", {}, structure);
    expect(hiddenSlides(answers, modules, structure)).toEqual([]);
    expect(discoveryCalc({}, structure, answers).qrLocations).toEqual(all);
  });
  it("continuar sem responder assume Não, sem apagar respostas já dadas", () => {
    const answered = serviceAnswerPatch("reservas", "sim", {}, structure);
    const done = { ...answered, ...completeServiceAnswers(answered, structure) };
    expect(done["reservas.servico_ativo"]).toBe("sim");
    expect(done["mesa.servico_ativo"]).toBe("nao");
    expect(hiddenSlides(done, modules, structure)).toEqual(["m_qr"]);
  });
  it("a base do valor e a visibilidade da comparação são decisões exclusivas do comercial", () => {
    expect(
      ["reservas.base_valor", "mesa.mostrar_comparacao", "reservas.custo_atual", "mesa.servico_ativo"].filter(
        consultantOnlyAnswer,
      ),
    ).toEqual(["reservas.base_valor", "mesa.mostrar_comparacao"]);
  });
});
