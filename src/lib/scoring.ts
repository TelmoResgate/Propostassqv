import type { Answers, BusinessStructure } from "@/lib/discovery";
import { PLAN_KEY, SERVICE_TOPICS, serviceDecision } from "@/lib/journey";
import { LEAD_NUMBERS_AT } from "@/lib/sqv";

/** Slides where the lead weighs the decision; time spent there counts as buying interest. */
export const DECISION_SLIDES = ["numeros", "calculadora", "estrategia", "lucro", "plano", "fim"];

export type Engagement = { sessions: number; lastAt: string | null; decisionSeconds: number; lastDecisionAt: string | null; joins: number; videos: number; reactivatedAt: string | null };
export type Intent = { ownNumbers: boolean; ownPlan: boolean; includedService: boolean; validated: boolean };
export type Temperature = "a_ferver" | "quente" | "morno" | "frio";
export type Priority = { score: number; temperature: Temperature; reasons: string[]; action: string; alert: "reativou" | "aderir" | null; idleDays: number | null; lastAt: string | null };

export const NO_ENGAGEMENT: Engagement = { sessions: 0, lastAt: null, decisionSeconds: 0, lastDecisionAt: null, joins: 0, videos: 0, reactivatedAt: null };
export const TEMPERATURE_LABEL: Record<Temperature, string> = { a_ferver: "A ferver", quente: "Quente", morno: "Morno", frio: "Frio" };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ms = (iso: string | null) => (iso && Number.isFinite(Date.parse(iso)) ? Date.parse(iso) : null);

export function temperature(score: number): Temperature {
  return score >= 80 ? "a_ferver" : score >= 60 ? "quente" : score >= 40 ? "morno" : "frio";
}

/** Share of the score kept after days without any interaction: 3 days −10%, 7 days −25%, 14 days −50%. */
export function decayFactor(idleDays: number): number {
  return idleDays >= 14 ? 0.5 : idleDays >= 7 ? 0.75 : idleDays >= 3 ? 0.9 : 1;
}

/** What the lead did on their own in the proposal, read from the saved answers. */
export function leadIntent(answers: Answers | null | undefined, structure: BusinessStructure | null | undefined): Intent {
  const a = answers ?? {};
  return {
    ownNumbers: typeof a[LEAD_NUMBERS_AT] === "string",
    ownPlan: typeof a[PLAN_KEY] === "string" && a[PLAN_KEY] !== "",
    includedService: SERVICE_TOPICS.some((topic) => { const d = serviceDecision(topic, a); return d.included && d.decidedAt != null; }),
    validated: structure?.responseStatus === "validated",
  };
}

const ago = (elapsed: number) => elapsed < HOUR ? "há menos de 1 hora" : elapsed < DAY ? `há ${Math.floor(elapsed / HOUR)} h` : `há ${Math.floor(elapsed / DAY)} ${Math.floor(elapsed / DAY) === 1 ? "dia" : "dias"}`;

/** Deterministic 0–100 priority for one lead; no AI involved. */
export function scoreLead(e: Engagement, intent: Intent, now: Date = new Date()): Priority {
  const t = now.getTime();
  const last = ms(e.lastAt);
  if (last == null || e.sessions + e.joins + e.decisionSeconds === 0 && ms(e.reactivatedAt) == null) {
    return { score: 0, temperature: "frio", reasons: ["Ainda não abriu a proposta"], action: "Confirmar que recebeu o link da proposta.", alert: null, idleDays: null, lastAt: e.lastAt };
  }
  const idle = Math.max(0, t - last);
  const idleDays = Math.floor(idle / DAY);
  const reasons: string[] = [];
  let points = 0;

  points += idle <= DAY ? 25 : idle <= 2 * DAY ? 18 : idle <= 7 * DAY ? 10 : 0;
  reasons.push(`Última atividade ${ago(idle)}`);

  points += e.sessions >= 3 ? 20 : e.sessions === 2 ? 14 : e.sessions === 1 ? 8 : 0;
  if (e.sessions >= 2) reasons.push(`Abriu a proposta ${e.sessions} vezes`);

  points += e.decisionSeconds >= 300 ? 18 : e.decisionSeconds >= 120 ? 12 : e.decisionSeconds >= 30 ? 6 : 0;
  if (e.decisionSeconds >= 30) reasons.push(`${Math.max(1, Math.round(e.decisionSeconds / 60))} min nos ecrãs de decisão`);

  if (e.joins > 0) { points += 20; reasons.push("Clicou em «Iniciar adesão»"); }
  if (intent.ownNumbers) { points += 8; reasons.push("Preencheu «Os seus números»"); }
  if (intent.ownPlan) { points += 6; reasons.push("Escolheu um plano"); }
  if (intent.includedService) { points += 4; reasons.push("Incluiu um serviço no orçamento"); }
  if (intent.validated) { points += 4; reasons.push("Confirmou as respostas"); }
  if (e.videos > 0) { points += 3; reasons.push("Viu vídeos"); }

  let score = Math.min(100, points) * decayFactor(idleDays);

  // A lead that wakes up and reactivates an expired proposal goes to the top for two days.
  const reactivated = ms(e.reactivatedAt);
  const sinceReactivation = reactivated == null ? null : Math.max(0, t - reactivated);
  let alert: Priority["alert"] = null;
  if (sinceReactivation != null && sinceReactivation <= 2 * DAY) { score = Math.max(score, 95); alert = "reativou"; reasons.unshift(`Reativou a proposta ${ago(sinceReactivation)}`); }
  else if (sinceReactivation != null && sinceReactivation <= 7 * DAY) { score = Math.min(100, score + 15); reasons.unshift(`Reativou a proposta ${ago(sinceReactivation)}`); }
  if (!alert && e.joins > 0 && idle <= 2 * DAY) alert = "aderir";

  score = Math.round(Math.max(0, Math.min(100, score)));
  const temp = temperature(score);
  const action = alert === "reativou" ? "Ligar hoje: a lead voltou sozinha à proposta."
    : e.joins > 0 ? "Ligar já e ajudar a concluir a adesão."
    : temp === "a_ferver" ? "Ligar hoje para fechar."
    : temp === "quente" ? "Enviar WhatsApp hoje e propor uma chamada."
    : temp === "morno" ? "Enviar WhatsApp de seguimento."
    : "Retomar o contacto com um novo motivo.";
  return { score, temperature: temp, reasons, action, alert, idleDays, lastAt: e.lastAt };
}
