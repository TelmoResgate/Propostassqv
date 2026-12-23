import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Copy, ExternalLink, Link2, MonitorPlay, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  extrasQ,
  leadQ,
  logActivity,
  presentationSent,
  meetingQ,
  modulesQ,
  plansQ,
  settingsQ,
  type Meeting,
} from "@/lib/queries";
import { Slide, interpolateText, type DeckData } from "@/components/presentation/Slide";
import {
  SPECIAL_SLIDES,
  applyLeadNumbers,
  computeConfiguredBudget,
  eur,
  findStoreExtra,
  formatLeadNumber,
  isSpecial,
  LEAD_NUMBER_FIELDS,
  LEAD_NUMBER_LABEL,
  LEAD_NUMBERS_AT,
  normalizeCalc,
  usesPlatforms,
  splitConsultantCalc,
  type Calc,
  type LeadCalcKey,
} from "@/lib/sqv";
import { btn, Card } from "@/components/kit";
import { runBackground } from "@/lib/telemetry";
import { cn } from "@/lib/utils";
import { MeetingLogo } from "@/components/MeetingLogo";
import { Button } from "@/components/ui/button";
import { SubscriptionConfigurator } from "@/components/pricing/SubscriptionConfigurator";
import {
  discoveryCalc,
  discoveryDeck,
  hiddenSlides,
  isDerivedSlide,
  platformDeck,
  moduleInterest,
  moduleTopic,
  PLAN_KEY,
  planChoice,
  SERVICE_NAME,
  SERVICE_TOPICS,
  serviceDecision,
} from "@/lib/journey";
import { ConsultantServiceQuestions } from "@/components/presentation/ServiceQuestions";
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { linkExpired, linkExpiry, presentationPath } from "@/lib/presentation-link";
import { statusAfterJoinLinkSent } from "@/lib/pipeline";

