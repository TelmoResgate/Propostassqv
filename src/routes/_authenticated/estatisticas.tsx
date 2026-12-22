import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  Flame,
  MessageCircle,
  Phone,
  RefreshCw,
  Trophy,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { engagementQ, leadsQ, meetingsQ, plansQ, proposalConversationsQ } from "@/lib/queries";
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { adherenceByMonth, statusLabel } from "@/lib/sqv";
import {
  leadIntent,
  NO_ENGAGEMENT,
  scoreLead,
  TEMPERATURE_LABEL,
  type Engagement,
  type Temperature,
} from "@/lib/scoring";
import { leadWhatsAppUrl } from "@/lib/presentation-link";
import { computeSalesIntel } from "@/lib/sales-intel";
import { proposalMeeting } from "@/lib/meeting-edit";
import { SlideAnalytics } from "@/components/presentation/SlideAnalytics";
import { Button } from "@/components/ui/button";
import { btn, Card, fmtDate, PageHeader, StatusPill } from "@/components/kit";
import { cn } from "@/lib/utils";

const TONE: Record<Temperature, { bg: string; text: string; border: string }> = {
  a_ferver: { bg: "bg-destructive/15", text: "text-destructive", border: "border-destructive/30" },
  quente: { bg: "bg-amber-500/15", text: "text-amber-500", border: "border-amber-500/30" },
  morno: { bg: "bg-primary/15", text: "text-primary", border: "border-primary/30" },
  frio: { bg: "bg-muted", text: "text-muted-foreground", border: "border-border" },
};

