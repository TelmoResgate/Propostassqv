export type PresentationEvent = {
  session_id: string;
  type: string;
  slide: string | null;
  data: Record<string, unknown> | null;
  created_at: string;
};
export type Heat = "quente" | "interessada" | "fria";

/** Consume lazy requests immediately and handle both API errors and network failures. */
export async function runBackground(request: PromiseLike<{ error: unknown }>): Promise<void> {
  try {
    const { error } = await request;
    if (error) console.error("Não foi possível guardar o evento.");
  } catch {
    console.error("Não foi possível enviar o pedido.");
  }
}

export function summarize(events: PresentationEvent[], deckSize = 0, now = Date.now()) {
  const sessions = new Set(events.filter((e) => e.type === "open").map((e) => e.session_id));
  const slideTime: Record<string, number> = {};
  const slideViews: Record<string, number> = {};
  for (const e of events)
    if (e.type === "slide" && e.slide) {
      slideViews[e.slide] = (slideViews[e.slide] ?? 0) + 1;
      slideTime[e.slide] = (slideTime[e.slide] ?? 0) + Math.max(0, Number(e.data?.["seconds"]) || 0);
    }
  const videos = events.filter((e) => e.type === "video").length;
  const links: Record<string, number> = {};
  for (const e of events)
    if (e.type === "link") {
      const k = String(e.data?.["host"] ?? "link");
      links[k] = (links[k] ?? 0) + 1;
    }
  const joins = events.filter((e) => e.type === "join").length;
  const totalSeconds = Object.values(slideTime).reduce((a, b) => a + b, 0);
  const seen = Object.keys(slideViews).length;
  const last = events
    .filter((e) => e.type !== "slide" || Number(e.data?.["seconds"]) >= 2)
    .reduce((m, e) => Math.max(m, Date.parse(e.created_at)), 0);
  const heat = leadHeat({
    opens: sessions.size,
    joins,
    seenPct: deckSize ? seen / deckSize : 0,
    videos,
    lastAt: last,
    now,
  });
  const top = Object.entries(slideTime).sort((a, b) => b[1] - a[1]);
  return {
    opens: sessions.size,
    slideTime,
    slideViews,
    top,
    videos,
    links,
    joins,
    totalSeconds,
    seen,
    lastAt: last || null,
    heat,
  };
}

/** Quente: clicou Aderir ou abriu 3+ vezes. Interessada: viu >60% dos slides, um vídeo, ou abriu 2 vezes. Senão fria. */
export function leadHeat(s: {
  opens: number;
  joins: number;
  seenPct: number;
  videos: number;
  lastAt: number;
  now: number;
}): Heat {
  if (s.joins > 0 || s.opens >= 3) return "quente";
  if (s.seenPct > 0.6 || s.videos > 0 || s.opens >= 2) return "interessada";
  return "fria";
}
