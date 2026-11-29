// Lead journey on the shared link: business structure onboarding, per-topic interstitials and plan recommendation.
import type { Answers, BusinessStructure } from "@/lib/discovery";

export const RES_KEY = "reservas.jornada"; // "sim" | "site" | "nao" | "saltar"
export const RES_LOCS = "reservas.lojas"; // string[] of location labels

/** Labels for every location of the structure, e.g. "NIF 1 · Loja 2". One location when structure is single/empty. */
export function locationLabels(s: BusinessStructure): string[] {
  const nifs = (s.nifs ?? []).filter((n) => n.locations > 0);
  if (!nifs.length) return ["O meu restaurante"];
  if (nifs.length === 1 && nifs[0]!.locations === 1) return ["O meu restaurante"];
  return nifs.flatMap((n, i) => Array.from({ length: n.locations }, (_, j) => `${n.name || `NIF ${i + 1}`} · Loja ${j + 1}`));
}

export type Recommendation =
  | { kind: "none" }
  | { kind: "compare" }
  | { kind: "S3" | "S2"; locations: number }
  | { kind: "mixed"; s3: string[]; s2: string[] };

export function recommendPlan(answers: Answers, structure: BusinessStructure): Recommendation {
  const r = answers[RES_KEY];
  if (r == null) return { kind: "none" };
  if (r === "saltar") return { kind: "compare" };
  const all = locationLabels(structure);
  if (r === "nao") return { kind: "S2", locations: all.length };
  if (r === "site") return { kind: "S3", locations: all.length };
  const picked = Array.isArray(answers[RES_LOCS]) ? (answers[RES_LOCS] as string[]).filter((l) => all.includes(l)) : all;
  const s3 = all.filter((l) => picked.includes(l));
  const s2 = all.filter((l) => !picked.includes(l));
  if (!s3.length) return { kind: "S2", locations: all.length };
  if (!s2.length) return { kind: "S3", locations: all.length };
  return { kind: "mixed", s3, s2 };
}

/** Slides the lead decided not to see. */
export function hiddenSlides(answers: Answers): string[] {
  return answers[RES_KEY] === "nao" ? ["reservas"] : [];
}
