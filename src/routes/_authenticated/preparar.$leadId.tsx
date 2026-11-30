import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Play, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { logActivity, modulesQ, plansQ, extrasQ } from "@/lib/queries";
import { useLeadDraft } from "@/lib/useLeadDraft";
import {
  CHANNELS, CUISINE_TYPES, NEEDS, SERVICES, SPECIAL_SLIDES, isSpecial, needLabel, randomToken, recommendModules, recommendPlan, eur, normalizeCalc, computeConfiguredBudget,
} from "@/lib/sqv";
import { btn, Card, Chips, Field, inputCls, TextInput, toggle } from "@/components/kit";
import { cn } from "@/lib/utils";
import { linkExpiry } from "@/lib/presentation-link";
import { discoveryCalc, discoveryDeck } from "@/lib/journey";
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { Button } from "@/components/ui/button";
import { LogoField } from "@/components/LogoField";
import { CurrentServices } from "@/components/presentation/ServiceQuestions";

export const Route = createFileRoute("/_authenticated/preparar/$leadId")({
  validateSearch: (s: Record<string, unknown>) => ({ step: Math.max(0, Math.min(4, Number(s["step"]) || 0)) }),
  head: () => ({ meta: [{ title: "Preparar apresentação — SQV Sales Studio" }, { name: "description", content: "Preparar o diagnóstico e roteiro personalizado de uma reunião SQV." }, { property: "og:title", content: "Preparar apresentação — SQV Sales Studio" }, { property: "og:description", content: "Preparar o diagnóstico e roteiro personalizado de uma reunião SQV." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Wizard,
});

const STEPS = ["Identificação", "Negócio", "Diagnóstico", "Indicadores", "Roteiro"];

function Wizard() {
  const { leadId } = Route.useParams();
  const { step } = Route.useSearch();
  const navigate = useNavigate();
  const { lead, update, saving } = useLeadDraft(leadId);
  const go = (s: number) => navigate({ to: "/preparar/$leadId", params: { leadId }, search: { step: s } });

  if (!lead) return <p className="text-muted-foreground">A carregar…</p>;
  const num = (v: string) => (v === "" ? null : Number(v.replace(",", ".")));

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground">Nova apresentação</p>
          <h1 className="font-display text-3xl font-bold tracking-tight">{lead.restaurant || "Novo restaurante"}</h1>
        </div>
        <span className="text-xs text-muted-foreground">{saving === "saving" ? "A guardar…" : saving === "saved" ? "✓ Guardado automaticamente" : "Guardado automaticamente"}</span>
      </div>
      <div className="mb-10 grid grid-cols-5 gap-2">
        {STEPS.map((s, i) => (
          <button key={s} onClick={() => go(i)} className="text-left">
            <div className={cn("h-1.5 rounded-full transition", i <= step ? "bg-primary" : "bg-muted")} />
            <p className={cn("mt-2 text-xs font-semibold uppercase tracking-wider", i === step ? "text-primary" : "text-muted-foreground")}>{String.fromCharCode(65 + i)} · {s}</p>
          </button>
        ))}
      </div>

      <div key={step} className="animate-in fade-in slide-in-from-right-3 duration-300">
        {step === 0 && (
          <Q title="Com quem estamos a falar?" sub="Pode guardar e continuar mais tarde — nada é obrigatório.">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Nome do contacto"><TextInput value={lead.contact_name} onChange={(v) => update("contact_name", v)} autoFocus /></Field>
              <Field label="Cargo / função"><TextInput value={lead.contact_role} onChange={(v) => update("contact_role", v)} placeholder="Ex.: Proprietário" /></Field>
              <Field label="Restaurante ou grupo"><TextInput value={lead.restaurant} onChange={(v) => update("restaurant", v)} /></Field>
              <LogoField value={lead.logo_url} onChange={(v) => update("logo_url", v)} />
              <Field label="Localização"><TextInput value={lead.location} onChange={(v) => update("location", v)} placeholder="Ex.: Cascais" /></Field>
              <Field label="Nº de estabelecimentos"><TextInput type="number" min={1} value={lead.num_locations} onChange={(v) => update("num_locations", Number(v) || 1)} /></Field>
              <Field label="Website"><TextInput value={lead.website} onChange={(v) => update("website", v)} placeholder="https://" /></Field>
              <Field label="Redes sociais"><TextInput value={lead.social} onChange={(v) => update("social", v)} placeholder="@instagram" /></Field>
              <Field label="Email"><TextInput type="email" value={lead.email} onChange={(v) => update("email", v)} /></Field>
              <Field label="Telefone"><TextInput value={lead.phone} onChange={(v) => update("phone", v)} /></Field>
            </div>
            <div className="mt-6"><Field label="Tipo de restauração"><Chips options={CUISINE_TYPES.map((c) => ({ id: c, label: c }))} selected={lead.cuisine_type ? [lead.cuisine_type] : []} onToggle={(v) => update("cuisine_type", lead.cuisine_type === v ? null : v)} /></Field></div>
          </Q>
        )}
        {step === 1 && (
          <Q title="Como funciona o restaurante hoje?" sub="Selecione tudo o que se aplica.">
            <Field label="Serviços disponibilizados"><Chips options={SERVICES} selected={lead.services} onToggle={(v) => update("services", toggle(lead.services, v))} /></Field>
            <div className="mt-8"><Field label="Canais de venda atuais"><Chips options={CHANNELS.map((c) => ({ id: c, label: c }))} selected={lead.channels} onToggle={(v) => update("channels", toggle(lead.channels, v))} /></Field></div>
            <div className="mt-8"><Field label="Sistemas de gestão, faturação e operação já utilizados"><TextInput value={lead.systems} onChange={(v) => update("systems", v)} placeholder="Ex.: POS, software de faturação…" /></Field></div>
            <div className="mt-8"><CurrentServices consultant answers={lead.discovery_answers as Answers} structure={(lead.business_structure ?? {}) as BusinessStructure} onChange={(patch) => update("discovery_answers", { ...(lead.discovery_answers as Answers), ...patch })} /></div>
          </Q>
        )}
        {step === 2 && (
          <Q title="O que o restaurante quer melhorar?" sub="Pode escolher várias necessidades.">
            <Button variant="outline" size="sm" className="mb-4" onClick={() => update("needs", lead.needs.length === NEEDS.length ? [] : NEEDS.map((n) => n.id))}>{lead.needs.length === NEEDS.length ? "Limpar seleção" : "Selecionar todos"}</Button>
            <div className="grid gap-3 md:grid-cols-3">
              {NEEDS.map((n) => {
                const on = lead.needs.includes(n.id);
                return (
                  <button key={n.id} onClick={() => update("needs", toggle(lead.needs, n.id))}
                    className={cn("flex items-start justify-between gap-3 rounded-2xl border p-4 text-left transition", on ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/40")}>
                    <span className="font-medium">{n.label}</span>
                    <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border", on ? "border-primary bg-primary text-primary-foreground" : "border-border")}>{on && <Check className="h-3 w-3" />}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              <Field label="Maior dificuldade atual do negócio"><textarea rows={3} className={inputCls} value={lead.biggest_pain ?? ""} onChange={(e) => update("biggest_pain", e.target.value)} /></Field>
              <Field label="Principal melhoria que gostaria de alcançar"><textarea rows={3} className={inputCls} value={lead.main_goal ?? ""} onChange={(e) => update("main_goal", e.target.value)} /></Field>
            </div>
            <div className="mt-4"><Field label="Observações internas (nunca aparecem à lead)"><textarea rows={3} className={inputCls} value={lead.notes ?? ""} onChange={(e) => update("notes", e.target.value)} /></Field></div>
          </Q>
        )}
        {step === 3 && (
          <Q title="Indicadores comerciais" sub="Estimativas comerciais. Serão substituídas pelos números da lead, se ela os indicar.">
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Faturação mensal nos marketplaces (€) · estimativa"><TextInput type="number" value={lead.monthly_revenue} onChange={(v) => update("monthly_revenue", num(v))} /></Field>
              <Field label="Comissão média paga (%) · estimativa"><TextInput type="number" value={lead.avg_commission} onChange={(v) => update("avg_commission", num(v))} placeholder="Ex.: 30" /></Field>
              <Field label="Nº médio de encomendas / mês · estimativa"><TextInput type="number" value={lead.avg_orders} onChange={(v) => update("avg_orders", num(v))} /></Field>
              <Field label="Ticket médio (€) · estimativa"><TextInput type="number" value={lead.avg_ticket} onChange={(v) => update("avg_ticket", num(v))} /></Field>
              <Field label="% de vendas a passar para canal próprio"><TextInput type="number" min={0} max={100} value={lead.transfer_pct} onChange={(v) => update("transfer_pct", num(v))} placeholder="Ex.: 30" /></Field>
            </div>
            {!lead.monthly_revenue && lead.avg_orders && lead.avg_ticket ? (
              <button className={`${btn.ghost} mt-4`} onClick={() => update("monthly_revenue", Number(lead.avg_orders) * Number(lead.avg_ticket))}>
                Usar encomendas × ticket = {eur(Number(lead.avg_orders) * Number(lead.avg_ticket))}
              </button>
            ) : null}
          </Q>
        )}
        {step === 4 && <Roteiro leadId={leadId} />}
      </div>

      {step < 4 && (
        <div className="mt-10 flex justify-between">
          {step > 0 ? <button className={btn.ghost} onClick={() => go(step - 1)}><ArrowLeft className="h-4 w-4" /> Voltar</button> : <span />}
          <div className="flex gap-2">
            <button className={btn.ghost} onClick={() => navigate({ to: "/leads/$leadId", params: { leadId } })}>Guardar e sair</button>
            <button className={btn.primary} onClick={() => go(step + 1)}>Continuar <ArrowRight className="h-4 w-4" /></button>
          </div>
        </div>
      )}
    </div>
  );
}

function Q({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      <p className="mb-6 mt-1 text-muted-foreground">{sub}</p>
      {children}
    </div>
  );
}

function Roteiro({ leadId }: { leadId: string }) {
  const navigate = useNavigate();
  const { lead } = useLeadDraft(leadId);
  const modules = useQuery(modulesQ).data ?? [];
  const plans = useQuery(plansQ).data ?? [];
  const extras = useQuery(extrasQ).data ?? [];
  const rec = useMemo(() => (lead ? recommendPlan(lead.needs, lead.services) : null), [lead]);
  const [deck, setDeck] = useState<string[] | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (lead && modules.length && !deck) setDeck(discoveryDeck(recommendModules(lead.needs, lead.services, lead.num_locations ?? 1, modules), modules.filter((m) => m.active)));
    if (rec && !plan) setPlan(rec.plan);
  }, [lead, modules, deck, rec, plan]);

  if (!lead || !deck) return <p className="text-muted-foreground">A gerar recomendação…</p>;
  const title = (id: string) => (isSpecial(id) ? SPECIAL_SLIDES[id] : modules.find((m) => m.id === id)?.title ?? id);
  const available = [...modules.filter((m) => m.active).map((m) => m.id), ...Object.keys(SPECIAL_SLIDES)].filter((id) => id !== "servicos" && id !== "numeros" && !deck.includes(id));
  const selPlan = plans.find((p) => p.id === plan);
  const previewCalc = discoveryCalc(normalizeCalc({ nifs: [Math.max(1, lead.num_locations ?? 1)] }), lead.business_structure as BusinessStructure, lead.discovery_answers as Answers);
  if (!deck.some((id) => /reservas/i.test(modules.find((m) => m.id === id)?.title ?? id))) previewCalc.reservationLocations = [];
  if (!deck.some((id) => /QR\s*Code/i.test(modules.find((m) => m.id === id)?.title ?? id))) previewCalc.qrLocations = [];
  const previewBudget = selPlan?.validated ? computeConfiguredBudget(previewCalc, selPlan, extras.filter((e) => e.validated)) : null;

  const start = async () => {
    setBusy(true);
    const p = plans.find((x) => x.id === plan);
    const expires = linkExpiry();
    const scenario = discoveryCalc(normalizeCalc({ revenue: Number(lead.monthly_revenue) || 0, commission: Number(lead.avg_commission ?? 30), transfer: Number(lead.transfer_pct ?? 30), nifs: [Math.max(1, lead.num_locations ?? 1)], menuTicket: Number(lead.avg_ticket) || 20, platformTicket: Number(lead.avg_ticket) || 20, lossCommission: Math.min(40, Number(lead.avg_commission ?? 30)), orders: Number(lead.avg_orders) || 0, orderTicket: Number(lead.avg_ticket) || 20 }), lead.business_structure as BusinessStructure, lead.discovery_answers as Answers);
    scenario.qrLocations = previewCalc.qrLocations;
    scenario.reservationLocations = previewCalc.reservationLocations;
    if (p?.validated) scenario.monthly = computeConfiguredBudget(scenario, p, extras.filter((e) => e.validated)).monthlyTotal;
    const { data, error } = await supabase.from("meetings").insert({
      lead_id: leadId, modules: deck, selected_plan: plan,
      plan_reason: plan === rec?.plan ? rec?.reason : `Plano ${plan} selecionado pelo consultor.`,
      calc: scenario,
      status: "em_curso", public_token: randomToken(), token_expires_at: expires,
    }).select("id").single();
    if (error || !data) { toast.error("Não foi possível iniciar a reunião."); setBusy(false); return; }
    await supabase.from("leads").update({ recommended_plan: plan, status: "realizada" }).eq("id", leadId);
    await logActivity(leadId, "reuniao_iniciada", `Reunião iniciada com ${deck.length} diapositivos`, data.id);
    navigate({ to: "/reuniao/$meetingId", params: { meetingId: data.id } });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <div className="space-y-6">
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Necessidades identificadas</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {lead.needs.length ? lead.needs.map((n) => <span key={n} className="rounded-full bg-primary/15 px-3 py-1 text-sm text-primary">{needLabel(n)}</span>) : <span className="text-sm text-muted-foreground">Nenhuma selecionada.</span>}
          </div>
          {lead.biggest_pain && <p className="mt-4 text-sm"><span className="text-muted-foreground">Maior dificuldade:</span> {lead.biggest_pain}</p>}
          {lead.main_goal && <p className="mt-1 text-sm"><span className="text-muted-foreground">Objetivo:</span> {lead.main_goal}</p>}
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Plano recomendado</p>
          {rec && <p className="mt-2 text-sm text-muted-foreground">{rec.reason}</p>}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {plans.map((p) => (
              <button key={p.id} onClick={() => setPlan(p.id)} className={cn("rounded-xl border p-3 text-left transition", plan === p.id ? "border-primary bg-primary/10" : "border-border hover:border-primary/40")}>
                <p className="font-display font-bold">{p.id}{rec?.plan === p.id && <span className="ml-1 text-xs text-primary">★</span>}</p>
                <p className="text-xs text-muted-foreground">{p.name}</p>
              </button>
            ))}
          </div>
          {previewBudget && <p className="mt-4 text-sm font-semibold text-primary">Investimento mensal: {eur(previewBudget.monthlyTotal)} + IVA · Adesão: {eur(previewBudget.setupTotal)}</p>}
          {selPlan && !selPlan.validated && <p className="mt-3 text-xs text-destructive">Os preços deste plano estão por validar e não serão mostrados à lead.</p>}
        </Card>
      </div>
      <Card>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Roteiro da apresentação ({deck.length})</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => setDeck(modules.filter((m) => m.active).every((m) => deck.includes(m.id)) ? ["calculadora", "estrategia", "lucro", "plano", "fim"] : recommendModules([], [], 1, modules))}>{modules.filter((m) => m.active).every((m) => deck.includes(m.id)) ? "Limpar seleção" : "Selecionar todos"}</Button>
        <ol className="mt-4 space-y-2">
          {deck.map((id, i) => (
            <li key={id} className="flex items-center gap-3 rounded-xl border border-border bg-background/40 px-3 py-2.5">
              <span className="w-6 text-center font-display font-bold text-primary">{i + 1}</span>
              <span className="flex-1 text-sm font-medium">{title(id)}</span>
              <button onClick={() => setDeck(deck.filter((x) => x !== id))} className="rounded p-1 text-muted-foreground hover:text-destructive" aria-label="Remover"><X className="h-4 w-4" /></button>
            </li>
          ))}
        </ol>
        {available.length > 0 && (
          <div className="mt-5">
            <p className="text-xs text-muted-foreground">Adicionar:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {available.map((id) => (
                <button key={id} onClick={() => setDeck(discoveryDeck([...deck, id], modules))} className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-3 py-1.5 text-xs hover:border-primary hover:text-primary">
                  <Plus className="h-3 w-3" /> {title(id)}
                </button>
              ))}
            </div>
          </div>
        )}
        <button disabled={busy || deck.length === 0} onClick={start} className={`${btn.primary} mt-8 w-full py-3.5 text-base`}><Play className="h-4 w-4" /> Iniciar reunião</button>
      </Card>
    </div>
  );
}
