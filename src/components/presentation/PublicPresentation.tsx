import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { RecommendationBanner, Welcome, type LeadInfo } from "@/components/presentation/Welcome";
import {
  hiddenSlides,
  isSeenAnswer,
  recommendPlan,
  discoveryCalc,
  discoveryDeck,
  platformDeck,
  moduleTopic,
  PLAN_KEY,
  planChoice,
  planChoicePatch,
  topicAnswer,
  consultantOnlyAnswer,
} from "@/lib/journey";
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { runBackground } from "@/lib/telemetry";
import { PresentationViewer } from "@/components/presentation/PresentationViewer";
import { DiscoveryGate } from "@/components/presentation/DiscoveryGate";
import { CurrentServices } from "@/components/presentation/ServiceQuestions";
import { QuoteEditor } from "@/components/presentation/QuoteEditor";
import { usePublicDiscovery } from "@/lib/usePublicDiscovery";
import { applyLeadNumbers, computeConfiguredBudget, normalizeCalc, setupForPlan, type Calc } from "@/lib/sqv";
import type { DeckModule, DeckPlan, DeckExtra } from "@/components/presentation/Slide";
import { ProposalChat, FloatingChatButton } from "./ProposalChat";

import { Clock, MessageCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CONTACT_PHONE_LABEL, LINK_DAYS, reactivationUrl } from "@/lib/presentation-link";

/** Shown when the link no longer opens: an expired proposal can be brought back by the lead, an unknown link cannot. */
function ExpiredLink({ token, session, onReactivated }: { token: string; session: string; onReactivated: () => void }) {
  const state = useQuery({
    queryKey: ["public-link-state", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("public_link_state", { _token: token });
      if (error) throw error;
      return data;
    },
  });
  const [status, setStatus] = useState<"idle" | "working" | "failed">("idle");
  const reactivate = async () => {
    setStatus("working");
    try {
      const { data, error } = await supabase.rpc("reactivate_public_link", { _token: token, _session: session });
      if (error || !data) {
        setStatus("failed");
        return;
      }
      onReactivated();
    } catch {
      setStatus("failed");
    }
  };
  const canReactivate = state.data === "expirado";
  return (
    <main className="grid min-h-screen place-items-center bg-background px-6 py-12">
      <div className="max-w-lg text-center">
        <Clock className="mx-auto h-12 w-12 text-muted-foreground" />
        <h1 className="mt-6 font-display text-3xl font-bold">
          {canReactivate ? "Esta proposta expirou" : "Link expirado ou indisponível"}
        </h1>
        <p className="mt-4 text-muted-foreground">
          {canReactivate
            ? `Pode reativá-la agora e voltar a vê-la durante mais ${LINK_DAYS} dias. Se preferir, fale com TELMO RESGATE.`
            : "O acesso a esta reunião expirou ou o link já não está disponível. Para pedir a reativação, contacte TELMO RESGATE."}
        </p>
        <p className="mt-4 text-lg font-semibold">{CONTACT_PHONE_LABEL}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {canReactivate && (
            <Button disabled={status === "working"} onClick={() => void reactivate()}>
              <RefreshCw /> {status === "working" ? "A reativar…" : `Reativar proposta por mais ${LINK_DAYS} dias`}
            </Button>
          )}
          <Button asChild variant={canReactivate ? "outline" : "default"}>
            <a href={reactivationUrl(window.location.href)} target="_blank" rel="noreferrer">
              <MessageCircle /> {canReactivate ? "Falar por WhatsApp" : "Pedir reativação por WhatsApp"}
            </a>
          </Button>
        </div>
        {status === "failed" && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            Não foi possível reativar a proposta. Tente novamente ou fale connosco por WhatsApp.
          </p>
        )}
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
  const [welcomed, setWelcomed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  // False until the cover reports itself: if the cover never mounts (returning visitor, closed quote), the button must still show.
  const [coverVisible, setCoverVisible] = useState(false);
  // The simulators as the lead has them now; a ref, so following every slider move never re-renders the page.
  const simulationRef = useRef<{ slide: string | null; calc: Calc } | null>(null);
  const initial = useMemo(() => {
    if (!p) return null;
    const stored = (p["structure"] as BusinessStructure) ?? {};
    const c = normalizeCalc((p["calc"] as Partial<Calc>) ?? {});
    return {
      answers: (p["answers"] as Answers) ?? {},
      structure: stored.nifs?.length
        ? stored
        : {
            nifs: c.nifs.map((locations, i) => ({
              name: `NIF ${i + 1}`,
              locations,
              virtualBrands: c.virtualBrands[i] ?? [],
            })),
          },
    };
  }, [p]);
  const { draft, update: persist, flush, status, savedAt } = usePublicDiscovery(token, initial);
  useEffect(() => {
    if (readWelcomed(token)) setWelcomed(true);
  }, [token]);
  if (q.isLoading) return <div className="grid min-h-screen place-items-center text-muted-foreground">A carregar…</div>;
  if (q.isError)
    return (
      <div className="grid min-h-screen place-items-center text-muted-foreground">
        Não foi possível carregar a apresentação. Tente novamente.
      </div>
    );
  if (!q.data) return <ExpiredLink token={token} session={session} onReactivated={() => void q.refetch()} />;
  const mode = q.data["mode"] === "seguimento" ? "seguimento" : "cold";
  const st = draft?.structure ?? {};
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
        getSimulation={() => simulationRef.current}
      />
    </Fragment>
  );
  const saveMessage = (
    <div className="text-xs text-muted-foreground" aria-live="polite">
      {status === "saving" ? (
        "A guardar respostas…"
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
        payload={payload}
        hidden={hidden}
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
          // Verifica se o visitante tem sessão de consultor iniciada no Sales Studio
          const [isConsultant, setIsConsultant] = useState(false);
          useEffect(() => {
            supabase.auth.getSession().then(({ data }) => {
              if (data.session?.user) setIsConsultant(true);
            });
          }, []);

          const track = (type: string, slide: string | null, data: Record<string, unknown> = {}) => {
            if (isConsultant) return; // Não regista telemetria de visitas do próprio consultor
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

          // Reservas and QR Code are answered together on the current-services screen before either module.
          if (topic !== "multi")
            return ans[`${topic}.servico_ativo`] == null ? (
              <div className="py-8">
                <CurrentServices
                  answers={ans}
                  structure={st}
                  onChange={(patch) => persist(patch, st)}
                  onContinue={() => {
                    track("answer", id, { servicos: "respondido" });
                    void flush();
                  }}
                />
              </div>
            ) : null;
          if (topicAnswer(topic, ans) != null) return null;
          return (
            <DiscoveryGate
              key={id}
              topic={topic}
              structure={st}
              answers={ans}
              onDraft={(a, s) => persist(a, s)}
              onAnswer={(a, s) => {
                track("answer", id, a);
                persist(a, s);
                void flush();
              }}
            />
          );
        }}
        banner={(id) => (id === "plano" ? <RecommendationBanner rec={rec} plans={plans} /> : null)}
        onTrack={track}
        onJoin={() => {
          track("join", null);
          void runBackground(supabase.rpc("log_public_join_click", { _token: token }));
        }}
      />
      {chat}
    </>
  );
}
