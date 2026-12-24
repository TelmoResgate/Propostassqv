import { LanguageSwitcher } from "@/components/presentation/LanguageSwitcher";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, Eye, Lock, SkipForward } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Slide, interpolateText } from "@/components/presentation/Slide";
import { deckFromPublic } from "@/lib/deck";
import { SPECIAL_SLIDES, isSpecial, LEAD_NUMBER_KEYS, type Calc, type LeadCalcKey } from "@/lib/sqv";
import {
  NUMBERS_SLIDE,
  canSkipSlide,
  consultantOnlyAnswer,
  isDerivedSlide,
  moduleViewPatch,
  skippedSlides,
} from "@/lib/journey";
import type { Answers } from "@/lib/discovery";

export type TrackFn = (
  type: "slide" | "video" | "link" | "skip",
  slide: string | null,
  data?: Record<string, unknown>,
) => void;

/** The slide the lead is on and the numbers in the simulators, as she has them now (sliders included). */
export type SimulationSnapshot = { slide: string | null; calc: Calc };

/**
 * The lead decides what she sees, so the index opens every slide. Set to true to bring back the old rule that
 * only slides already reached can be opened from the index.
 */
const LOCK_UNSEEN = false;

/** Choices that take effect on screen at once, without waiting for the saved answers to come back. */
const LOCAL_KEYS = /^(modulo|desafios)\./;

/**
 * The slide the lead was on is remembered per proposal link. localStorage survives a phone discarding the tab
 * or opening the link in a new window; sessionStorage is the fallback (and where older visits saved it).
 */
function readSavedSlide(key: string | undefined): string | null {
  if (!key || typeof window === "undefined") return null;
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
  } catch {
    /* storage blocked */
  }
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeSavedSlide(key: string, slide: string) {
  try {
    localStorage.setItem(key, slide);
  } catch {
    /* storage blocked */
  }
  try {
    sessionStorage.setItem(key, slide);
  } catch {
    /* storage blocked */
  }
}

