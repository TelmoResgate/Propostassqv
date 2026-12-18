import type { DeckData } from "@/components/presentation/Slide";
import { discoveryDeck, effectiveNeeds, platformDeck } from "@/lib/journey";
import { normalizeCalc, NUMBERS_ORIGIN_LABEL, type Calc, type NumbersOrigin } from "@/lib/sqv";

/** A library module as the public payload carries it; `sort` and `needs` are optional because older payloads lack them. */
type PublicModule = DeckData["modules"][number] & { sort?: number | null; needs?: string[] | null };

// Normalises the public presentation payload into the shared slide data shape.
export function deckFromPublic(p: Record<string, unknown>): { data: DeckData; deck: string[]; index: number } {
  const answers = (p["answers"] as DeckData["answers"]) ?? {};
  const content = (p["module_content"] as PublicModule[]) ?? [];
  const stored = (p["modules"] as string[]) ?? [];
  // The lead's own list of challenges replaces the consultant's estimate as soon as she touches the opening screen.
  const needs = effectiveNeeds((p["needs"] as string[]) ?? [], answers);

  // With each module's needs in the payload the roteiro is composed here exactly as on the consultant's screen:
  // opening first, modules that answer the lead's needs next, then the closing slides. Without them the stored order
  // stands, with the opening screen moved to the front.
  const canCompose = content.length > 0 && content.every((m) => Array.isArray(m.needs));
  const deck = canCompose
    ? platformDeck(
        discoveryDeck(
          stored,
          content.map((m, i) => ({ id: m.id, title: m.title, sort: m.sort ?? i, needs: m.needs ?? [] })),
          needs,
        ),
        answers ?? {},
      )
    : stored.includes("intro")
      ? ["intro", ...stored.filter((id) => id !== "intro")]
      : stored;

  // The consultant's index points into the stored deck; keep the same slide when the order changes.
  const rawIndex = Number(p["current_index"]) || 0;
  const landed = stored[Math.max(0, Math.min(rawIndex, stored.length - 1))];
  const index = landed && deck.includes(landed) ? deck.indexOf(landed) : rawIndex;

  return {
    deck,
    index,
    data: {
      restaurant: (p["restaurant"] as string) ?? null,
      contactName: (p["contact_name"] as string) ?? null,
      needs,
      answers,
      structure: (p["structure"] as NonNullable<DeckData["structure"]>) ?? {},
      modules: content,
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