export const Route = createFileRoute("/_authenticated/reuniao/$meetingId")({
  head: () => ({
    meta: [
      { title: "Reunião — SQV Sales Studio" },
      { name: "description", content: "Controlo da reunião e calculadora de rentabilidade SQV." },
      { property: "og:title", content: "Reunião — SQV Sales Studio" },
      { property: "og:description", content: "Controlo da reunião e calculadora de rentabilidade SQV." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Control,
});

function Control() {
  const { meetingId } = Route.useParams();
  const qc = useQueryClient();
  const meetingData = useQuery(meetingQ(meetingId)).data;
  const [m, setM] = useState<Meeting | null>(null);
  useEffect(() => {
    if (meetingData && !m) setM(meetingData);
  }, [meetingData, m]);
  const lead = useQuery({ ...leadQ(m?.lead_id ?? ""), enabled: !!m, refetchInterval: 1500 }).data;
  const modules = useQuery(modulesQ).data ?? [];
  const plans = useQuery(plansQ).data ?? [];
  const extras = useQuery(extrasQ).data ?? [];
  const settings = useQuery(settingsQ).data;
  const logged = useRef(new Set<string>());

  const save = async (patch: Partial<Meeting>) => {
    if (patch.calc) {
      clearTimeout(calcTimer.current);
      pendingCalc.current = null;
    }
    setM((x) => (x ? { ...x, ...patch } : x));
    const { error } = await supabase.from("meetings").update(patch).eq("id", meetingId);
    if (error) {
      toast.error("Não foi possível guardar. Tente novamente.");
      return false;
    }
    qc.invalidateQueries({ queryKey: ["meetings"] });
    return true;
  };
  const calcTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pendingCalc = useRef<Calc | null>(null);
  // Write any pending calculator change immediately (before sharing/opening the link).
  const flush = async () => {
    clearTimeout(calcTimer.current);
    const c = pendingCalc.current;
    if (!c) return true;
    pendingCalc.current = null;
    const { error } = await supabase.from("meetings").update({ calc: c }).eq("id", meetingId);
    if (error) {
      pendingCalc.current = c;
      toast.error("Não foi possível guardar a simulação.");
      return false;
    }
    return true;
  };
  useEffect(() => {
    const before = () => {
      if (pendingCalc.current) void flush();
    };
    window.addEventListener("beforeunload", before);
    return () => {
      window.removeEventListener("beforeunload", before);
      void flush();
    };
  }, []);
  const onCalc = (input: Calc) => {
    const selected = plans.find((p) => p.id === m?.selected_plan && p.validated);
    const c = selected
      ? {
          ...input,
          monthly: computeConfiguredBudget(
            input,
            selected,
            extras.filter((e) => e.validated),
          ).monthlyTotal,
        }
      : input;
    setM((x) => (x ? { ...x, calc: c } : x));
    pendingCalc.current = c;
    clearTimeout(calcTimer.current);
    calcTimer.current = setTimeout(() => void flush(), 300);
  };
  const [confirmOpen, setConfirmOpen] = useState<null | "open" | "copy">(null);
  // What-if values the consultant tries on a number the lead gave: this screen only, never stored.
  const [whatIf, setWhatIf] = useState<Partial<Record<LeadCalcKey, number>>>({});

  const deck = platformDeck(
    discoveryDeck(m?.modules ?? [], modules),
    (lead?.discovery_answers ?? {}) as Answers,
  ).filter(
    (id) =>
      !hiddenSlides(
        (lead?.discovery_answers ?? {}) as Answers,
        modules,
        (lead?.business_structure ?? {}) as BusinessStructure,
      ).includes(id),
  );
  const idx = Math.max(0, Math.min(m?.current_index ?? 0, deck.length - 1));
  const cur = deck[idx];
  useEffect(() => {
    if (!m || !cur || logged.current.has(cur)) return;
    // Only a follow-up meeting presents the plan to the lead; previewing a cold proposal is preparation.
    if (cur === "plano" && m.presentation_mode !== "cold") {
      logged.current.add(cur);
      void logActivity(m.lead_id, "proposta_apresentada", `Plano ${m.selected_plan} apresentado`, m.id);
      void runBackground(supabase.from("leads").update({ status: "proposta" }).eq("id", m.lead_id));
    }
  }, [cur, m]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA"].includes((e.target as HTMLElement).tagName) || !m) return;
      if (e.key === "ArrowRight" && idx < deck.length - 1) void save({ current_index: idx + 1 });
      if (e.key === "ArrowLeft" && idx > 0) void save({ current_index: idx - 1 });
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  if (!m || !lead) return <p className="text-muted-foreground">A carregar…</p>;
  if (!settings)
    return (
      <div>
        <h1 className="mb-4 font-display text-2xl font-bold">{lead.restaurant || "Reunião"}</h1>
        <MeetingLogo leadId={lead.id} />
        <p className="text-muted-foreground">As configurações comerciais ainda não estão disponíveis.</p>
      </div>
    );
  const plan = plans.find((p) => p.id === m.selected_plan && p.validated) ?? null;
  const leadAnswers = (lead.discovery_answers ?? {}) as Answers;
  const leadStructure = (lead.business_structure ?? {}) as BusinessStructure;
  const rawCalc = normalizeCalc(m.calc as Partial<Calc>);
  const derived = discoveryCalc(rawCalc, leadStructure, leadAnswers);
  const calc = {
    ...derived,
    nifs: rawCalc.nifs?.length ? rawCalc.nifs : derived.nifs,
    virtualBrands: rawCalc.virtualBrands?.length ? rawCalc.virtualBrands : derived.virtualBrands,
  };
  const storeExtra = findStoreExtra(extras.filter((e) => e.validated));
  const catalog = extras.filter((e) => e.validated);
  const budget = computeConfiguredBudget(calc, plan ?? { id: "", monthly: null, setup_fee: null }, catalog);
  const selectSubscription = (id: string, nifs = calc.nifs, confirmed = calc.structureConfirmed) => {
    const selected = plans.find((p) => p.id === id && p.validated);
    if (!selected || selected.monthly == null) return Promise.resolve(false);
    const b = computeConfiguredBudget({ ...calc, nifs }, selected, catalog);
    return save({
      selected_plan: id,
      calc: { ...normalizeCalc({ ...calc, nifs }), structureConfirmed: confirmed, monthly: b.monthlyTotal },
      plan_reason:
        m.selected_plan === id
          ? m.plan_reason
          : `Plano ${id} — ${selected.name}, ajustado às necessidades identificadas.`,
    });
  };
  // The slide shows what the lead sees: their own plan choice, when they made one, over the meeting's plan.
  const choice = planChoice(
    (lead.discovery_answers ?? {}) as Answers,
    plan,
    plans.filter((p) => p.validated),
    calc,
    (lead.business_structure ?? {}) as BusinessStructure,
  );
  // Picking a plan here is the consultant's decision, so it replaces whatever the lead had chosen.
  const pickPlan = async (id: string) => {
    if (!(await selectSubscription(id))) return;
    const { error } = await supabase
      .from("leads")
      .update({ discovery_answers: { ...(lead.discovery_answers as Answers), [PLAN_KEY]: "" } })
      .eq("id", lead.id);
    if (error) toast.error("Não foi possível repor a escolha da lead.");
    else void qc.invalidateQueries({ queryKey: ["lead", lead.id] });
  };
  // The lead's own numbers come before the consultant's estimates, which stay untouched in the meeting.
  const numbers = applyLeadNumbers(choice.calc, (lead.discovery_answers ?? {}) as Answers);
  const tried = Object.fromEntries(Object.entries(whatIf).filter(([key]) => numbers.keys.includes(key as LeadCalcKey)));
  const shownCalc = normalizeCalc({ ...numbers.calc, ...tried });
  const onSlideCalc = (input: Calc) => {
    const split = splitConsultantCalc(input, shownCalc, choice.calc, numbers.keys);
    setWhatIf((w) => ({ ...w, ...split.whatIf }));
    onCalc(split.calc);
  };
  const numbersAt = (lead.discovery_answers as Answers | null)?.[LEAD_NUMBERS_AT];
  const serviceTopics = SERVICE_TOPICS.filter((topic) =>
    modules.some((x) => m.modules.includes(x.id) && moduleTopic(x) === topic),
  );
  const when = (iso: string) =>
    new Date(iso).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const data: DeckData = {
    restaurant: lead.restaurant,
    contactName: lead.contact_name,
    needs: lead.needs,
    answers: lead.discovery_answers as Answers,
    structure: (lead.business_structure ?? {}) as BusinessStructure,
    modules: modules.filter((x) => deck.includes(x.id)),
    calc: shownCalc,
    numbersOrigin: numbers.origin,
    plan: choice.plan,
    plans: plans.filter((p) => p.validated),
    suggestedPlan: choice.suggestedId,
    wantedReservations: choice.wantedReservations,
    planUpgraded: choice.upgraded,
    commercialConditions: settings.commercial_conditions,
    planReason: choice.ownChoice ? null : m.plan_reason,
    extras: extras.filter((e) => e.validated),
    registerUrl: settings.register_url,
    demoUrl: settings.demo_url,
  };
  const publicPath = m.public_token ? presentationPath(m.public_token, lead.restaurant) : null;
  const publicUrl = publicPath ? `https://propostassqv.lovable.app${publicPath}` : "";
  const expired = linkExpired(m.token_expires_at);
  const title = (id: string) => {
    if (isSpecial(id)) return SPECIAL_SLIDES[id];
    const raw = modules.find((x) => x.id === id)?.title ?? id;
    return interpolateText(raw, lead.restaurant ?? "") ?? raw;
  };
  const available = [...modules.filter((x) => x.active).map((x) => x.id), ...Object.keys(SPECIAL_SLIDES)].filter(
    (id) => !isDerivedSlide(id) && !deck.includes(id) && !m.modules.includes(id),
  );

  const configureSubscription = (c: Calc) => {
    const b = computeConfiguredBudget(c, plan ?? { id: "", monthly: null, setup_fee: null }, catalog);
    onCalc({ ...c, monthly: b.monthlyTotal });
  };
  const setNifs = (nifs: number[]) =>
    plan
      ? void selectSubscription(plan.id, nifs, false)
      : void save({ calc: { ...normalizeCalc({ ...calc, nifs }), structureConfirmed: false } });
  const markSent = () =>
    presentationSent(lead.id, lead.status, m.id).then(() => {
      for (const key of [["leads"], ["lead", lead.id], ["activities", lead.id]])
        void qc.invalidateQueries({ queryKey: key });
    });
  const copyLink = async () => {
    if (!publicPath || expired) {
      toast.error("Reative a ligação antes de partilhar.");
      return;
    }
    if (!(await flush())) return;
    await navigator.clipboard.writeText(publicUrl);
    await markSent();
    toast.success("Simulação guardada e ligação copiada.");
  };
  const requestShare = async (kind: "open" | "copy") => {
    if (!publicPath || expired) {
      toast.error("Reative a ligação antes de partilhar.");
      return;
    }
    if (!calc.structureConfirmed && plan) {
      setConfirmOpen(kind);
      return;
    }
    if (kind === "open") await openPresent();
    else await copyLink();
  };
  const confirmStructure = async () => {
    const kind = confirmOpen;
    setConfirmOpen(null);
    if (!plan || !(await selectSubscription(plan.id, calc.nifs, true))) return;
    if (kind === "copy") {
      await navigator.clipboard.writeText(publicUrl);
      await markSent();
      toast.success("Orçamento confirmado e ligação copiada.");
    } else if (kind === "open" && publicPath) window.open(publicPath, "sqv-present", "noopener");
  };
  const openPresent = async () => {
    if (!publicPath || expired) {
      toast.error("Reative a ligação antes de abrir.");
      return;
    }
    if (!(await flush())) return;
    window.open(publicPath, "sqv-present", "noopener");
  };
  const sendLink = async () => {
    await navigator.clipboard.writeText(settings.register_url);
    await logActivity(m.lead_id, "link_enviado", "Link de adesão copiado para enviar à lead", m.id);
    await supabase
      .from("leads")
      .update({ status: statusAfterJoinLinkSent(lead.status) })
      .eq("id", m.lead_id);
    toast.success("Link de adesão copiado.");
  };
  const finish = async () => {
    if (!(await flush()) || !(await save({ status: "concluida", token_expires_at: linkExpiry() }))) return;
    await logActivity(m.lead_id, "reuniao_concluida", "Reunião concluída", m.id);
    toast.success("Reunião concluída. Ligação válida durante 7 dias.");
  };

  return (
    <div className="mx-auto max-w-[1500px]">
      {confirmOpen && plan && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
        >
          <Card className="w-full max-w-lg p-6">
            <h2 id="confirm-title" className="font-display text-xl font-bold">
              Confirmar estrutura e orçamento
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">A apresentação da lead mostra este orçamento.</p>
            <div className="mt-4">
              <NifEditor nifs={calc.nifs} onChange={(n) => void selectSubscription(plan.id, n, false)} />
            </div>
            <dl className="mt-4 space-y-1 text-sm">
              {budget.groups.map((g) => (
                <div key={g.nif} className="flex justify-between">
                  <dt>
                    NIF {g.nif} · {g.locations} loc.
                  </dt>
                  <dd>{eur(g.total)}/mês</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-border pt-2">
                <dt>Adesão ({budget.nifCount} NIF)</dt>
                <dd className="font-semibold">{eur(budget.setupTotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>Mensalidade global</dt>
                <dd className="font-semibold">{eur(budget.monthlyTotal)}/mês + IVA</dd>
              </div>
            </dl>
            <div className="mt-6 flex justify-end gap-2">
              <button className={btn.ghost} onClick={() => setConfirmOpen(null)}>
                Cancelar
              </button>
              <button className={btn.primary} onClick={() => void confirmStructure()}>
                Confirmar e continuar
              </button>
            </div>
          </Card>
        </div>
      )}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/leads/$leadId"
            params={{ leadId: lead.id }}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ← {lead.contact_name || "Lead"}
          </Link>
          <h1 className="font-display text-2xl font-bold">{lead.restaurant || "Reunião"}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-muted-foreground">
            Modo da apresentação
            <select
              aria-label="Modo da apresentação"
              className="ml-2 rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
              value={m.presentation_mode}
              onChange={(e) => void save({ presentation_mode: e.target.value })}
            >
              <option value="cold">Cold — Qualificação</option>
              <option value="seguimento">Seguimento — Confirmação</option>
            </select>
          </label>
          <button className={btn.ghost} onClick={() => void requestShare("copy")}>
            <Copy className="h-4 w-4" /> Copiar ligação
          </button>
          <button className={btn.ghost} onClick={sendLink}>
            <Link2 className="h-4 w-4" /> Copiar link de adesão
          </button>
          <button className={`${btn.primary} uppercase tracking-wide`} onClick={() => void requestShare("open")}>
            <MonitorPlay className="h-4 w-4" /> Abrir modo apresentação
          </button>
          {m.status !== "concluida" && (
            <button className={btn.ghost} onClick={finish}>
              Concluir reunião
            </button>
          )}
        </div>
      </div>
      <MeetingLogo leadId={lead.id} />
      <div className="grid gap-5 xl:grid-cols-[220px_minmax(0,1fr)] 2xl:grid-cols-[250px_minmax(0,1fr)_280px]">
        <Card className="p-3">
          <p className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Roteiro</p>
          {deck.map((id, i) => {
            const wasSkipped = leadAnswers[`modulo.${id}.ver`] === "nao";
            return (
              <div
                key={id}
                className={cn(
                  "group flex items-center rounded-lg",
                  i === idx ? "bg-primary/15 text-primary" : "hover:bg-muted/50",
                )}
              >
                <button onClick={() => save({ current_index: i })} className="flex-1 px-3 py-2 text-left text-sm">
                  {i + 1}. {title(id)}
                  {wasSkipped && (
                    <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-500">
                      a lead saltou
                    </span>
                  )}
                </button>
                <button
                  onClick={() =>
                    save({ modules: deck.filter((x) => x !== id), current_index: Math.min(idx, deck.length - 2) })
                  }
                  className="px-2 opacity-0 group-hover:opacity-100"
                  aria-label="Remover"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
          {available.length > 0 && (
            <div className="mt-3 border-t border-border pt-3">
              <p className="px-2 text-xs text-muted-foreground">Surgiu outra necessidade? Mostrar já:</p>
              {available.map((id) => (
                <button
                  key={id}
                  onClick={() => {
                    const ordered = discoveryDeck([...m.modules, id], modules);
                    const shown = platformDeck(ordered, leadAnswers).filter(
                      (x) =>
                        !hiddenSlides(
                          leadAnswers,
                          modules,
                          (lead.business_structure ?? {}) as BusinessStructure,
                        ).includes(x),
                    );
                    void save({ modules: ordered, current_index: Math.max(0, shown.indexOf(id)) });
                  }}
                  className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-muted-foreground hover:bg-muted/50 hover:text-primary"
                >
                  <Plus className="h-3 w-3" />
                  {title(id)}
                </button>
              ))}
            </div>
          )}
        </Card>
        <div className="min-w-0">
          <div className="min-h-[600px] rounded-3xl border border-border bg-background/70 p-5 sm:p-8">
            {cur && cur !== "servicos" && (
              <Slide
                id={cur}
                data={data}
                onCalc={onSlideCalc}
                onAnswers={async (patch) => {
                  const { data: fresh, error: readError } = await supabase
                    .from("leads")
                    .select("discovery_answers")
                    .eq("id", lead.id)
                    .single();
                  if (readError || !fresh) {
                    toast.error("Não foi possível carregar as respostas. Tente novamente.");
                    return;
                  }
                  const { error } = await supabase
                    .from("leads")
                    .update({
                      discovery_answers: { ...(fresh.discovery_answers as Answers), ...patch },
                      discovery_updated_at: new Date().toISOString(),
                    })
                    .eq("id", lead.id);
                  if (error) {
                    toast.error("Não foi possível guardar as respostas. Tente novamente.");
                    return;
                  }
                  await qc.invalidateQueries({ queryKey: ["lead", lead.id] });
                }}
              />
            )}
            <ConsultantServiceQuestions
              leadId={lead.id}
              topic={cur === "servicos" ? "screen" : cur === "plano" ? "both" : null}
            />
          </div>
          <div className="mt-4 flex items-center justify-between">
            <button disabled={idx === 0} className={btn.ghost} onClick={() => save({ current_index: idx - 1 })}>
              <ArrowLeft className="h-4 w-4" /> Anterior
            </button>
            <span className="text-center text-sm text-muted-foreground">
              {idx + 1} / {deck.length} · a lead pode navegar livremente
            </span>
            <button
              disabled={idx >= deck.length - 1}
              className={btn.primary}
              onClick={() => save({ current_index: idx + 1 })}
            >
              Seguinte <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="space-y-4 xl:col-span-2 2xl:col-span-1">
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Plano</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {plans.map((p) => (
                <button
                  key={p.id}
                  disabled={!p.validated || p.monthly == null}
                  onClick={() => void pickPlan(p.id)}
                  className={cn(
                    "rounded-lg border py-2 font-display font-bold",
                    m.selected_plan === p.id ? "border-primary bg-primary/10 text-primary" : "border-border",
                  )}
                >
                  {p.id}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Sugerido pelas respostas: {choice.suggestedId ?? "—"}</p>
            {choice.ownChoice && choice.plan && (
              <p className="mt-2 rounded-lg border border-primary/40 bg-primary/10 p-3 text-xs font-semibold">
                A lead escolheu o {choice.plan.id}: é esse o orçamento que ela vê no diapositivo. Escolher um plano aqui
                substitui a escolha dela.
              </p>
            )}
            <NifEditor nifs={calc.nifs} onChange={setNifs} />
            <p className="mt-3 text-xs text-muted-foreground">
              Respostas da lead:{" "}
              {(lead.business_structure as BusinessStructure).responseStatus === "validated" ? "Validado" : "Rascunho"}
              {lead.discovery_updated_at
                ? ` · Atualizadas às ${new Date(lead.discovery_updated_at).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}`
                : ""}
            </p>
            <SubscriptionConfigurator calc={calc} onChange={configureSubscription} />
            <Button
              variant="outline"
              size="sm"
              className="mt-3 w-full"
              onClick={async () => {
                const { data: fresh, error } = await supabase
                  .from("leads")
                  .select("business_structure, discovery_answers")
                  .eq("id", lead.id)
                  .single();
                if (error || !fresh) {
                  toast.error("Não foi possível carregar as respostas da lead.");
                  return;
                }
                const c = discoveryCalc(
                  calc,
                  fresh.business_structure as BusinessStructure,
                  fresh.discovery_answers as Answers,
                );
                configureSubscription(c);
                if (await flush()) toast.success("Configuração atualizada com as respostas da lead.");
              }}
            >
              Usar respostas da lead
            </Button>
            {plan && (
              <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                {budget.groups.map((g) => (
                  <p key={g.nif}>
                    NIF {g.nif}: {g.locations} loc. · {eur(g.total)}/mês ({eur(g.perLocation)}/loc.)
                  </p>
                ))}
                <p>
                  Adesão: {eur(budget.setupTotal)} ({budget.nifCount} × {eur(plan.setup_fee)})
                </p>
                {budget.missingPrices.map((name) => (
                  <p key={name} className="text-destructive">
                    Sem preço validado: {name}.
                  </p>
                ))}
              </div>
            )}
            <p className="mt-2 text-xs">
              {calc.structureConfirmed ? (
                <span className="text-primary">✓ Estrutura e orçamento confirmados</span>
              ) : (
                <span className="text-muted-foreground">Por confirmar antes de partilhar</span>
              )}
            </p>
            <p className="mt-3 text-sm font-semibold text-primary">Total: {eur(calc.monthly)}/mês · sem IVA</p>
          </Card>
          {serviceTopics.length > 0 && (
            <Card className="p-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Reservas e QR Code · decisão da lead
              </p>
              <dl className="mt-3 space-y-3">
                {serviceTopics.map((topic) => {
                  const d = serviceDecision(topic, leadAnswers);
                  const wants = moduleInterest(topic, leadAnswers);
                  return (
                    <div key={topic}>
                      <dt className="font-semibold">{SERVICE_NAME[topic]}</dt>
                      <dd className="mt-0.5 text-xs text-muted-foreground">
                        Usa hoje:{" "}
                        {d.uses === "sim"
                          ? "sim"
                          : d.uses === "nao"
                            ? `não${wants === "sim" ? " · quis ver o módulo" : wants === "nao" ? " · não quis ver o módulo" : ""}`
                            : "por responder"}
                      </dd>
                      <dd className="text-xs text-muted-foreground">
                        Módulo: {d.seenAt ? `visto em ${when(d.seenAt)}` : d.shown ? "ainda não o abriu" : "saltado"}
                      </dd>
                      <dd
                        className={cn("text-xs font-semibold", d.included ? "text-primary" : "text-muted-foreground")}
                      >
                        Orçamento: {d.included ? "incluído" : "não incluído"}
                        {d.decidedAt ? ` · decidiu em ${when(d.decidedAt)}` : d.shown ? " · ainda não decidiu" : ""}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </Card>
          )}
          <Card className="p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Números do simulador</p>
            {usesPlatforms(leadAnswers) === "nao" && (
              <p className="mt-2 rounded-lg border border-border p-3 text-xs font-semibold">
                Não trabalha com plataformas de delivery: os simuladores dão lugar ao ecrã «Novo canal de vendas».
              </p>
            )}
            {numbers.origin === "mercado" ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Sem volume indicado por si nem pela lead: o simulador usa a média de mercado SQV (400 encomendas/mês).
              </p>
            ) : numbers.origin === "estimativa" ? (
              <p className="mt-2 text-xs text-muted-foreground">
                A lead ainda não indicou números: o simulador usa as suas estimativas.
              </p>
            ) : (
              <p className="mt-2 rounded-lg border border-primary/40 bg-primary/10 p-3 text-xs font-semibold">
                A lead indicou os números dela
                {typeof numbersAt === "string"
                  ? ` em ${new Date(numbersAt).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
                  : ""}
                . São esses que o simulador usa.
              </p>
            )}
            <dl className="mt-3 space-y-3">
              {LEAD_NUMBER_FIELDS.map((f) => {
                const n = numbers.fields[f];
                return (
                  <div key={f}>
                    <dt className="font-semibold">{LEAD_NUMBER_LABEL[f]}</dt>
                    <dd className="mt-0.5 text-xs text-muted-foreground">
                      Estimativa: {formatLeadNumber(f, n.estimate)} · Lead:{" "}
                      {n.lead != null
                        ? formatLeadNumber(f, n.lead)
                        : n.source === "calculado"
                          ? `${formatLeadNumber(f, n.used)} (calculado)`
                          : "—"}
                    </dd>
                    <dd
                      className={cn(
                        "text-xs font-semibold",
                        n.source === "estimativa" ? "text-muted-foreground" : "text-primary",
                      )}
                    >
                      Em uso:{" "}
                      {n.source === "estimativa"
                        ? "a sua estimativa"
                        : n.source === "mercado"
                          ? "a média de mercado SQV"
                          : "o número da lead"}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {numbers.mismatch && (
              <p className="mt-3 text-xs text-warning">
                Encomendas × ticket não batem certo com a faturação indicada; prevalece a faturação.
              </p>
            )}
            {Object.keys(tried).length > 0 && (
              <>
                <p className="mt-3 text-xs text-muted-foreground">
                  Está a simular outros valores só neste ecrã; a lead continua a ver os dela.
                </p>
                <Button variant="outline" size="sm" className="mt-2 w-full" onClick={() => setWhatIf({})}>
                  Repor números da lead
                </Button>
              </>
            )}
          </Card>
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Notas internas · privado
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm">{lead.notes || "Sem notas."}</p>
            {lead.biggest_pain && (
              <p className="mt-3 text-sm">
                <span className="text-muted-foreground">Dificuldade:</span> {lead.biggest_pain}
              </p>
            )}
          </Card>
          <Card className="p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ligação da lead</p>
            {publicPath && (
              <a href={publicUrl} target="_blank" rel="noreferrer" className="mt-2 flex items-start gap-1 text-primary">
                <span className="min-w-0 break-all">{publicUrl}</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Só leitura, expira {m.token_expires_at ? new Date(m.token_expires_at).toLocaleDateString("pt-PT") : "—"}.
            </p>
            {expired && m.public_token && (
              <Button
                className="mt-3"
                variant="outline"
                onClick={async () => {
                  if (await save({ token_expires_at: linkExpiry() })) {
                    if (lead?.id) {
                      const { data: fresh } = await supabase
                        .from("leads")
                        .select("discovery_answers")
                        .eq("id", lead.id)
                        .single();

                      const current = (fresh?.discovery_answers as Record<string, string> | null) ?? {};
                      if (current["extra.oferta_ativa"] !== "sim") {
                        await supabase
                          .from("leads")
                          .update({
                            discovery_answers: { ...current, "extra.oferta_ativa": "sim" },
                            discovery_updated_at: new Date().toISOString(),
                          })
                          .eq("id", lead.id);
                        await qc.invalidateQueries({ queryKey: ["lead", lead.id] });
                      }
                    }
                    toast.success("Ligação reativada durante 7 dias.");
                  }
                }}
              >
                Reativar ligação por 7 dias
              </Button>
            )}
            {m.join_clicked_at && (
              <p className="mt-2 text-xs text-primary">A lead carregou em “Iniciar adesão” (adesão por confirmar).</p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function NifEditor({ nifs, onChange }: { nifs: number[]; onChange: (n: number[]) => void }) {
  return (
    <div className="mt-4 space-y-2 text-sm">
      <p className="text-muted-foreground">Estrutura empresarial · localizações por NIF</p>
      {nifs.map((n, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-12 shrink-0 text-xs font-semibold">NIF {i + 1}</span>
          <input
            aria-label={`Localizações do NIF ${i + 1}`}
            type="number"
            min={1}
            max={100}
            value={n}
            onChange={(e) =>
              onChange(
                nifs.map((x, j) => (j === i ? Math.max(1, Math.min(100, Math.floor(Number(e.target.value) || 1))) : x)),
              )
            }
            className="w-full rounded-lg border border-input bg-background px-3 py-1.5"
          />
          {nifs.length > 1 && (
            <button
              aria-label={`Remover NIF ${i + 1}`}
              onClick={() => onChange(nifs.filter((_, j) => j !== i))}
              className="p-1 text-muted-foreground hover:text-destructive"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ))}
      <button onClick={() => onChange([...nifs, 1])} className="flex items-center gap-1 text-xs text-primary">
        <Plus className="h-3 w-3" /> Adicionar NIF
      </button>
    </div>
  );
}