export const Route = createFileRoute("/_authenticated/estatisticas")({
  head: () => ({
    meta: [
      { title: "Estatísticas & Radar — SQV Sales Studio" },
      { name: "description", content: "Métricas financeiras, pipeline e radar térmico de propostas." },
      { property: "og:title", content: "Estatísticas & Radar — SQV Sales Studio" },
      { property: "og:description", content: "Métricas financeiras, pipeline e radar térmico de propostas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EstatisticasPage,
});

function EstatisticasPage() {
  const queryClient = useQueryClient();
  const leadsQuery = useQuery(leadsQ);
  const meetingsQuery = useQuery(meetingsQ);
  const engagementQuery = useQuery(engagementQ);
  const plansQuery = useQuery(plansQ);
  const conversationsQuery = useQuery(proposalConversationsQ);

  const actsQuery = useQuery({
    queryKey: ["activity-types"],
    queryFn: async () =>
      (await supabase.from("activities").select("type, meeting_id, lead_id, description, created_at")).data ?? [],
  });

  const loading = leadsQuery.isLoading || meetingsQuery.isLoading || engagementQuery.isLoading || plansQuery.isLoading;

  const leads = leadsQuery.data ?? [];
  const meetings = meetingsQuery.data ?? [];
  const acts = actsQuery.data ?? [];
  const plans = plansQuery.data ?? [];

  // Mapa de preços dos planos (S1, S2, S3)
  const planPrices = new Map(plans.map((p) => [p.id, p.monthly ?? 149]));
  const defaultMonthly = 149; // valor base S2 de referência

  // Cálculo de MRR das confirmadas e pipeline ativo
  const adherence = adherenceByMonth(leads, acts);
  const confirmedLeads = leads.filter((l) => l.status === "confirmada");
  const confirmedMRR = confirmedLeads.reduce((acc, l) => {
    const p = l.recommended_plan ? (planPrices.get(l.recommended_plan) ?? defaultMonthly) : defaultMonthly;
    return acc + p;
  }, 0);

  const activePipelineLeads = leads.filter((l) =>
    ["apresentada", "link_enviado", "proposta", "acompanhamento"].includes(l.status),
  );
  const pipelineMRR = activePipelineLeads.reduce((acc, l) => {
    const p = l.recommended_plan ? (planPrices.get(l.recommended_plan) ?? defaultMonthly) : defaultMonthly;
    return acc + p;
  }, 0);

  // Radar Térmico por Lead
  const byLead = new Map(
    (engagementQuery.data ?? []).map((e) => [
      e.lead_id,
      {
        sessions: e.sessions,
        lastAt: e.last_at,
        decisionSeconds: e.decision_seconds,
        lastDecisionAt: e.last_decision_at,
        joins: e.joins,
        videos: e.videos,
        reactivatedAt: e.reactivated_at,
      } satisfies Engagement,
    ]),
  );

  const now = new Date();
  const scoredLeads = leads
    .filter((l) => l.status !== "nao_avancou" && l.status !== "confirmada")
    .map((lead) => {
      const eng = byLead.get(lead.id) ?? NO_ENGAGEMENT;
      const intent = leadIntent(
        lead.discovery_answers as Answers | null,
        lead.business_structure as BusinessStructure | null,
      );
      const priority = scoreLead(eng, intent, now);
      const meeting = proposalMeeting(meetings.filter((m) => m.lead_id === lead.id));
      return { lead, meeting, eng, priority };
    })
    .sort((a, b) => b.priority.score - a.priority.score);

  // Contadores de temperatura
  const tempCounts = {
    a_ferver: scoredLeads.filter((s) => s.priority.temperature === "a_ferver").length,
    quente: scoredLeads.filter((s) => s.priority.temperature === "quente").length,
    morno: scoredLeads.filter((s) => s.priority.temperature === "morno").length,
    frio: scoredLeads.filter((s) => s.priority.temperature === "frio").length,
  };

  // Funil de conversão
  const totalLeads = leads.length;
  const preparedCount = meetings.filter((m) => m.status !== "rascunho").length;
  const presentedCount = new Set(acts.filter((a) => a.type === "proposta_apresentada").map((a) => a.meeting_id)).size;
  const linksSentCount = new Set(
    acts.filter((a) => a.type === "link_enviado" || a.type === "clique_adesao").map((a) => a.meeting_id),
  ).size;
  const confirmedCount = adherence.total;

  const convPrepared = totalLeads > 0 ? Math.round((preparedCount / totalLeads) * 100) : 0;
  const convPresented = preparedCount > 0 ? Math.round((presentedCount / preparedCount) * 100) : 0;
  const convLinks = presentedCount > 0 ? Math.round((linksSentCount / presentedCount) * 100) : 0;
  const convConfirmed = linksSentCount > 0 ? Math.round((confirmedCount / linksSentCount) * 100) : 0;

  const refreshAll = () => {
    void leadsQuery.refetch();
    void meetingsQuery.refetch();
    void engagementQuery.refetch();
    void actsQuery.refetch();
    void queryClient.invalidateQueries({ queryKey: ["global-presentation-events"] });
  };

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Estatísticas & Radar"
        sub="Métricas financeiras do pipeline, saúde comercial e radar térmico de leads."
        actions={
          <Button variant="ghost" onClick={refreshAll} disabled={loading} className="gap-2">
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
            Atualizar
          </Button>
        }
      />

      {/* 1. KPIs FINANCEIROS */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted-foreground">MRR Total Fechado</p>
            <Trophy className="h-5 w-5 text-emerald-500" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-foreground">
            {confirmedMRR.toLocaleString("pt-PT")} €{" "}
            <span className="text-xs font-normal text-muted-foreground">/ mês</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {confirmedLeads.length} {confirmedLeads.length === 1 ? "adesão confirmada" : "adesões confirmadas"}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted-foreground">Pipeline Ativo Estimado</p>
            <DollarSign className="h-5 w-5 text-primary" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-foreground">
            {pipelineMRR.toLocaleString("pt-PT")} €{" "}
            <span className="text-xs font-normal text-muted-foreground">/ mês</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{activePipelineLeads.length} propostas em negociação</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted-foreground">Adesões Este Mês</p>
            <CheckCircle2 className="h-5 w-5 text-primary" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-foreground">{adherence.thisMonth}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Mês passado: {adherence.lastMonth} · Histórico: {adherence.total}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted-foreground">Taxa Link → Adesão</p>
            <ArrowUpRight className="h-5 w-5 text-emerald-500" />
          </div>
          <p className="mt-2 font-display text-3xl font-bold text-foreground">{convConfirmed}%</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {confirmedCount} fechadas em {linksSentCount} propostas interativas
          </p>
        </Card>
      </div>

      {/* 2. RADAR TÉRMICO DE LEADS */}
      <div className="mt-8">
        <h2 className="font-display text-xl font-bold">Radar Térmico do Pipeline</h2>
        <p className="text-sm text-muted-foreground">
          Classificação em tempo real pelo interesse e atividade na proposta.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-destructive/30 bg-destructive/5 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-destructive">
                <Flame className="h-4 w-4" /> A ferver (80–100)
              </span>
              <span className="font-display text-2xl font-bold text-destructive">{tempCounts.a_ferver}</span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Abriram recentemente, reativaram o link ou clicaram para aderir.
            </p>
          </Card>

          <Card className="border-amber-500/30 bg-amber-500/5 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-amber-500">⚡ Quentes (60–79)</span>
              <span className="font-display text-2xl font-bold text-amber-500">{tempCounts.quente}</span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Várias visitas, viram vídeos e mexeram nos simuladores.
            </p>
          </Card>

          <Card className="border-primary/30 bg-primary/5 p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-primary">☕ Mornas (40–59)</span>
              <span className="font-display text-2xl font-bold text-primary">{tempCounts.morno}</span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Consultaram a proposta mas sem interação profunda.</p>
          </Card>

          <Card className="border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-muted-foreground">❄️ Frias (&lt;40)</span>
              <span className="font-display text-2xl font-bold text-muted-foreground">{tempCounts.frio}</span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Ainda não abriram ou estão sem atividade há mais de 7 dias.
            </p>
          </Card>
        </div>
      </div>

      {/* 3. FUNIL DE CONVERSÃO */}
      <Card className="mt-8 p-6">
        <h2 className="font-display text-lg font-bold">Funil de Conversão Comercial</h2>
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-xl border border-border p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">1. Total Leads</p>
            <p className="mt-2 font-display text-2xl font-bold">{totalLeads}</p>
            <p className="mt-1 text-xs text-muted-foreground">Entrada no estúdio</p>
          </div>

          <div className="rounded-xl border border-border p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">2. Preparadas</p>
            <p className="mt-2 font-display text-2xl font-bold">{preparedCount}</p>
            <p className="mt-1 text-xs text-primary font-medium">{convPrepared}% das leads</p>
          </div>

          <div className="rounded-xl border border-border p-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">3. Propostas no Ar</p>
            <p className="mt-2 font-display text-2xl font-bold">{linksSentCount}</p>
            <p className="mt-1 text-xs text-primary font-medium">{convLinks}% das apresentadas</p>
          </div>

          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
            <p className="text-xs uppercase tracking-wider text-emerald-500 font-semibold">4. Adesões</p>
            <p className="mt-2 font-display text-2xl font-bold text-emerald-500">{confirmedCount}</p>
            <p className="mt-1 text-xs text-emerald-500/80 font-medium">{convConfirmed}% de fecho</p>
          </div>
        </div>
      </Card>

      {/* 3.1 RETENÇÃO E DESEMPENHO GLOBAL SLIDE A SLIDE */}
      <SlideAnalytics />

      {/* 4. TABELA DO RADAR: TOP LEADS MAIS QUENTES */}
      <Card className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
          <div>
            <h2 className="font-display text-lg font-bold">Leads com Maior Temperatura</h2>
            <p className="text-xs text-muted-foreground">Ordenadas pelo algoritmo de pontuação de interesse.</p>
          </div>
          <Link to="/prioridades" search={{ t: "todas" }} className={btn.ghost}>
            Ver todas em Prioridades
          </Link>
        </div>

        <div className="divide-y divide-border">
          {scoredLeads.slice(0, 8).map(({ lead, meeting, eng, priority }) => {
            const tone = TONE[priority.temperature];
            const digits = (lead.phone ?? "").replace(/\D/g, "");
            const telHref = digits ? `tel:+${digits.startsWith("351") ? digits : "351" + digits}` : undefined;
            const intel = meeting ? computeSalesIntel(lead, meeting) : null;
            const waUrl =
              intel?.scripts[0]?.waUrl ??
              (lead.phone
                ? leadWhatsAppUrl(
                    lead.phone,
                    `Olá! Gostaria de falar consigo sobre a proposta SQV para ${lead.restaurant || "o seu restaurante"}.`,
                  )
                : undefined);

            return (
              <div
                key={lead.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-muted/30"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to="/leads/$leadId"
                      params={{ leadId: lead.id }}
                      className="truncate font-semibold hover:text-primary"
                    >
                      {lead.restaurant || "Sem nome"}
                    </Link>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-xs font-semibold",
                        tone.bg,
                        tone.text,
                        tone.border,
                      )}
                    >
                      {TEMPERATURE_LABEL[priority.temperature]} · {priority.score} pts
                    </span>
                    <StatusPill label={statusLabel(lead.status)} />
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" />
                      {eng.sessions} {eng.sessions === 1 ? "visita" : "visitas"}
                    </span>
                    {eng.decisionSeconds > 0 && (
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {Math.round(eng.decisionSeconds / 60)} min nos simuladores
                      </span>
                    )}
                    {eng.lastAt && <span>Última vez: {fmtDate(eng.lastAt)}</span>}
                    {lead.contact_name && <span>Contacto: {lead.contact_name}</span>}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {waUrl ? (
                    <Button
                      asChild
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-emerald-500"
                    >
                      <a href={waUrl} target="_blank" rel="noreferrer" title="WhatsApp Web com guião">
                        <MessageCircle className="h-4 w-4" />
                      </a>
                    </Button>
                  ) : (
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground/30" disabled>
                      <MessageCircle className="h-4 w-4" />
                    </Button>
                  )}

                  {telHref ? (
                    <Button
                      asChild
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-primary"
                    >
                      <a href={telHref} title="Ligar diretamente">
                        <Phone className="h-4 w-4" />
                      </a>
                    </Button>
                  ) : (
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground/30" disabled>
                      <Phone className="h-4 w-4" />
                    </Button>
                  )}

                  <Button asChild variant="ghost" size="sm">
                    <Link to="/leads/$leadId" params={{ leadId: lead.id }}>
                      Ficha
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
