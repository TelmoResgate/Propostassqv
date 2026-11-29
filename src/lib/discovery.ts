// Discovery questions per module, lead answers, divergences and executive summary.
export type QuestionType = "single" | "multi" | "text" | "number";
export type MappedField = "avg_commission" | "avg_orders" | "avg_ticket" | "num_locations";
export type Question = { id: string; text: string; type: QuestionType; options?: string[]; maps?: MappedField };
export type AnswerValue = string | string[] | number;
export type Answers = Record<string, AnswerValue>; // key: `${moduleId}.${questionId}`
export type StructureNif = { name: string; locations: number; locationNames?: string[]; locationAddresses?: string[]; virtualBrands?: number[]; virtualBrandNames?: string[][] };
export type BusinessStructure = { kind?: "single" | "group"; nifs?: StructureNif[]; responseStatus?: "draft" | "validated"; savedAt?: string; welcomeStep?: "confirm" | "count" | "nifs"; discoverySteps?: Record<string, "question" | "locations" | "brands"> };

export const MAPPED_LABELS: Record<MappedField, string> = {
  avg_commission: "Comissão média (%)",
  avg_orders: "Pedidos por mês",
  avg_ticket: "Ticket médio (€)",
  num_locations: "Número de localizações",
};

export const answerKey = (moduleId: string, qid: string) => `${moduleId}.${qid}`;

export function parseQuestions(v: unknown): Question[] {
  if (!Array.isArray(v)) return [];
  return v.filter((q): q is Question => !!q && typeof q === "object" && typeof (q as Question).id === "string" && typeof (q as Question).text === "string");
}

export function isAnswered(v: AnswerValue | undefined): boolean {
  if (v == null) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "number") return Number.isFinite(v);
  return v.trim() !== "";
}

export function formatAnswer(v: AnswerValue | undefined): string {
  if (!isAnswered(v)) return "—";
  return Array.isArray(v) ? v.join(", ") : String(v);
}

type ModuleQ = { id: string; title: string; discovery_questions: unknown };
type LeadNums = Partial<Record<MappedField, number | null>>;

export type Divergence = { field: MappedField; label: string; lead: number | null; answer: number };

/** Numeric answers that differ more than 10% from what the consultant registered (or fill an empty field). */
export function findDivergences(modules: ModuleQ[], answers: Answers, lead: LeadNums): Divergence[] {
  const out: Divergence[] = [];
  for (const m of modules) for (const q of parseQuestions(m.discovery_questions)) {
    if (!q.maps) continue;
    const a = Number(answers[answerKey(m.id, q.id)]);
    if (!isAnswered(answers[answerKey(m.id, q.id)]) || !Number.isFinite(a)) continue;
    const l = lead[q.maps];
    const ln = l == null ? null : Number(l);
    if (ln == null || !Number.isFinite(ln) || ln === 0) { if (a !== ln) out.push({ field: q.maps, label: MAPPED_LABELS[q.maps], lead: ln, answer: a }); continue; }
    if (Math.abs(a - ln) / Math.abs(ln) > 0.1) out.push({ field: q.maps, label: MAPPED_LABELS[q.maps], lead: ln, answer: a });
  }
  return out;
}

export function structureTotals(s: BusinessStructure) {
  const nifs = (s.nifs ?? []).filter((n) => n.locations > 0);
  return { nifs: nifs.length, locations: nifs.reduce((t, n) => t + n.locations, 0) };
}

