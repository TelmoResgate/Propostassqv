import { computeConfiguredBudget, normalizeCalc, type Calc } from "@/lib/sqv";
import { discoveryCalc } from "@/lib/journey";
import type { Answers, BusinessStructure } from "@/lib/discovery";

type PlanRow = { id: string; name: string; monthly: number | null; setup_fee: number | null; validated: boolean };
type ExtraRow = { id: string; price: number | null; name: string; unit: string | null; validated: boolean };
type LeadScenario = {
  monthly_revenue: number | null; avg_commission: number | null; transfer_pct: number | null; avg_orders: number | null; avg_ticket: number | null;
  num_locations: number | null; business_structure: unknown; discovery_answers: unknown;
};

/** A lead has a single proposal, its first meeting (the link already sent); backoffice edits change it and never create another. */
export function proposalMeeting<T extends { created_at: string }>(meetings: readonly T[]): T | null {
  return meetings.reduce<T | null>((best, m) => (!best || Date.parse(m.created_at) < Date.parse(best.created_at) ? m : best), null);
}

/** Plan change by the consultant: same meeting and link, monthly amount re-derived from the catalog. */
export function planChangePatch(meeting: { selected_plan: string | null; plan_reason: string | null; calc: unknown }, planId: string, plans: readonly PlanRow[], extras: readonly ExtraRow[]) {
  const plan = plans.find((p) => p.id === planId && p.validated && p.monthly != null);
  if (!plan) return null;
  const calc = normalizeCalc(meeting.calc as Partial<Calc>);
  return {
    selected_plan: plan.id,
    calc: { ...calc, monthly: computeConfiguredBudget(calc, plan, extras.filter((e) => e.validated)).monthlyTotal },
    plan_reason: meeting.selected_plan === plan.id ? meeting.plan_reason : `Plano ${plan.id} — ${plan.name}, ajustado às necessidades identificadas.`,
  };
}

/**
 * Calculator for a lead's proposal. A new one starts from the diagnosis; an existing one keeps every saved
 * value and takes only the indicators the diagnosis has filled in.
 */
export function proposalCalc(lead: LeadScenario, existing?: unknown): Calc {
  const commission = lead.avg_commission == null ? null : Number(lead.avg_commission);
  const filled: Partial<Calc> = {
    ...(lead.monthly_revenue != null ? { revenue: Number(lead.monthly_revenue) } : {}),
    ...(commission != null ? { commission, lossCommission: Math.min(40, commission) } : {}),
    ...(lead.transfer_pct != null ? { transfer: Number(lead.transfer_pct) } : {}),
    ...(lead.avg_orders != null ? { orders: Number(lead.avg_orders) } : {}),
    ...(lead.avg_ticket != null ? { orderTicket: Number(lead.avg_ticket) } : {}),
  };
  const base: Partial<Calc> = existing
    ? { ...normalizeCalc(existing as Partial<Calc>), ...filled }
    : { revenue: 0, commission: 30, transfer: 30, lossCommission: 30, orders: 0, orderTicket: 20, ...filled, nifs: [Math.max(1, lead.num_locations ?? 1)] };
  return discoveryCalc(normalizeCalc(base), (lead.business_structure ?? {}) as BusinessStructure, (lead.discovery_answers ?? {}) as Answers);
}

type ProposalFields = { modules: string[]; selected_plan: string | null; plan_reason: string | null; calc: Calc };

/**
 * How the planning screen saves: an existing proposal is updated in place, so its link, validity and
 * status stay as they are; only a lead without one gets a new meeting with a fresh link.
 */
export function proposalWrite(existing: { id: string; current_index: number } | null, fields: ProposalFields, leadId: string, link: { token: string; expires: string }) {
  if (existing) return { kind: "update" as const, id: existing.id, values: { ...fields, current_index: Math.max(0, Math.min(existing.current_index, fields.modules.length - 1)) } };
  return { kind: "insert" as const, values: { ...fields, lead_id: leadId, status: "em_curso", public_token: link.token, token_expires_at: link.expires } };
}
