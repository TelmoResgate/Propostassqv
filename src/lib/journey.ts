// Progressive discovery uses physical locations independently of virtual brands.
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { isSpecial, normalizeCalc, usesPlatforms, type Calc } from "@/lib/sqv";

export const RES_KEY = "reservas.jornada";
export const RES_LOCS = "reservas.lojas";
export const QR_KEY = "mesa.jornada";
export const QR_LOCS = "mesa.lojas";
export const MISSED_SLIDE = "ficou_por_ver";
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
  return nifs.flatMap((n, i) =>
    Array.from({ length: Math.max(1, Math.min(100, n.locations)) }, (_, j) => ({
      id: `${i}:${j}`,
      nif: i,
      location: j,
      label:
        n.locationNames?.[j] || (total === 1 ? "O meu restaurante" : `${n.name || `NIF ${i + 1}`} · Loja ${j + 1}`),
      brands: n.virtualBrands?.[j] ?? 0,
    })),
  );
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
/**
 * Structural hiding only: a module that cannot apply to this business (several restaurants/brands with only one
 * storefront). What the lead chooses not to see is never hidden here; see `skippedSlides`.
 */
export function hiddenSlides(
  answers: Answers,
  modules: { id: string; title: string }[] = [
    { id: "reservas", title: "Reservas" },
    { id: "mesa", title: "QR Code" },
    { id: "multi", title: "Vários restaurantes" },
  ],
  structure: BusinessStructure = {},
): string[] {
  return modules
    .filter((m) => {
      const topic = moduleTopic(m);
      if (topic === "multi")
        return answers[BRANDS_KEY] === "sim" && physicalLocations(structure).reduce((a, l) => a + 1 + l.brands, 0) <= 1;
      return false;
    })
    .map((m) => m.id);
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
  return normalizeCalc({
    ...c,
    ...(structure.nifs?.length
      ? {
          nifs: structure.nifs.map((n) => n.locations),
          virtualBrands: structure.nifs.map((n) => n.virtualBrands ?? []),
        }
      : {}),
    qrLocations: picked(QR_LOCS, QR_KEY, c.qrLocations),
    reservationLocations: picked(RES_LOCS, RES_KEY, c.reservationLocations),
  });
}
export const SERVICES_SLIDE = "servicos";
export const NUMBERS_SLIDE = "numeros";
export const VIDEOS_SLIDE = "testemunhos";
const isNumbersModule = (m: { id: string; title: string } | undefined) =>
  !!m && (m.id === "estatisticas" || /decida com n[uú]meros/i.test(m.title));
/** Answers only the consultant decides: the public link reads them but never writes them back. */
export const consultantOnlyAnswer = (key: string) =>
  /\.(mostrar_comparacao|base_valor)$/.test(key) || key.startsWith("extra.");

/** Ilhas (Açores e Madeira): códigos postais que começam por 9 (ex: 9000-001, 9500-123). */
export const isIslandPostalCode = (addressOrPostal: string | null | undefined): boolean =>
  /\b9\d{3}-\d{3}\b/.test(addressOrPostal ?? "");
export type ServiceTopic = "reservas" | "mesa";
export const SERVICE_TOPICS = ["reservas", "mesa"] as const;
export const SERVICE_NAME: Record<ServiceTopic, string> = { reservas: "Reservas", mesa: "QR Code de mesa" };
/**
 * Per service the answers hold three separate facts: whether the lead uses one today (`servico_ativo`),
 * whether a lead who does not still wants to see the module (`quer_ver`), and whether it is in the quote (`on`).
 */
