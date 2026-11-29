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
/** Selected library modules always follow library order; financial slides follow them. */
export function discoveryDeck(deck: string[], modules: { id: string; title: string; sort?: number }[]): string[] {
  const selected = new Set(deck);
  const library = [...modules].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  return [...library.filter((m) => selected.has(m.id)).map((m) => m.id),
    ...["intro", "calculadora", "estrategia", "lucro", "plano", "fim"].filter((id) => selected.has(id))];
}
