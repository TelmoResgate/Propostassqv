import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { runBackground } from "@/lib/runBackground";
import {
  consultantOnlyAnswer,
  discoveryCalc,
  discoveryDeck,
  hiddenSlides,
  isSeenAnswer,
  moduleTopic,
  PLAN_KEY,
  platformDeck,
  recommendPlan,
  type Answers,
  type BusinessStructure,
  type LeadInfo,
} from "@/lib/discovery";
import { planChoice, planChoicePatch } from "@/lib/journey";
import { PresentationViewer } from "@/components/presentation/PresentationViewer";
import { Welcome } from "@/components/presentation/Welcome";
import { CurrentServices } from "@/components/presentation/ServiceQuestions";
import { QuoteEditor } from "@/components/presentation/QuoteEditor";
import { usePublicDiscovery } from "@/lib/usePublicDiscovery";
import { applyLeadNumbers, computeConfiguredBudget, normalizeCalc, setupForPlan, type Calc } from "@/lib/sqv";
import type { DeckModule, DeckPlan, DeckExtra } from "@/components/presentation/Slide";
import { ProposalChat, FloatingChatButton } from "./ProposalChat";

import { Clock, MessageCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CONTACT_PHONE_LABEL, LINK_DAYS, reactivationUrl } from "@/lib/presentation-link";