const serviceKeys = (topic: ServiceTopic) => ({
  ...(topic === "reservas" ? { on: RES_KEY, locs: RES_LOCS } : { on: QR_KEY, locs: QR_LOCS }),
  uses: `${topic}.servico_ativo`,
  wants: `${topic}.quer_ver`,
  decidedAt: `${topic}.incluir_em`,
  seenAt: `${topic}.visto_em`,
});
const yesNo = (v: unknown): "sim" | "nao" | undefined => (v === "sim" || v === "nao" ? v : undefined);
/** Whether the lead uses such a service today; answers from before that question fall back to the quote flag. */
export function serviceAnswer(topic: ServiceTopic, answers: Answers): "sim" | "nao" | undefined {
  const k = serviceKeys(topic);
  return yesNo(answers[k.uses] ?? answers[k.on]);
}
/** Asked only to a lead who uses no such service today; "não" is an explicit refusal to see the module. */
export const moduleInterest = (topic: ServiceTopic, answers: Answers) => yesNo(answers[serviceKeys(topic).wants]);
/**
 * The module is presented unless the lead explicitly said she does not want to see it. Not using the service today,
 * or leaving it out of the quote, never hides it: she may still be curious.
 */
export function moduleShown(topic: ServiceTopic, answers: Answers): boolean {
  return moduleInterest(topic, answers) !== "nao";
}

// ---- What the lead chooses to see -------------------------------------------
/** The lead's own, reversible choice about a library module: "nao" skips it, "sim" brings it back. */
export const moduleViewKey = (id: string) => `modulo.${id}.ver`;
export const moduleViewPatch = (id: string, view: boolean): Answers => ({ [moduleViewKey(id)]: view ? "sim" : "nao" });
/** Only library modules can be skipped; the special slides (opening, numbers, simulators, plan, closing…) never can. */
export const canSkipSlide = (id: string) => !isSpecial(id);
/**
 * A module the lead chose not to see. An explicit "sim" always wins over an earlier refusal, including the
 * "Quer ver…?" answer of the services screen, so a skipped module can always be brought back.
 */
export function isModuleSkipped(m: { id: string; title: string }, answers: Answers): boolean {
  if (!canSkipSlide(m.id)) return false;
  const own = answers[moduleViewKey(m.id)];
  if (own === "sim") return false;
  if (own === "nao") return true;
  const topic = moduleTopic(m);
  return (topic === "reservas" || topic === "mesa") && moduleInterest(topic, answers) === "nao";
}
/** Skipped modules stay in the roteiro (shown muted, with a way back); only navigation steps over them. */
export const skippedSlides = (answers: Answers, modules: { id: string; title: string }[]): string[] =>
  modules.filter((m) => isModuleSkipped(m, answers)).map((m) => m.id);

// ---- The challenges the lead confirms on the opening screen -----------------
export const NEEDS_KEY = "desafios.escolhidos";
/** Until the lead touches the opening screen the consultant's estimate stands; her own list replaces it afterwards. */
export function effectiveNeeds(estimated: string[], answers: Answers): string[] {
  const own = answers[NEEDS_KEY];
  return Array.isArray(own) ? own : estimated;
}

/** Only an explicit choice at the end of the module (or in the answers editor) counts as a decision. */
const includeDecided = (topic: ServiceTopic, answers: Answers) =>
  typeof answers[serviceKeys(topic).decidedAt] === "string";
/** Physical restaurants where the service is wanted; every restaurant by default. Virtual brands never count. */
export function serviceLocations(topic: ServiceTopic, answers: Answers, structure: BusinessStructure): string[] {
  const all = physicalLocations(structure);
  const stored = answers[serviceKeys(topic).locs];
  const picked = Array.isArray(stored)
    ? all.filter((l) => stored.includes(l.id) || stored.includes(l.label)).map((l) => l.id)
    : [];
  return picked.length ? picked : all.map((l) => l.id);
}
/**
 * Answer patch for "uses this service today". Using it puts the service in the quote and not using it leaves it out,
 * unless the lead already decided at the end of a module they still see. Picking restaurants always includes it.
 */
