import { describe, expect, it } from "vitest";
import { PENDING_MARK, cloneInstructions, pendingReply, proposalContext, resolveReply } from "./clone";

describe("clone do Telmo", () => {
  it("usa a frase combinada, com o nome da pessoa, numa pergunta complexa", () => {
    expect(resolveReply(PENDING_MARK, "Ana")).toEqual({ pending: true,
      text: "Ana, deixa-me verificar essa questão com calma e já retorno à conversa! Entretanto, pode continuar a ver a proposta." });
  });
  it("mantém a frase sem nome quando a ficha não tem contacto", () => {
    expect(pendingReply(null)).toBe("Deixa-me verificar essa questão com calma e já retorno à conversa! Entretanto, pode continuar a ver a proposta.");
  });
  it("responde normalmente às perguntas sobre a proposta", () => {
    expect(resolveReply(" O S2 inclui loja online e app. ", "Ana")).toEqual({ pending: false, text: "O S2 inclui loja online e app." });
  });
  it("cita o orçamento da proposta e os preços do catálogo, na primeira pessoa", () => {
    const plan = { id: "S3", name: "Loja Online + App + Reservas", monthly: 129.9, setup_fee: 399.9 };
    const extras = [{ id: "multi", name: "SQV Multi — loja adicional", price: 14.9, unit: "/mês" }, { id: "mesa", name: "QR Code Mesa", price: 49.9, unit: "/mês" }];
    const context = proposalContext({ restaurant: "Crispy Corner", plan, plans: [plan], extras, calc: { nifs: [3] }, setup_total: 399.9, structure: { nifs: [{ name: "NIF 1", locations: 3 }] } }, "Ana Silva");
    expect(context.name).toBe("Ana");
    expect(context.monthly).toBe(159.7);
    const text = cloneInstructions(context);
    expect(text).toContain("És Telmo Resgate");
    expect(text).toContain("159,70");
    expect(text).toContain("QR Code Mesa: 49,90");
  });
});