function ExpiredPresentation({ token, restaurant }: { token: string; restaurant: string }) {
  const [loading, setLoading] = useState(false);
  const [reactivated, setReactivated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleReactivate = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: rpcErr } = await supabase.rpc("reactivate_public_link", { _token: token });
      if (rpcErr) throw rpcErr;
      if (data) {
        setReactivated(true);
        setTimeout(() => window.location.reload(), 1500);
      } else {
        setError("Não foi possível reativar. O link poderá ter atingido o limite máximo de extensões.");
      }
    } catch {
      setError("Ocorreu um erro ao reativar a proposta. Fale connosco pelo WhatsApp.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="grid min-h-screen place-items-center bg-[image:var(--gradient-stage)] px-5 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card/90 p-8 text-center shadow-2xl backdrop-blur">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/10 text-amber-600">
          <Clock className="h-7 w-7" />
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight">Proposta Expirada</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Por motivos de confidencialidade comercial e atualização de preçário, os links de proposta da SQV têm uma
          validade de {LINK_DAYS} dias.
        </p>
        <p className="mt-4 font-semibold text-foreground">{restaurant}</p>

        {reactivated ? (
          <div className="mt-6 rounded-lg border border-primary/40 bg-primary/10 p-4 text-sm font-semibold text-primary">
            ✓ Proposta reativada com sucesso! A carregar…
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-3">
            <Button size="lg" onClick={handleReactivate} disabled={loading} className="w-full">
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Reativar proposta por mais {LINK_DAYS} dias
            </Button>
            <Button variant="outline" size="lg" asChild className="w-full">
              <a
                href={reactivationUrl(restaurant)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="h-4 w-4" />
                Falar com consultor SQV ({CONTACT_PHONE_LABEL})
              </a>
            </Button>
          </div>
        )}

        {error && <p className="mt-3 text-xs text-destructive">{error}</p>}
      </div>
    </main>
  );
}

const welcomeKey = (token: string) => `sqv-welcome-${token}`;
/** The cover is shown once per proposal and browser. localStorage survives a phone discarding the tab or opening the link in a new window; sessionStorage is the fallback. */
function readWelcomed(token: string): boolean {
  try {
    if (localStorage.getItem(welcomeKey(token))) return true;
  } catch {
    /* storage blocked */
  }
  try {
    return !!sessionStorage.getItem(welcomeKey(token));
  } catch {
    return false;
  }
}
function rememberWelcomed(token: string) {
  try {
    localStorage.setItem(welcomeKey(token), "1");
  } catch {
    /* storage blocked */
  }
  try {
    sessionStorage.setItem(welcomeKey(token), "1");
  } catch {
    /* storage blocked */
  }
}

export function PublicPresentation({ token }: { token: string }) {
  const [isConsultant, setIsConsultant] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setIsConsultant(true);
    });
  }, []);

  const q = useQuery({
    queryKey: ["public", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_public_presentation", { _token: token });
      if (error) throw error;
      if (!data) return null;
      const state = await supabase.rpc("get_public_quote_state", { _token: token });
      if (state.error) throw state.error;
      return { ...(data as Record<string, unknown>), quote_state: state.data } as Record<string, unknown>;
    },
    refetchInterval: 1500,
  });

  const session = useMemo(() => crypto.randomUUID(), []);

  const track = (type: string, slide: string | null, data: Record<string, unknown> = {}) => {
    if (isConsultant) return;
    void runBackground(
      supabase.rpc("track_presentation_event", {
        _token: token,
        _session: session,
        _type: type,
        _slide: slide ?? "",
        _data: data as never,
      }),
    );
  };

  const loaded = !!q.data;
  useEffect(() => {
    if (loaded && !isConsultant) {
      track("open", null, { device: window.innerWidth < 768 ? "telemóvel" : "computador" });
    }
  }, [loaded, isConsultant]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = q.data;
  const [welcomed, setWelcomed] = useState(() => readWelcomed(token));
  const [editing, setEditing] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  // False until the cover reports itself: if the cover never mounts (returning visitor, closed quote), the button must still show.
  const [coverVisible, setCoverVisible] = useState(() => !readWelcomed(token));
  // The simulators as the lead has them now; a ref, so following every slider move never re-renders the page.
  const simulationRef = useRef<{ slide: string | null; calc: Calc } | null>(null);
  const initial = useMemo(() => {
    if (!p) return null;
    const stored = (p["structure"] as BusinessStructure) ?? {};
    const nifs = Array.isArray(p["nifs"]) ? (p["nifs"] as number[]) : [1];
    return {
      nifs: nifs.map((n, i) => ({
        name: stored.nifs?.[i]?.name ?? `NIF ${n}`,
        locations: stored.nifs?.[i]?.locations ?? 1,
        locationNames: stored.nifs?.[i]?.locationNames ?? [],
      })),
      brands: stored.brands ?? 0,
      responseStatus: (p["quote_state"] as { closed?: boolean } | null)?.closed ? "closed" : stored.responseStatus,
    } satisfies BusinessStructure;
  }, [p]);
  const { draft, status, savedAt, persist, flush } = usePublicDiscovery(token, initial);

  if (q.isLoading) return <main className="grid min-h-screen place-items-center">A carregar apresentação…</main>;
  if (!q.data) return <main className="grid min-h-screen place-items-center">Apresentação não encontrada.</main>;

  if (q.data["expired"] === true) {
    return <ExpiredPresentation token={token} restaurant={(q.data["restaurant"] as string) || "Restaurante"} />;
  }

  const mode: "cold" | "seguimento" = q.data["first_viewed_at"] ? "seguimento" : "cold";
  const st = draft?.structure ?? initial ?? { nifs: [{ name: "NIF 1", locations: 1 }] };
  const ans = draft?.answers ?? {};
  const closed = (q.data["quote_state"] as { closed?: boolean } | null)?.closed === true;
  // Same keyed element in every branch below, so the conversation survives the move from the cover to the presentation.
  const chat = (
    <Fragment key="proposal-chat">
      {!coverVisible && !chatOpen && <FloatingChatButton onClick={() => setChatOpen(true)} />}
      <ProposalChat
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        token={token}
        session={session}
        restaurant={(q.data["restaurant"] as string) ?? null}
        snapshot={simulationRef.current}
      />
    </Fragment>
  );

  const saveMessage = (
    <div className="text-xs text-muted-foreground" aria-live="polite">
      {status === "saving" ? (
        "A guardar alterações…"
      ) : status === "error" ? (
        <>
          <span className="text-destructive">Não foi possível guardar.</span>{" "}
          <Button variant="link" size="sm" onClick={() => void flush()}>
            Tentar novamente
          </Button>
        </>
      ) : savedAt ? (
        `✓ Respostas guardadas às ${new Date(savedAt).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })} · ${closed ? "Orçamento fechado" : "Pode editar a qualquer momento"}`
      ) : (
        ""
      )}
    </div>
  );
  const confirm = async () => {
    if (closed) return;
    persist({}, st, true);
    if (await flush()) setEditing(false);
  };
  if (editing && !closed)
    return (
      <>
        <div className="px-5 pt-5">{saveMessage}</div>
        <QuoteEditor
          structure={st}
          answers={ans}
          onChange={persist}
          onClose={() => {
            void flush();
            setEditing(false);
          }}
          onConfirm={() => void confirm()}
        />
        {chat}
      </>
    );
  if (!welcomed && draft && !closed)
    return (
      <>
        <div className="px-5 pt-4">{saveMessage}</div>
        <Welcome
          mode={mode}
          restaurant={(q.data["restaurant"] as string) ?? null}
          logo={(q.data["logo_url"] as string) ?? null}
          info={(q.data["lead_info"] as LeadInfo) ?? {}}
          structure={st}
          onDraft={(s) => persist({}, s)}
          onOpenChat={() => setChatOpen(true)}
          onCoverChange={setCoverVisible}
          onDone={(s, a) => {
            rememberWelcomed(token);
            setWelcomed(true);
            setCoverVisible(false);
            track("welcome", null, { mode, confirmed: !s });
            if (s || Object.keys(a).length) {
              persist(a, s);
              void flush();
            }
          }}
        />
        {chat}
      </>
    );
  const modules = (q.data["module_content"] as DeckModule[]) ?? [];
  const plans = (q.data["plans"] as DeckPlan[]) ?? [];
  const rec = recommendPlan(ans, st);
  const meetingPlan = (q.data["plan"] as DeckPlan | null) ?? null;
  // The lead's own plan choice travels with the answers; the meeting's plan is only the starting point.
  const choice = planChoice(
    ans,
    meetingPlan,
    plans,
    discoveryCalc(normalizeCalc((q.data["calc"] as Partial<Calc>) ?? {}), st, ans),
    st,
  );
  const plan = choice.plan;
  const calc = choice.calc;
  const extras = (q.data["extras"] as DeckExtra[]) ?? [];
  const budget = plan ? computeConfiguredBudget(calc, plan, extras) : null;
  const hidden = hiddenSlides(ans, modules, st);
  const originalNifs = normalizeCalc((q.data["calc"] as Partial<Calc>) ?? {}).nifs.length;
  const setupTotal = setupForPlan(
    q.data["setup_total"] as number | null,
    meetingPlan?.setup_fee,
    plan?.setup_fee,
    originalNifs,
    calc.nifs.length,
  );
  const storedAnswers = (q.data["answers"] as Answers) ?? {};
  // Consultant-only choices always come from the saved meeting, never from this viewer's draft.
  const displayAnswers: Answers = Object.fromEntries([
    ...Object.entries(ans).filter(([key]) => !consultantOnlyAnswer(key)),
    ...Object.entries(storedAnswers).filter(([key]) => consultantOnlyAnswer(key)),
  ]);
  const numbers = applyLeadNumbers(calc, ans);
  const payload = {
    ...q.data,
    plan,
    suggested_plan: choice.suggestedId,
    wanted_reservations: choice.wantedReservations,
    plan_upgraded: choice.upgraded,
    setup_total: setupTotal,
    structure: st,
    answers: displayAnswers,
    modules: platformDeck(discoveryDeck((q.data["modules"] as string[]) ?? [], modules), ans),
    module_content: modules.filter((m) => !hidden.includes(m.id)),
    // The simulators use the lead's own numbers wherever they gave them; the budget never depends on them.
    calc: { ...numbers.calc, monthly: budget?.monthlyTotal ?? calc.monthly },
    numbers_origin: numbers.origin,
    plan_reason: choice.ownChoice ? null : q.data["plan_reason"],
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-background px-5 py-3">
        {saveMessage}
        {!closed && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              Editar respostas
            </Button>
            <Button size="sm" disabled={status === "saving"} onClick={() => void confirm()}>
              Confirmar respostas
            </Button>
          </div>
        )}
      </div>
      <PresentationViewer
        key={token}
        storageKey={`sqv-slide-${token}`}
        maxStorageKey={`sqv-slide-max-${token}`}
        payload={payload}
        hidden={hidden}
        onReviewCover={() => {
          setWelcomed(false);
          setCoverVisible(true);
        }}
        onSimulation={(s) => {
          simulationRef.current = s;
        }}
        // Recording that a module was opened is not an edit: it must not send confirmed answers back to draft.
        onAnswers={
          closed
            ? undefined
            : (patch) =>
                persist(
                  typeof patch[PLAN_KEY] === "string"
                    ? { ...patch, ...planChoicePatch(patch[PLAN_KEY], meetingPlan) }
                    : patch,
                  st,
                  st.responseStatus === "validated" && Object.keys(patch).every(isSeenAnswer),
                )
        }
        gate={(id) => {
          const m = modules.find((m) => m.id === id);
          const topic = m ? moduleTopic(m) : null;
          if (closed || !topic) return null;

          // Reservas and QR Code are answered together on the current-services screen before either module.
          if (topic !== "multi")
            return ans[`${topic}.servico_ativo`] == null ? (
              <div className="py-8">
                <CurrentServices
                  answers={ans}
                  topic={topic}
                  onAnswer={(patch) => persist(patch, st)}
                  disabled={status === "saving"}
                />
              </div>
            ) : null;

          return null;
        }}
        onJoin={() => track("join", null)}
        onTrack={track}
      />
      {chat}
    </>
  );
}