export function serviceAnswerPatch(
  topic: ServiceTopic,
  active: "sim" | "nao",
  answers: Answers,
  structure: BusinessStructure,
  locations?: string[],
): Answers {
  const k = serviceKeys(topic);
  const picked = locations?.length ? locations : serviceLocations(topic, answers, structure);
  const shown = active === "sim" || answers[k.wants] === "sim";
  const include = locations?.length
    ? true
    : shown && includeDecided(topic, answers)
      ? answers[k.on] === "sim"
      : active === "sim";
  return { [k.uses]: active, [k.on]: include ? "sim" : "nao", [k.locs]: include ? picked : [] };
}
/** Answer to "Quer ver…?": seeing the module never adds it to the quote; refusing skips it and takes it out. */
export function moduleInterestPatch(topic: ServiceTopic, wants: "sim" | "nao"): Answers {
  const k = serviceKeys(topic);
  return wants === "sim" ? { [k.wants]: "sim" } : { [k.wants]: "nao", [k.on]: "nao", [k.locs]: [] };
}
/** The lead's explicit "Quero incluir / Não quero incluir": leaving it out keeps every other answer. */
export function includePatch(
  topic: ServiceTopic,
  include: boolean,
  answers: Answers,
  structure: BusinessStructure,
  at: string,
): Answers {
  const k = serviceKeys(topic);
  return {
    [k.on]: include ? "sim" : "nao",
    [k.decidedAt]: at,
    ...(include ? { [k.locs]: serviceLocations(topic, answers, structure) } : {}),
  };
}
/** Recorded the first time the lead opens the module; it never changes what the quote contains. */
export const moduleSeenPatch = (topic: ServiceTopic, at: string): Answers => ({ [serviceKeys(topic).seenAt]: at });
export const isSeenAnswer = (key: string) => /\.visto_em$/.test(key);
/** What the consultant needs to know per service: use today, module seen, and the quote decision with its date. */
export function serviceDecision(topic: ServiceTopic, answers: Answers) {
  const k = serviceKeys(topic);
  const at = (key: string) => (typeof answers[key] === "string" ? String(answers[key]) : null);
  return {
    uses: serviceAnswer(topic, answers),
    shown: moduleShown(topic, answers),
    seenAt: at(k.seenAt),
    included: answers[k.on] === "sim",
    decidedAt: includeDecided(topic, answers) ? at(k.decidedAt) : null,
  };
}
/** Service modules presented in this deck, in deck order: the ones the lead has not skipped. */
export function shownServiceTopics(modules: { id: string; title: string }[], answers: Answers): ServiceTopic[] {
  return SERVICE_TOPICS.filter((topic) =>
    modules.some((m) => moduleTopic(m) === topic && !isModuleSkipped(m, answers)),
  );
}
/** Unanswered services count as "Não" once the lead continues. */
export function completeServiceAnswers(answers: Answers, structure: BusinessStructure): Answers {
  return Object.assign(
    {},
    ...(["reservas", "mesa"] as const).map((topic) =>
      answers[`${topic}.servico_ativo`] == null
        ? serviceAnswerPatch(topic, serviceAnswer(topic, answers) ?? "nao", answers, structure)
        : {},
    ),
  );
}
/**
 * The opening screen comes first. Selected library modules follow library order, except that, when the lead's needs
 * are known, the modules that answer them come first (stable within each group). The current-services and
 * own-numbers screens are derived, never stored, and financial slides close the deck.
 */
export function discoveryDeck(
  deck: string[],
  modules: { id: string; title: string; sort?: number; needs?: string[] }[],
  needs?: string[],
): string[] {
  const selected = new Set(deck);
  const wanted = new Set(needs ?? []);
  const answers = (m: { needs?: string[] }) => (m.needs ?? []).some((n) => wanted.has(n));
  const sorted = [...modules].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).filter((m) => selected.has(m.id));
  const library = wanted.size ? [...sorted.filter(answers), ...sorted.filter((m) => !answers(m))] : sorted;
  const ids = library.map((m) => m.id);
  const first = library.findIndex((m) => {
    const t = moduleTopic(m);
    return t === "reservas" || t === "mesa";
  });
  if (first >= 0) ids.splice(first, 0, SERVICES_SLIDE);
  const opening = selected.has("intro") ? ["intro"] : [];
  const closing = ["calculadora", "estrategia", "lucro", "plano", "fim"].filter((id) => selected.has(id));
  // The lead's own numbers only matter when a simulator follows; they come before "Decida com números" or, without it, before the first simulator.
  if (closing.some((id) => id === "calculadora" || id === "estrategia")) {
    const stats = ids.findIndex((id) => isNumbersModule(library.find((m) => m.id === id)));
    if (stats >= 0) ids.splice(stats, 0, NUMBERS_SLIDE);
    else closing.unshift(NUMBERS_SLIDE);
  }

  // Separador «Ficou por ver» imediatamente antes do plano comercial
  const planAt = closing.indexOf("plano");
  if (planAt >= 0) {
    closing.splice(planAt, 0, MISSED_SLIDE);
    closing.splice(planAt, 0, VIDEOS_SLIDE);
  }

  // Testimonial videos are derived, never stored: they sit right before the plan screen.
  const planAt = closing.indexOf("plano");
  if (planAt >= 0) closing.splice(planAt, 0, VIDEOS_SLIDE);
  return [...opening, ...ids, ...closing];
}