export function PresentationViewer({
  payload,
  onJoin,
  onTrack,
  hidden = [],
  gate,
  banner,
  storageKey,
  maxStorageKey,
  onAnswers,
  onSimulation,
  onReviewCover,
}: {
  payload: Record<string, unknown>;
  onJoin?: () => void;
  onTrack?: TrackFn;
  hidden?: string[];
  gate?: (slide: string) => ReactNode | null;
  banner?: (slide: string) => ReactNode | null;
  storageKey?: string;
  maxStorageKey?: string;
  onAnswers?: ((patch: Answers) => void) | undefined;
  /** Called whenever the slide or the simulator numbers change, so the chat can read what the lead is looking at. */
  onSimulation?: ((snapshot: SimulationSnapshot) => void) | undefined;
  /** Called when the lead clicks "Rever a capa" to return to the cover screen. */
  onReviewCover?: () => void;
}) {
  // The lead's own simulation lives only in this browser and never writes to the meeting.
  const [localCalc, setLocalCalc] = useState<Partial<Calc> | null>(null);
  // What she chose to see or to be about is applied here first, so the roteiro follows at once.
  const [localAnswers, setLocalAnswers] = useState<Answers>({});
  const [indexModalOpen, setIndexModalOpen] = useState(false);
  // Marca que o índice fechou por navegação (e não por Esc/X), para repor o scroll no topo.
  const indexNavigatedRef = useRef(false);

  const {
    data: shared,
    deck: fullDeck,
    index: consultantIndex,
  } = deckFromPublic({
    ...payload,
    answers: { ...((payload["answers"] as Answers | undefined) ?? {}), ...localAnswers },
  });
  // Everything that applies to this business, in order; the modules she skipped stay listed but are stepped over.
  const roteiro = fullDeck.filter((d) => !hidden.includes(d));
  const skipped = new Set(skippedSlides(shared.answers ?? {}, shared.modules));
  const deck = roteiro.filter((d) => !skipped.has(d));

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
      const immediate = Object.fromEntries(
        Object.entries(patch).filter(([key]) => LOCAL_KEYS.test(key) && !consultantOnlyAnswer(key)),
      );
      if (Object.keys(immediate).length) setLocalAnswers((a) => ({ ...a, ...immediate }));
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
  // Starts on the slide saved for this link, so a lead who comes back continues where she left off.
  const [selected, setSelected] = useState<string | null>(() => readSavedSlide(storageKey));
  const initial = Math.max(0, Math.min(consultantIndex, deck.length - 1));
  const selectedIndex = selected == null ? -1 : deck.indexOf(selected);
  const removedAt = selected == null ? -1 : roteiro.indexOf(selected);
  const following = removedAt < 0 ? -1 : deck.findIndex((d) => roteiro.indexOf(d) > removedAt);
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

  // Track max slide reached safely; if the saved slide no longer exists in deck, fall back to current slide without error.
  const savedMaxId = readSavedSlide(maxStorageKey);
  const savedMaxIdx = savedMaxId ? deck.indexOf(savedMaxId) : -1;
  const maxReachedIndex = Math.max(index, savedMaxIdx >= 0 ? savedMaxIdx : index);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [id]);

  useEffect(() => {
    if (maxStorageKey && id && index >= maxReachedIndex) {
      writeSavedSlide(maxStorageKey, id);
    }
  }, [maxStorageKey, id, index, maxReachedIndex]);

  // Capture the first slide once. Later consultant updates cannot take over this viewer.
  // A saved slide that no longer exists falls back to the opening slide.
  useEffect(() => {
    if (id && (selected == null || !roteiro.includes(selected))) setSelected(id);
  }, [id, selected, roteiro]);
  // Remember where the lead is, whichever way she got there (arrows, buttons, "ver plano"...).
  useEffect(() => {
    if (storageKey && selected) writeSavedSlide(storageKey, selected);
  }, [storageKey, selected]);
  const go = (next: number) => {
    const slide = deck[Math.max(0, Math.min(next, deck.length - 1))];
    if (slide) setSelected(slide);
  };

  // Referências de telemetria: tempo de ecrã por diapositivo e envio seguro (sem duplicados)
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef(onTrack);
  trackRef.current = onTrack;
  const slideStartRef = useRef<number>(Date.now());
  const slideSentRef = useRef<boolean>(false);

  const flushSlideTime = (slideId: string | null) => {
    if (!slideId || !trackRef.current || slideSentRef.current) return 0;
    slideSentRef.current = true;
    const elapsed = Math.round((Date.now() - slideStartRef.current) / 1000);
    const capped = Math.min(Math.max(elapsed, 0), 600); // Teto de segurança: 10 minutos
    trackRef.current("slide", slideId, { seconds: capped });
    return capped;
  };

  // "Saltar este tema": faz flush dos segundos vistos, dispara 'skip' e avança
  const canSkip = !!answer && !!id && canSkipSlide(id) && shared.modules.some((m) => m.id === id);
  const skipModule = (moduleId: string) => {
    if (!answer) return;

    // 1. Flush do tempo que esteve a olhar + registo do evento skip com esses segundos
    const seconds = flushSlideTime(moduleId);
    trackRef.current?.("skip", moduleId, { seconds });

    // 2. Avança para o próximo slide
    const landOn = deck[index + 1] ?? deck[index - 1] ?? null;
    answer(moduleViewPatch(moduleId, false));
    if (landOn) setSelected(landOn);

    toast("Tema saltado", {
      action: {
        label: "Desfazer",
        onClick: () => {
          answer(moduleViewPatch(moduleId, true));
          setSelected(moduleId);
        },
      },
      duration: 5000,
    });
  };

  const restoreModule = (moduleId: string) => {
    if (!answer) return;
    answer(moduleViewPatch(moduleId, true));
    setSelected(moduleId);
    indexNavigatedRef.current = true;
    setIndexModalOpen(false);
  };

  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable=true]")) return;
      if (event.key === "Home") {
        event.preventDefault();
        go(0);
      }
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
  // Tell the parent what the simulators hold now; keyed on the content, so a re-render alone never fires it.
  const simulationRef = useRef(onSimulation);
  simulationRef.current = onSimulation;
  const simulationKey = JSON.stringify([id ?? null, data.calc]);
  useEffect(() => {
    simulationRef.current?.({ slide: id ?? null, calc: data.calc });
  }, [simulationKey]);

  // Telemetria por diapositivo com controlo de visibilidade e teto
  useEffect(() => {
    if (!id || !trackRef.current) return;
    slideStartRef.current = Date.now();
    slideSentRef.current = false;

    const vis = () => {
      if (document.visibilityState === "hidden") {
        flushSlideTime(id);
      } else {
        slideStartRef.current = Date.now();
        slideSentRef.current = false;
      }
    };

    const onHide = () => flushSlideTime(id);

    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", onHide);

    return () => {
      flushSlideTime(id);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("pagehide", onHide);
    };
  }, [id]);

  // Telemetria de vídeos e links (só quando onTrack é dado).
  // Os vídeos do ModuleVideo ([data-module-video]) registam-se a si próprios via onPlay: aqui são ignorados.
  const idRef = useRef(id);
  idRef.current = id;
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const play = (e: Event) => {
      if (e.target instanceof HTMLVideoElement && !e.target.closest("[data-module-video]"))
        trackRef.current?.("video", idRef.current ?? null, { kind: "video" });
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
        const el = document.activeElement;
        if (el instanceof HTMLIFrameElement && root.contains(el) && !el.closest("[data-module-video]"))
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
  const title = (slide: string) => {
    if (isSpecial(slide)) return SPECIAL_SLIDES[slide];
    const raw = data.modules.find((m) => m.id === slide)?.title ?? slide;
    return interpolateText(raw, data.restaurant ?? "") ?? raw;
  };
  return (
    <div ref={rootRef} className="flex min-h-screen flex-col bg-[image:var(--gradient-stage)]">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-6 sm:px-12">
        <p className="font-display text-xl font-bold">
          sqv<span className="text-primary">.</span>{" "}
          <span className="ml-2 text-sm font-medium text-muted-foreground">Sistema Que Vende</span>
        </p>
        <div className="flex items-center gap-3 sm:gap-4">
          <LanguageSwitcher />
          {/* Indicador de progresso nos temas opcionais */}
          {(() => {
            const activeTopics = deck.filter((d) => !isSpecial(d) && !isDerivedSlide(d));
            const currentTopicIdx = activeTopics.indexOf(id ?? "");
            if (currentTopicIdx < 0) return null;
            return (
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                Tema {currentTopicIdx + 1} de {activeTopics.length}
              </span>
            );
          })()}
          <p className="flex items-center gap-2 break-words text-sm text-muted-foreground">
            {typeof payload["logo_url"] === "string" && payload["logo_url"] ? (
              <img src={payload["logo_url"] as string} alt="" className="h-8 max-w-[96px] rounded object-contain" />
            ) : null}
            {data.restaurant}
          </p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-6 sm:px-12">
        {id ? (
          (currentGate ?? (
            <>
              {banner?.(id)}
              {canSkip && (
                <div className="mb-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => skipModule(id)}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <SkipForward aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>Saltar este tema</span>
                  </button>
                </div>
              )}
              <Slide
                id={id}
                data={data}
                onJoin={onJoin}
                onTrack={onTrack}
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
        className="mx-auto flex w-full max-w-7xl flex-col items-center justify-center gap-3 px-5 py-6 pb-24 sm:pb-6"
        aria-label="Navegação da apresentação"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-card/95 px-3 py-1.5 shadow-md backdrop-blur">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-full text-foreground hover:bg-primary/10 hover:text-primary transition-colors"
            disabled={index <= 0 || !deck.length}
            onClick={() => go(index - 1)}
            aria-label="Diapositivo anterior"
            title="Anterior"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>

          {/* Contador clicável que abre o Índice da Apresentação */}
          <Dialog open={indexModalOpen} onOpenChange={setIndexModalOpen}>
            <DialogTrigger asChild>
              <button
                type="button"
                className="group flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold tabular-nums text-foreground/90 transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label="Abrir índice da proposta"
                title="Ver todos os diapositivos"
              >
                <BookOpen className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary" />
                <span>
                  {deck.length ? index + 1 : 0} / {deck.length}
                </span>
              </button>
            </DialogTrigger>
            <DialogContent
              className="max-h-[85vh] w-full max-w-md overflow-hidden p-0 sm:max-w-lg"
              onCloseAutoFocus={(event) => {
                // Esc / X: mantém o comportamento normal de foco. Navegação: não devolve o foco ao rodapé.
                if (!indexNavigatedRef.current) return;
                event.preventDefault();
                indexNavigatedRef.current = false;
                window.scrollTo({ top: 0, behavior: "instant" });
              }}
            >
              <DialogHeader className="border-b border-border p-5 pb-4">
                <DialogTitle className="text-base font-bold text-foreground">Índice da Apresentação</DialogTitle>
                <p className="text-xs text-muted-foreground">
                  {LOCK_UNSEEN
                    ? "Pode saltar diretamente para qualquer diapositivo que já tenha visto."
                    : "Escolha o que quer ver. Os temas que saltou podem ser recuperados aqui."}
                </p>
              </DialogHeader>

              {/* Botão Principal: Ir para o início | Link Secundário: Rever a capa */}
              <div className="flex flex-col items-center gap-2 border-b border-border/60 bg-muted/30 px-5 py-3">
                <Button
                  size="sm"
                  className="w-full font-semibold"
                  onClick={() => {
                    indexNavigatedRef.current = true;
                    go(0);
                    setIndexModalOpen(false);
                  }}
                >
                  Ir para o início
                </Button>
                {onReviewCover && (
                  <button
                    type="button"
                    onClick={() => {
                      indexNavigatedRef.current = true;
                      setIndexModalOpen(false);
                      onReviewCover();
                    }}
                    className="text-xs text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
                  >
                    Rever a capa da proposta
                  </button>
                )}
              </div>

              {/* Lista de Diapositivos: todos os que se aplicam; os saltados ficam esbatidos, com caminho de volta */}
              <div className="max-h-[50vh] overflow-y-auto p-3 space-y-1">
                {roteiro.map((slide) => {
                  const isSkipped = skipped.has(slide);
                  const position = deck.indexOf(slide);
                  const isCurrent = slide === id;
                  const isAccessible = !LOCK_UNSEEN || (position >= 0 && position <= maxReachedIndex);
                  if (isSkipped)
                    return (
                      <div
                        key={slide}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground"
                      >
                        <span className="flex min-w-0 items-center gap-2.5 truncate pr-2 opacity-50">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                            –
                          </span>
                          <span className="truncate line-through">{title(slide)}</span>
                        </span>
                        {answer && (
                          <button
                            type="button"
                            onClick={() => restoreModule(slide)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            <Eye aria-hidden="true" className="h-3.5 w-3.5" />
                            Ver este módulo
                          </button>
                        )}
                      </div>
                    );
                  return (
                    <button
                      key={slide}
                      type="button"
                      disabled={!isAccessible}
                      onClick={() => {
                        indexNavigatedRef.current = true;
                        go(position);
                        setIndexModalOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                        isCurrent
                          ? "bg-primary text-primary-foreground font-semibold"
                          : isAccessible
                            ? "hover:bg-muted text-foreground"
                            : "opacity-40 cursor-not-allowed text-muted-foreground"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate pr-2">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                            isCurrent
                              ? "bg-primary-foreground/20 text-primary-foreground"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {position + 1}
                        </span>
                        <span className="truncate">{title(slide)}</span>
                      </span>
                      {isCurrent ? (
                        <Check className="h-4 w-4 shrink-0" />
                      ) : !isAccessible ? (
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </DialogContent>
          </Dialog>

          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-full text-foreground hover:bg-primary/10 hover:text-primary transition-colors"
            disabled={!!currentGate || index >= deck.length - 1 || !deck.length}
            onClick={() => go(index + 1)}
            aria-label="Diapositivo seguinte"
            title="Seguinte"
          >
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Nota de RGPD sob a navegação */}
        <p className="text-center text-xs text-muted-foreground/80">
          A navegação neste documento é registada de forma confidencial pela SQV ao abrigo do RGPD para personalização
          da proposta.{" "}
          <a
            href="https://sistemaquevende.pt/privacidade"
            target="_blank"
            rel="noreferrer"
            className="font-medium underline underline-offset-2 hover:text-foreground"
          >
            Política de Privacidade
          </a>
        </p>

        {/* Acessibilidade para leitores de ecrã */}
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
