import type { DeckData } from "@/components/presentation/Slide";
import { normalizeCalc, NUMBERS_ORIGIN_LABEL, type Calc, type NumbersOrigin } from "@/lib/sqv";

// Normalises the public presentation payload into the shared slide data shape.
export function deckFromPublic(p: Record<string, unknown>): { data: DeckData; deck: string[]; index: number } {
  return {
    deck: (p["modules"] as string[]) ?? [],
    index: Number(p["current_index"]) || 0,
    data: {
      restaurant: (p["restaurant"] as string) ?? null,
      contactName: (p["contact_name"] as string) ?? null,
      needs: (p["needs"] as string[]) ?? [],
      answers: (p["answers"] as DeckData["answers"]) ?? {},
      structure: (p["structure"] as NonNullable<DeckData["structure"]>) ?? {},
      modules: (p["module_content"] as DeckData["modules"]) ?? [],
      calc: normalizeCalc((p["calc"] as Partial<Calc>) ?? {}),
      plan: (p["plan"] as DeckData["plan"]) ?? null,
      plans: (p["plans"] as DeckData["plans"]) ?? [],
      suggestedPlan: (p["suggested_plan"] as string) ?? null,
      wantedReservations: (p["wanted_reservations"] as string[]) ?? [],
      planUpgraded: p["plan_upgraded"] === true,
      commercialConditions: (p["commercial_conditions"] as string) ?? null,
      setupTotal: typeof p["setup_total"] === "number" ? p["setup_total"] : undefined,
      planReason: (p["plan_reason"] as string) ?? null,
      extras: (p["extras"] as DeckData["extras"]) ?? [],
      registerUrl: (p["register_url"] as string) ?? "https://sistemaquevende.pt/?c=pysmqeh",
      demoUrl: (p["demo_url"] as string) ?? null,
      ...(typeof p["numbers_origin"] === "string" && p["numbers_origin"] in NUMBERS_ORIGIN_LABEL
        ? { numbersOrigin: p["numbers_origin"] as NumbersOrigin }
        : {}),
    },
  };
}
