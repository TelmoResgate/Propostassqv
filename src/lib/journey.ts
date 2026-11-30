// Progressive discovery uses physical locations independently of virtual brands.
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { normalizeCalc, type Calc } from "@/lib/sqv";

export const RES_KEY = "reservas.jornada";
export const RES_LOCS = "reservas.lojas";
export const QR_KEY = "mesa.jornada";
export const QR_LOCS = "mesa.lojas";
export const BRANDS_KEY = "multi.marcas_confirmadas";
export type Topic = "reservas" | "mesa" | "multi";
export function moduleTopic(m: { id: string; title: string }): Topic | null {
  if (/reservas/i.test(m.title) || m.id === "reservas") return "reservas";
  if (/QR\s*Code/i.test(m.title) || ["mesa", "qr_mesa"].includes(m.id)) return "mesa";
  if (/v[aá]rios restaurantes|v[aá]rias marcas/i.test(m.title) || m.id === "multi") return "multi";
  return null;
}
export function physicalLocations(s: BusinessStructure) {
  const nifs = s.nifs?.length ? s.nifs : [{ name: "NIF 1", locations: 1 }];
  const total = nifs.reduce((a, n) => a + n.locations, 0);
  return nifs.flatMap((n, i) => Array.from({ length: Math.max(1, Math.min(100, n.locations)) }, (_, j) => ({
    id: `${i}:${j}`, nif: i, location: j,
    label: n.locationNames?.[j] || (total === 1 ? "O meu restaurante" : `${n.name || `NIF ${i + 1}`} · Loja ${j + 1}`),
    brands: n.virtualBrands?.[j] ?? 0,
  })));
}
export const locationLabels = (s: BusinessStructure) => physicalLocations(s).map((l) => l.label);
export type Recommendation = { kind: "none" } | { kind: "compare" } | { kind: "S3" | "S2"; locations: number };
export function recommendPlan(answers: Answers, structure: BusinessStructure): Recommendation {
  const r = answers[RES_KEY];
  if (r == null) return { kind: "none" };
  if (r === "saltar") return { kind: "compare" };
  return { kind: r === "nao" ? "S2" : "S3", locations: physicalLocations(structure).length };
}
export function topicAnswer(topic: Topic, answers: Answers): string | number | string[] | undefined {
  const key = topic === "reservas" ? RES_KEY : topic === "mesa" ? QR_KEY : BRANDS_KEY;
  return answers[key];
}
export function hiddenSlides(answers: Answers, modules: { id: string; title: string }[] = [{ id: "reservas", title: "Reservas" }, { id: "mesa", title: "QR Code" }, { id: "multi", title: "Vários restaurantes" }], structure: BusinessStructure = {}): string[] {
  return modules.filter((m) => {
    const topic = moduleTopic(m);
    if (topic === "reservas") return answers[RES_KEY] === "nao";
    if (topic === "mesa") return answers[QR_KEY] === "nao";
    if (topic === "multi") return answers[BRANDS_KEY] === "sim" && physicalLocations(structure).reduce((a, l) => a + 1 + l.brands, 0) <= 1;
    return false;
  }).map((m) => m.id);
}
export function discoveryCalc(value: Partial<Calc>, structure: BusinessStructure, answers: Answers): Calc {
  const locations = physicalLocations(structure);
  const picked = (key: string, response: string, existing: string[]) => {
    if (answers[response] === "nao") return [];
    const a = answers[key];
    if (!Array.isArray(a)) return answers[response] === "sim" ? locations.map((l) => l.id) : existing;
    return locations.filter((l) => a.includes(l.id) || a.includes(l.label)).map((l) => l.id);
  };
  const c = normalizeCalc(value);
  return normalizeCalc({ ...c,
    ...(structure.nifs?.length ? { nifs: structure.nifs.map((n) => n.locations), virtualBrands: structure.nifs.map((n) => n.virtualBrands ?? []) } : {}),
    qrLocations: picked(QR_LOCS, QR_KEY, c.qrLocations), reservationLocations: picked(RES_LOCS, RES_KEY, c.reservationLocations),
  });
}
export const SERVICES_SLIDE = "servicos";
export const NUMBERS_SLIDE = "numeros";
const isNumbersModule = (m: { id: string; title: string } | undefined) => !!m && (m.id === "estatisticas" || /decida com n[uú]meros/i.test(m.title));
/** Answers only the consultant decides: the public link reads them but never writes them back. */
export const consultantOnlyAnswer = (key: string) => /\.(mostrar_comparacao|base_valor)$/.test(key);
const serviceKeys = (topic: "reservas" | "mesa") => topic === "reservas" ? { on: RES_KEY, locs: RES_LOCS } : { on: QR_KEY, locs: QR_LOCS };
/** The single on/off answer per service: it skips the module and removes it from the budget. */
export function serviceAnswer(topic: "reservas" | "mesa", answers: Answers): "sim" | "nao" | undefined {
  const v = answers[serviceKeys(topic).on] ?? answers[`${topic}.servico_ativo`];
  return v === "sim" || v === "nao" ? v : undefined;
}
/** Physical restaurants where the service is wanted; every restaurant by default. Virtual brands never count. */
export function serviceLocations(topic: "reservas" | "mesa", answers: Answers, structure: BusinessStructure): string[] {
  const all = physicalLocations(structure);
  const stored = answers[serviceKeys(topic).locs];
  const picked = Array.isArray(stored) ? all.filter((l) => stored.includes(l.id) || stored.includes(l.label)).map((l) => l.id) : [];
  return picked.length ? picked : all.map((l) => l.id);
}
/** Answer patch for one service; locations may be narrowed, never to zero while active. */
export function serviceAnswerPatch(topic: "reservas" | "mesa", active: "sim" | "nao", answers: Answers, structure: BusinessStructure, locations?: string[]): Answers {
  const k = serviceKeys(topic);
  const picked = locations?.length ? locations : serviceLocations(topic, answers, structure);
  return { [`${topic}.servico_ativo`]: active, [k.on]: active, [k.locs]: active === "sim" ? picked : [] };
}
/** Unanswered services count as "Não" once the lead continues. */
export function completeServiceAnswers(answers: Answers, structure: BusinessStructure): Answers {
  return Object.assign({}, ...(["reservas", "mesa"] as const).map((topic) =>
    answers[`${topic}.servico_ativo`] == null ? serviceAnswerPatch(topic, serviceAnswer(topic, answers) ?? "nao", answers, structure) : {}));
}
/** Selected library modules always follow library order; the current-services and own-numbers screens are derived, never stored, and financial slides close the deck. */
export function discoveryDeck(deck: string[], modules: { id: string; title: string; sort?: number }[]): string[] {
  const selected = new Set(deck);
  const library = [...modules].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).filter((m) => selected.has(m.id));
  const ids = library.map((m) => m.id);
  const first = library.findIndex((m) => { const t = moduleTopic(m); return t === "reservas" || t === "mesa"; });
  if (first >= 0) ids.splice(first, 0, SERVICES_SLIDE);
  const closing = ["intro", "calculadora", "estrategia", "lucro", "plano", "fim"].filter((id) => selected.has(id));
  // The lead's own numbers only matter when a simulator follows; they come before "Decida com números" or, without it, before the first simulator.
  if (closing.some((id) => id === "calculadora" || id === "estrategia")) {
    const stats = ids.findIndex((id) => isNumbersModule(library.find((m) => m.id === id)));
    if (stats >= 0) ids.splice(stats, 0, NUMBERS_SLIDE);
    else closing.splice(closing.findIndex((id) => id !== "intro"), 0, NUMBERS_SLIDE);
  }
  return [...ids, ...closing];
}

