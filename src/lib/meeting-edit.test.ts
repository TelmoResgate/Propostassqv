import { describe, expect, it } from "vitest";
import { planChangePatch, proposalCalc, proposalMeeting, proposalWrite } from "./meeting-edit";
import { linkStatus } from "./presentation-link";
import { computeConfiguredBudget, normalizeCalc } from "./sqv";

const plans = [
  { id: "S2", name: "Loja Online", monthly: 100, setup_fee: 200, validated: true },
  { id: "S3", name: "Loja e Reservas", monthly: 150, setup_fee: 200, validated: true },
  { id: "S4", name: "Futuro", monthly: null, setup_fee: null, validated: false },
];
const lead = { monthly_revenue: null, avg_commission: null, transfer_pct: null, avg_orders: null, avg_ticket: null, num_locations: 2, business_structure: {}, discovery_answers: {} };
const fields = { modules: ["a", "b"], selected_plan: "S2", plan_reason: null, calc: normalizeCalc() };
const link = { token: "novo-token", expires: "2026-12-11T00:00:00.000Z" };

describe("uma lead tem uma só proposta", () => {
  it("a proposta é a reunião mais recente", () => {
    expect(proposalMeeting([{ id: "antiga", created_at: "2026-12-03T16:02:00Z" }, { id: "recente", created_at: "2026-12-03T16:10:00Z" }])?.id).toBe("recente");
    expect(proposalMeeting([])).toBeNull();
  });
  it("editar uma proposta existente atualiza-a sem tocar no link, na validade nem no estado", () => {
    const write = proposalWrite({ id: "m1", current_index: 5 }, fields, "lead", link);
    expect(write.kind).toBe("update");
    expect(Object.keys(write.values).sort()).toEqual(["calc", "current_index", "modules", "plan_reason", "selected_plan"]);
    expect(write.values).toMatchObject({ current_index: 1 });
  });
  it("só uma lead sem proposta recebe uma reunião nova com link novo", () => {
    const write = proposalWrite(null, fields, "lead", link);
    expect(write).toMatchObject({ kind: "insert", values: { lead_id: "lead", public_token: "novo-token", token_expires_at: link.expires, status: "em_curso" } });
  });
});

describe("mudar o plano no backoffice", () => {
  const meeting = { selected_plan: "S3", plan_reason: "Motivo S3", calc: normalizeCalc({ nifs: [2], revenue: 8000, monthly: 999 }) };
  it("troca o plano e recalcula a mensalidade pelo catálogo, mantendo o resto da simulação", () => {
    const patch = planChangePatch(meeting, "S2", plans, []);
    expect(patch?.selected_plan).toBe("S2");
    expect(patch?.calc.monthly).toBe(computeConfiguredBudget(meeting.calc, plans[0]!, []).monthlyTotal);
    expect(patch?.calc.revenue).toBe(8000);
    expect(patch && "public_token" in patch).toBe(false);
  });
  it("recusa um plano sem preços validados", () => {
    expect(planChangePatch(meeting, "S4", plans, [])).toBeNull();
  });
});

describe("simulação ao atualizar a apresentação", () => {
  it("mantém os valores guardados e só aplica os indicadores preenchidos no diagnóstico", () => {
    const saved = normalizeCalc({ revenue: 8000, commission: 25, fixedCosts: 12000, nifs: [3] });
    const calc = proposalCalc({ ...lead, avg_commission: 33 }, saved);
    expect(calc).toMatchObject({ revenue: 8000, commission: 33, lossCommission: 33, fixedCosts: 12000, nifs: [3] });
  });
  it("uma proposta nova parte do diagnóstico", () => {
    expect(proposalCalc({ ...lead, monthly_revenue: 5000 })).toMatchObject({ revenue: 5000, commission: 30, nifs: [2] });
  });
});

describe("validade mostrada ao comercial", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  it("distingue ativo de expirado e conta os dias", () => {
    expect(linkStatus("2026-12-12T12:00:00Z", now)).toEqual({ expired: false, label: "Ativo até 12/12/2026" });
    expect(linkStatus("2026-12-10T09:00:00Z", now)).toEqual({ expired: true, label: "Expirou hoje" });
    expect(linkStatus("2026-12-09T09:00:00Z", now).label).toBe("Expirado há 1 dia");
    expect(linkStatus("2026-12-07T09:00:00Z", now).label).toBe("Expirado há 3 dias");
  });
});