export const OPPORTUNITY_SLIDE = "oportunidade";
const SIMULATOR_SLIDES = ["calculadora", "estrategia", "lucro"];
/** Screens derived from the answers: the consultant never adds or stores them. */
export const isDerivedSlide = (id: string) =>
  id === SERVICES_SLIDE ||
  id === NUMBERS_SLIDE ||
  id === OPPORTUNITY_SLIDE ||
  id === VIDEOS_SLIDE ||
  id === MISSED_SLIDE;
/**
 * A restaurant that does not sell on delivery platforms has nothing to compare: the platform simulators give way
 * to one opportunity screen, in the place of the first. Display only; the stored deck keeps the simulators.
 */
export function platformDeck(deck: string[], answers: Answers): string[] {
  if (usesPlatforms(answers) !== "nao") return deck;
  const first = deck.findIndex((id) => SIMULATOR_SLIDES.includes(id));
  if (first < 0) return deck;
  const rest = deck.filter((id) => !SIMULATOR_SLIDES.includes(id));
  rest.splice(first, 0, OPPORTUNITY_SLIDE);
  return rest;
}

export const PLAN_KEY = "plano.escolhido";
/** Meeting plan in force when the lead chose: a later change by the consultant voids the choice. */
export const PLAN_BASE_KEY = "plano.base";
export const planChoicePatch = (planId: string, meetingPlan: { id: string } | null): Answers => ({
  [PLAN_KEY]: planId,
  [PLAN_BASE_KEY]: meetingPlan?.id ?? "",
});
/**
 * The plan in force is the lead's own choice when there is one, otherwise the meeting's plan.
 * The suggestion follows the answers and never moves with the choice. A lead who moves to S2
 * on their own gets no reservations add-on in the budget; one who explicitly asked to include
 * reservations is moved to S3, which already carries them. The wanted restaurants are returned apart.
 */
export function planChoice<P extends { id: string }>(
  answers: Answers,
  meetingPlan: P | null,
  plans: P[],
  calc: Calc,
  structure: BusinessStructure,
) {
  const stored = answers[PLAN_KEY];
  const current = answers[PLAN_BASE_KEY] === (meetingPlan?.id ?? "");
  const chosen = current && typeof stored === "string" ? plans.find((p) => p.id === stored) : undefined;
  const wantsReservations = includeDecided("reservas", answers) && answers[RES_KEY] === "sim";
  const s3 = plans.find((p) => p.id === "S3");
  const upgraded = !!s3 && chosen?.id === "S2" && meetingPlan?.id !== "S2" && wantsReservations;
  const plan = upgraded ? s3 : (chosen ?? meetingPlan);
  const rec = recommendPlan(answers, structure);
  const suggestedId =
    (rec.kind === "S2" || rec.kind === "S3") && plans.some((p) => p.id === rec.kind)
      ? rec.kind
      : (meetingPlan?.id ?? null);
  const ownChoice = !!chosen && !!plan && plan.id !== meetingPlan?.id;
  return {
    plan,
    suggestedId,
    ownChoice,
    upgraded,
    wantedReservations: calc.reservationLocations,
    calc: ownChoice && plan.id === "S2" && !wantsReservations ? { ...calc, reservationLocations: [] } : calc,
  };
}