export const PLAN_KEY = "plano.escolhido";
/** Meeting plan in force when the lead chose: a later change by the consultant voids the choice. */
export const PLAN_BASE_KEY = "plano.base";
export const planChoicePatch = (planId: string, meetingPlan: { id: string } | null): Answers => ({ [PLAN_KEY]: planId, [PLAN_BASE_KEY]: meetingPlan?.id ?? "" });
/**
 * The plan in force is the lead's own choice when there is one, otherwise the meeting's plan.
 * The suggestion follows the answers and never moves with the choice. A lead who moves to S2
 * on their own gets no reservations add-on in the budget; the wanted restaurants are returned apart.
 */
export function planChoice<P extends { id: string }>(answers: Answers, meetingPlan: P | null, plans: P[], calc: Calc, structure: BusinessStructure) {
  const stored = answers[PLAN_KEY];
  const current = answers[PLAN_BASE_KEY] === (meetingPlan?.id ?? "");
  const chosen = current && typeof stored === "string" ? plans.find((p) => p.id === stored) : undefined;
  const plan = chosen ?? meetingPlan;
  const rec = recommendPlan(answers, structure);
  const suggestedId = (rec.kind === "S2" || rec.kind === "S3") && plans.some((p) => p.id === rec.kind) ? rec.kind : meetingPlan?.id ?? null;
  const ownChoice = !!chosen && chosen.id !== meetingPlan?.id;
  return { plan, suggestedId, ownChoice, wantedReservations: calc.reservationLocations,
    calc: ownChoice && chosen.id === "S2" ? { ...calc, reservationLocations: [] } : calc };
}
