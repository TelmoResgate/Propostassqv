import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slide } from "@/components/presentation/Slide";
import { deckFromPublic } from "@/lib/deck";
import { SPECIAL_SLIDES, isSpecial, LEAD_NUMBER_KEYS, type Calc, type LeadCalcKey } from "@/lib/sqv";
import { NUMBERS_SLIDE } from "@/lib/journey";
import type { Answers } from "@/lib/discovery";

export type TrackFn = (type: "slide" | "video" | "link", slide: string | null, data?: Record<string, unknown>) => void;

export function PresentationViewer({
  payload,
  onJoin,
  onTrack,
  hidden = [],
  gate,
  banner,
  storageKey,
  onAnswers,
}: {
  payload: Record<string, unknown>;
  onJoin?: () => void;
  onTrack?: TrackFn;
  hidden?: string[];
  gate?: (slide: string) => ReactNode | null;
  banner?: (slide: string) => ReactNode | null;
  storageKey?: string;
  onAnswers?: ((patch: Answers) => void) | undefined;
}) {
  const { data: shared, deck: fullDeck, index: consultantIndex } = deckFromPublic(payload);
  const deck = fullDeck.filter((d) => !hidden.includes(d));
  // The lead's own simulation lives only in this browser and never writes to the meeting.
  const [localCalc, setLocalCalc] = useState<Partial<Calc> | null>(null);
  // New numbers from the lead replace whatever they had tried on those sliders; the other sliders keep their position.
  const answer =
    onAnswers &&
    ((patch: Answers) => {
      if (Object.values(LEAD_NUMBER_KEYS).some((key) => key in patch))
        setLocalCalc((c) => {
          if (!c) return c;
          const next = { ...c };
          for (const key of [
            "orders",
            "orderTicket",
            "commission",
            "lossCommission",
            "revenue",
          ] satisfies LeadCalcKey[])
            delete next[key];
          return next;
        });
      onAnswers(patch);
    });
  const data = localCalc
    ? {
        ...shared,
        calc: {
          ...shared.calc,
          ...localCalc,
          nifs: shared.calc.nifs,
          virtualBrands: shared.calc.virtualBrands,
          qrLocations: shared.calc.qrLocations,
          reservationLocations: shared.calc.reservationLocations,
          monthly: shared.calc.monthly,
        },
      }
    : shared;
  const [selected, setSelected] = useState<string | null>(null);
  const initial = Math.max(0, Math.min(consultantIndex, deck.length - 1));
  const selectedIndex = selected == null ? -1 : deck.indexOf(selected);
  const removedAt = selected == null ? -1 : fullDeck.indexOf(selected);
  const following = removedAt < 0 ? -1 : deck.findIndex((d) => fullDeck.indexOf(d) > removedAt);
  const index =
    selectedIndex >= 0
      ? selectedIndex
      : removedAt >= 0
        ? following >= 0
          ? following
          : Math.max(0, deck.length - 1)
        : initial;
  const id = deck[index];
  const currentGate = id ? gate?.(id) : null;

  // Capture the first slide once. Later consultant updates cannot take over this viewer.
  useEffect(() => {
    if (selected == null && storageKey) {
      const saved = sessionStorage.getItem(storageKey);
      if (saved && fullDeck.includes(saved)) {
        setSelected(saved);
        return;
      }
    }
    if (id && (selected == null || !deck.includes(selected))) setSelected(id);
  }, [id, selected, deck, fullDeck, storageKey]);
  const go = (next: number) => {
    const slide = deck[Math.max(0, Math.min(next, deck.length - 1))];
    if (slide) {
      setSelected(slide);
      if (storageKey) sessionStorage.setItem(storageKey, slide);
    }
  };
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable=true]")) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(index - 1);
      }
      if (event.key === "ArrowRight" && !currentGate) {
        event.preventDefault();
        go(index + 1);
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });
  // Behaviour telemetry: time per slide, link clicks and video plays (only when onTrack is given).
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef(onTrack);
  trackRef.current = onTrack;
  useEffect(() => {
    if (!id || !trackRef.current) return;
    let start = Date.now();
    let sent = false;
    const flush = () => {
      if (sent) return;
      sent = true;
      trackRef.current?.("slide", id, { seconds: Math.round((Date.now() - start) / 1000) });
    };
    const vis = () => {
      if (document.visibilityState === "hidden") flush();
      else {
        start = Date.now();
        sent = false;
      }
    };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", flush);
    return () => {
      flush();
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("pagehide", flush);
    };
  }, [id]);
  const idRef = useRef(id);
  idRef.current = id;
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const play = (e: Event) => {
      if (e.target instanceof HTMLVideoElement) trackRef.current?.("video", idRef.current ?? null, { kind: "video" });
    };
    const click = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a?.href || a.href === data.registerUrl) return;
      let host = "link";
      try {
        host = new URL(a.href).hostname;
      } catch {
        /* ignore */
      }
      trackRef.current?.("link", idRef.current ?? null, { host });
    };
    const blur = () =>
      setTimeout(() => {
        if (document.activeElement instanceof HTMLIFrameElement && root.contains(document.activeElement))
          trackRef.current?.("video", idRef.current ?? null, { kind: "embed" });
      }, 0);
    root.addEventListener("play", play, true);
    root.addEventListener("click", click, true);
    window.addEventListener("blur", blur);
    return () => {
      root.removeEventListener("play", play, true);
      root.removeEventListener("click", click, true);
      window.removeEventListener("blur", blur);
    };
  }, [data.registerUrl]);
  const title = (slide: string) =>
    isSpecial(slide) ? SPECIAL_SLIDES[slide] : (data.modules.find((m) => m.id === slide)?.title ?? slide);

  return (
    <div ref={rootRef} className="flex min-h-screen flex-col bg-[image:var(--gradient-stage)]">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-6 sm:px-12">
        <p className="font-display text-xl font-bold">
          sqv<span className="text-primary">.</span>{" "}
          <span className="ml-2 text-sm font-medium text-muted-foreground">Sistema Que Vende</span>
        </p>
        <p className="flex items-center gap-2 break-words text-sm text-muted-foreground">
          {typeof payload["logo_url"] === "string" && payload["logo_url"] ? (
            <img src={payload["logo_url"] as string} alt="" className="h-8 max-w-[96px] rounded object-contain" />
          ) : null}
          {data.restaurant}
        </p>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-6 sm:px-12">
        {id ? (
          (currentGate ?? (
            <>
              {banner?.(id)}
              <Slide
                id={id}
                data={data}
                onJoin={onJoin}
                onCalc={setLocalCalc}
                onAnswers={answer}
                onNext={() => go(index + 1)}
                onShowPlans={deck.includes("plano") ? () => go(deck.indexOf("plano")) : undefined}
                onEditNumbers={
                  onAnswers && deck.includes(NUMBERS_SLIDE) ? () => go(deck.indexOf(NUMBERS_SLIDE)) : undefined
                }
              />
            </>
          ))
        ) : (
          <p className="text-muted-foreground">Esta apresentação ainda não tem diapositivos.</p>
        )}
      </main>
      <footer
        className="mx-auto flex w-full max-w-7xl items-center justify-center px-5 py-6"
        aria-label="Navegação da apresentação"
      >
        <div className="inline-flex items-center gap-4 rounded-full border border-border/80 bg-card/95 px-4 py-2 shadow-md backdrop-blur">
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 rounded-full text-foreground hover:bg-primary/10 hover:text-primary transition-colors"
            disabled={index <= 0 || !deck.length}
            onClick={() => go(index - 1)}
            aria-label="Diapositivo anterior"
            title="Anterior"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <span className="px-3 text-sm font-semibold tabular-nums text-foreground/80" aria-live="polite">
            {deck.length ? index + 1 : 0} / {deck.length}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 rounded-full text-foreground hover:bg-primary/10 hover:text-primary transition-colors"
            disabled={!!currentGate || index >= deck.length - 1 || !deck.length}
            onClick={() => go(index + 1)}
            aria-label="Diapositivo seguinte"
            title="Seguinte"
          >
            <ArrowRight className="h-5 w-5" />
          </Button>
        </div>

        {/* Acessibilidade para navegação direta e leitores de ecrã */}
        <div className="sr-only">
          {deck.map((slide, i) => (
            <Button
              key={slide}
              variant="ghost"
              size="icon"
              aria-label={`Ir para diapositivo ${i + 1}: ${title(slide)}`}
              aria-current={i === index ? "step" : undefined}
              title={title(slide)}
              onClick={() => go(i)}
            >
              {i + 1}
            </Button>
          ))}
        </div>
      </footer>
    </div>
  );
}
