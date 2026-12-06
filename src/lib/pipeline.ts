import { statusLabel } from "@/lib/sqv";

/**
 * Commercial cycle of a lead, in the order the consultant works it: a proposal is prepared and sent cold,
 * followed up once the lead opens it, and a meeting happens only when one is really booked.
 */
export type StageId = "novas" | "enviada" | "acompanhamento" | "reuniao" | "concluidas";
export type Stage = { id: StageId; label: string; hint: string; statuses: readonly string[] };

export const STAGES: readonly Stage[] = [
  { id: "novas", label: "Novas / Descoberta", hint: "Pesquisadas, proposta em preparação ou pronta a enviar", statuses: ["nova"] },
  { id: "enviada", label: "Apresentação Enviada", hint: "Link enviado, à espera da primeira abertura", statuses: ["link_enviado"] },
  { id: "acompanhamento", label: "Em Acompanhamento", hint: "Abriram a proposta ou estão em contacto", statuses: ["acompanhamento"] },
  { id: "reuniao", label: "Reunião", hint: "Reunião marcada ou feita", statuses: ["agendada", "realizada", "proposta"] },
  { id: "concluidas", label: "Concluídas", hint: "Ganhas e perdidas", statuses: ["confirmada", "nao_avancou"] },
];
export const WON_STATUS = "confirmada";
export const LOST_STATUS = "nao_avancou";
/** Days in the same stage after which an open lead counts as stalled. */
export const STALLED_DAYS = 7;
const HOT_HOURS = 48;

export function stageOf(status: string): StageId {
  return STAGES.find((s) => s.statuses.includes(status))?.id ?? "novas";
}

/** Status a lead takes when dropped on a column; a lead already in that column keeps its own. */
export function statusForStage(stage: StageId, current: string): string {
  if (stageOf(current) === stage) return current;
  return stage === "novas" ? "nova" : stage === "enviada" ? "link_enviado" : stage === "acompanhamento" ? "acompanhamento" : stage === "reuniao" ? "agendada" : WON_STATUS;
}

/** Only recognised columns and explicit closing outcomes may change a card's status. */
export function statusForDrop(target: string, current: string): string {
  if (target === "outcome:confirmada" || target === "outcome-tab:confirmada") return WON_STATUS;
  if (target === "outcome:nao_avancou" || target === "outcome-tab:nao_avancou") return LOST_STATUS;
  const stage = STAGES.find((s) => s.id === target && s.id !== "concluidas");
  return stage ? statusForStage(stage.id, current) : current;
}

/** Sending the presentation moves only a lead still in discovery; later stages are never pulled back. */
export function statusAfterPresentationSent(current: string): string {
  return current === "nova" ? "link_enviado" : current;
}

/** Sending the sign-up link means active follow-up, unless a meeting or a final outcome already says more. */
export function statusAfterJoinLinkSent(current: string): string {
  return current === "nova" || current === "link_enviado" ? "acompanhamento" : current;
}

export function daysInStage(since: string | null | undefined, now = new Date()): number {
  const at = Date.parse(since ?? "");
  return Number.isFinite(at) ? Math.max(0, Math.floor((now.getTime() - at) / 86_400_000)) : 0;
}

export function isStalled(status: string, since: string | null | undefined, now = new Date()): boolean {
  return stageOf(status) !== "concluidas" && daysInStage(since, now) > STALLED_DAYS;
}

/** A lead is hot when it opened or reactivated its proposal in the last 48 hours. */
export function isHot(e: { lastAt: string | null; reactivatedAt: string | null } | null | undefined, now = new Date()): boolean {
  const recent = (iso: string | null) => { const t = Date.parse(iso ?? ""); return Number.isFinite(t) && now.getTime() - t <= HOT_HOURS * 3_600_000; };
  return !!e && (recent(e.lastAt) || recent(e.reactivatedAt));
}

export const stageChangeNote = (status: string) => `Estado alterado para ${statusLabel(status)}`;