/** Plain-language summary for the consultant before the closing meeting. */
export function executiveSummary(modules: ModuleQ[], answers: Answers, structure: BusinessStructure, divergences: Divergence[]): string[] {
  const lines: string[] = [];
  let total = 0, done = 0;
  for (const m of modules) for (const q of parseQuestions(m.discovery_questions)) { total++; if (isAnswered(answers[answerKey(m.id, q.id)])) done++; }
  lines.push(`Respondeu a ${done} de ${total} perguntas.`);
  const get = (k: string) => answers[k];
  const est = get("entregas.estafetas");
  if (est === "Não tenho estafetas") lines.push("Não tem estafetas: apresentar a frota própria na app SQV ou os parceiros (Uber Direct, Catcher, Deliveryforyou).");
  else if (isAnswered(est)) lines.push(`Entregas: ${formatAnswer(est)}.`);
  if (get("loja.website") === "Não" || get("loja.encomendas_site") === "Não") lines.push("Não vende no próprio website: a loja online é uma oportunidade direta.");
  if (get("app.app") === "Não") lines.push("Não tem app própria.");
  if (get("app.base_dados") === "Não") lines.push("Não tem base de dados de clientes: destacar fidelização e marketing.");
  if (get("gestao.centralizado") === "Não") lines.push("Pedidos dispersos por vários sistemas: destacar a gestão centralizada.");
  if (get("reservas.reservas") === "Não") lines.push("Não aceita reservas online.");
  const plat = get("comissoes.plataformas");
  if (Array.isArray(plat) && plat.length && !plat.includes("Nenhuma")) lines.push(`Vende em ${plat.join(", ")}.`);
  const t = structureTotals(structure);
  if (t.nifs) lines.push(`Estrutura: ${t.nifs} NIF${t.nifs > 1 ? "s" : ""} e ${t.locations} localizaç${t.locations > 1 ? "ões" : "ão"}.`);
  for (const d of divergences) lines.push(`Divergência em ${d.label}: registado ${d.lead ?? "—"}, a lead indicou ${d.answer}.`);
  return lines;
}

const whole = (n: unknown, min: number, max: number) => Math.max(min, Math.min(max, Math.floor(typeof n === "number" && Number.isFinite(n) ? n : min)));
const lastWithBrands = (brands: number[]) => brands.map((b) => b > 0).lastIndexOf(true);
const composed = (n: StructureNif, brands: number[]): StructureNif => ({ name: n.name, locations: brands.length, virtualBrands: brands });

/** Composition of one NIF: only counts matter, so names and addresses from older answers are ignored. */
export function nifComposition(n: StructureNif) {
  const physical = whole(n.locations, 1, 100);
  const brands = Array.from({ length: physical }, (_, j) => whole(n.virtualBrands?.[j], 0, 50));
  const virtual = brands.reduce((a, b) => a + b, 0);
  return { physical, brands, virtual, points: physical + virtual };
}

/** Points of sale = physical restaurants + virtual brands. A new point starts as a physical restaurant; removing one drops a virtual brand first. */
export function setPointsOfSale(n: StructureNif, total: number): StructureNif {
  const c = nifComposition(n);
  const brands = [...c.brands];
  let diff = whole(total, 1, 5100) - c.points;
  for (; diff > 0 && brands.length < 100; diff--) brands.push(0);
  for (; diff < 0; diff++) {
    const j = lastWithBrands(brands);
    if (j >= 0) brands[j] = (brands[j] ?? 1) - 1; else if (brands.length > 1) brands.pop();
  }
  return composed(n, brands);
}

/** Changing how many points are physical keeps the declared total: the difference moves to or from virtual brands. */
export function setPhysical(n: StructureNif, count: number): StructureNif {
  const c = nifComposition(n);
  const brands = [...c.brands];
  const target = whole(count, 1, Math.min(100, c.points));
  while (brands.length > target) brands[0] = Math.min(50, (brands[0] ?? 0) + (brands.pop() ?? 0) + 1);
  while (brands.length < target) {
    const j = lastWithBrands(brands);
    if (j < 0) break;
    brands[j] = (brands[j] ?? 1) - 1; brands.push(0);
  }
  return composed(n, brands);
}

export function setBrands(n: StructureNif, restaurant: number, count: number): StructureNif {
  const c = nifComposition(n);
  return composed(n, c.brands.map((b, j) => j === restaurant ? whole(count, 0, 50) : b));
}

/** "Saltar" on the opening form assumes the simplest business. */
export const SIMPLEST_STRUCTURE: BusinessStructure = { kind: "single", nifs: [{ name: "NIF 1", locations: 1, virtualBrands: [0] }] };
