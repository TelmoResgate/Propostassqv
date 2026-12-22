import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BellRing, ExternalLink, MessageCircle, Phone, RefreshCw, User } from "lucide-react";
import { engagementQ, leadsQ, meetingsQ, proposalConversationsQ } from "@/lib/queries";
import type { Answers, BusinessStructure } from "@/lib/discovery";
import {
  leadIntent,
  NO_ENGAGEMENT,
  scoreLead,
  TEMPERATURE_LABEL,
  type Engagement,
  type Temperature,
} from "@/lib/scoring";
import { leadWhatsAppUrl, linkExpired } from "@/lib/presentation-link";
import { proposalMeeting } from "@/lib/meeting-edit";
import { cloneAlertsByLead, pendingFirst } from "@/lib/clone-alerts";
import { statusLabel } from "@/lib/sqv";
import { btn, Card, PageHeader, StatusPill } from "@/components/kit";
import { cn } from "@/lib/utils";

const FILTERS = ["todas", "a_ferver", "quente", "morno", "frio", "perguntas_clone", "chat_24h"] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, string> = {
  todas: "Todas",
  a_ferver: "A ferver",
  quente: "Quentes",
  morno: "Mornas",
  frio: "Frias",
  perguntas_clone: "Aguardam resposta",
  chat_24h: "Chat nas últimas 24h",
};
const TONE: Record<Temperature, string> = {
  a_ferver: "bg-destructive/15 text-destructive",
  quente: "bg-warning/20 text-foreground",
  morno: "bg-primary/15 text-primary",
  frio: "bg-muted text-muted-foreground",
};
/** Leads that already decided leave the daily round. */
const CLOSED = ["confirmada", "nao_avancou"];

export const Route = createFileRoute("/_authenticated/prioridades")({
  validateSearch: (search: Record<string, unknown>): { t: Filter } => ({
    t: FILTERS.find((f) => f === search["t"]) ?? "todas",
  }),
  head: () => ({
    meta: [
      { title: "Prioridades — SQV Sales Studio" },
      { name: "description", content: "Leads ordenadas por prioridade de contacto, com o motivo e a próxima ação." },
      { property: "og:title", content: "Prioridades — SQV Sales Studio" },
      {
        property: "og:description",
        content: "Leads ordenadas por prioridade de contacto, com o motivo e a próxima ação.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Prioridades,
});

function Prioridades() {
  const { t } = Route.useSearch();
  const leads = useQuery(leadsQ);
  const meetings = useQuery(meetingsQ);
  const engagement = useQuery(engagementQ);
  const conversations = useQuery(proposalConversationsQ);
  const loading = leads.isLoading || meetings.isLoading || engagement.isLoading || conversations.isLoading;
  const failed = leads.isError || meetings.isError || engagement.isError || conversations.isError;
  const refreshing = leads.isFetching || meetings.isFetching || engagement.isFetching || conversations.isFetching;
  const refresh = () => {
    void leads.refetch();
    void meetings.refetch();
    void engagement.refetch();
    void conversations.refetch();
  };

  const byLead = new Map(
    (engagement.data ?? []).map((e) => [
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
  const alerts = cloneAlertsByLead(conversations.data ?? [], now.getTime());
  const rows = (leads.data ?? [])
    .filter((l) => !CLOSED.includes(l.status) || (alerts.get(l.id)?.pending.length ?? 0) > 0)
    .map((lead) => {
      const meeting = proposalMeeting((meetings.data ?? []).filter((m) => m.lead_id === lead.id));
      const priority = scoreLead(
        byLead.get(lead.id) ?? NO_ENGAGEMENT,
        leadIntent(lead.discovery_answers as Answers | null, lead.business_structure as BusinessStructure | null),
        now,
      );
      return {
        lead,
        meeting,
        priority,
        chat: alerts.get(lead.id),
        expired: !!meeting?.public_token && linkExpired(meeting.token_expires_at, now),
      };
    })
    .sort(
      (a, b) =>
        pendingFirst(a.chat?.pending.length ?? 0, b.chat?.pending.length ?? 0) ||
        b.priority.score - a.priority.score ||
        (Date.parse(b.priority.lastAt ?? "") || 0) - (Date.parse(a.priority.lastAt ?? "") || 0),
    );
  const matches = (row: (typeof rows)[number], filter: Filter) =>
    filter === "todas" ||
    (filter === "perguntas_clone"
      ? (row.chat?.pending.length ?? 0) > 0
      : filter === "chat_24h"
        ? !!row.chat?.recent
        : row.priority.temperature === filter);
  const count = (f: Filter) => rows.filter((row) => matches(row, f)).length;
  const shown = rows.filter((row) => matches(row, t));
  const woke = rows.filter((r) => r.priority.alert === "reativou");
  const joining = rows.filter((r) => r.priority.alert === "aderir");

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Prioridades"
        sub="Quem contactar primeiro hoje, porquê e com que próximo passo."
        actions={
          <button type="button" onClick={refresh} disabled={refreshing} className={btn.ghost}>
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} /> Atualizar prioridades agora
          </button>
        }
      />

      {woke.length > 0 && (
        <div
          role="status"
          className="mb-4 flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4"
        >
          <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <div className="min-w-0">
            <p className="font-semibold">Lead adormecida reativou a proposta</p>
            <p className="text-sm text-muted-foreground">
              {woke.map((r) => r.lead.restaurant || "Sem nome").join(" · ")}
            </p>
          </div>
        </div>
      )}
      {joining.length > 0 && (
        <div
          role="status"
          className="mb-4 flex items-start gap-3 rounded-2xl border border-primary/40 bg-primary/10 p-4"
        >
          <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="font-semibold">Clicaram em «Iniciar adesão» nas últimas 48 horas</p>
            <p className="text-sm text-muted-foreground">
              {joining.map((r) => r.lead.restaurant || "Sem nome").join(" · ")}
            </p>
          </div>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f}
            to="/prioridades"
            search={{ t: f }}
            aria-current={t === f ? "page" : undefined}
            className={cn(
              "rounded-full border px-4 py-2 text-sm font-medium transition",
              t === f
                ? "border-primary bg-primary/15 text-primary"
                : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground",
            )}
          >
            {FILTER_LABEL[f]} <span className="opacity-70">({count(f)})</span>
          </Link>
        ))}
      </div>

      {loading && (
        <Card>
          <p className="text-muted-foreground">A carregar prioridades…</p>
        </Card>
      )}
      {failed && (
        <Card>
          <p className="text-destructive">Não foi possível carregar as prioridades.</p>
          <button type="button" onClick={refresh} className={cn(btn.ghost, "mt-3")}>
            Tentar novamente
          </button>
        </Card>
      )}
      {!loading && !failed && shown.length === 0 && (
        <Card>
          <p className="text-muted-foreground">
            {rows.length === 0 ? "Ainda não há leads em aberto." : "Nenhuma lead corresponde a este filtro."}
          </p>
        </Card>
      )}

      <ol className="space-y-3">
        {!loading &&
          !failed &&
          shown.map(({ lead, meeting, priority, chat, expired }, i) => {
            const whatsapp = leadWhatsAppUrl(lead.phone);
            return (
              <li key={lead.id}>
                <Card className={cn("p-5", !!chat?.pending.length && "border-warning/50 bg-warning/5")}>
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
                    <div className="text-center">
                      <p
                        className="font-display text-3xl font-bold leading-none"
                        aria-label={`Prioridade ${priority.score} em 100`}
                      >
                        {priority.score}
                      </p>
                      <p className="mt-1 text-[11px] uppercase tracking-wider text-muted-foreground">#{i + 1}</p>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate font-display text-lg font-bold">
                          <Link
                            to="/leads/$leadId"
                            params={{ leadId: lead.id }}
                            className="transition-colors hover:text-primary hover:underline"
                          >
                            {lead.restaurant || "Sem nome"}
                          </Link>
                        </h2>
                        <span
                          className={cn(
                            "inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
                            TONE[priority.temperature],
                          )}
                        >
                          {TEMPERATURE_LABEL[priority.temperature]}
                        </span>
                        <StatusPill label={statusLabel(lead.status)} />
                        {!!chat?.pending.length && <StatusPill label="Aguardam a tua resposta no chat" />}
                        {expired && <StatusPill label="Link expirado" tone="danger" />}
                      </div>
                      {lead.contact_name && (
                        <p className="truncate text-sm text-muted-foreground">
                          {lead.contact_name.trim()}
                          {lead.phone ? ` · ${lead.phone}` : ""}
                        </p>
                      )}
                      {!!chat?.pending.length && (
                        <div className="mt-3 space-y-2">
                          {chat.pending.map((conversation) => (
                            <div key={conversation.id} className="rounded-lg border border-warning/30 p-3">
                              <p className="whitespace-pre-wrap break-words text-sm">{conversation.pending_question}</p>
                              <Link
                                to="/leads/$leadId"
                                params={{ leadId: lead.id }}
                                search={{ c: conversation.id }}
                                hash="clone-chat"
                                className="mt-2 inline-flex text-sm font-semibold text-primary"
                              >
                                Responder a esta pergunta
                              </Link>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="mt-3 text-sm font-semibold">{priority.action}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{priority.reasons.join(" · ")}</p>
                    </div>
                    <div className="col-span-2 flex flex-wrap items-start gap-2 lg:col-span-1 lg:flex-col lg:items-stretch">
                      {chat && (
                        <Link
                          to="/leads/$leadId"
                          params={{ leadId: lead.id }}
                          search={chat.pending[0] ? { c: chat.pending[0].id } : {}}
                          hash="clone-chat"
                          className={btn.ghost}
                        >
                          <MessageCircle className="h-4 w-4" /> Abrir Chat
                        </Link>
                      )}
                      {whatsapp && (
                        <a href={whatsapp} target="_blank" rel="noreferrer" className={btn.primary}>
                          <MessageCircle className="h-4 w-4" /> WhatsApp
                        </a>
                      )}
                      {lead.phone && (
                        <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className={btn.ghost}>
                          <Phone className="h-4 w-4" /> Ligar
                        </a>
                      )}
                      <Link to="/leads/$leadId" params={{ leadId: lead.id }} className={btn.ghost}>
                        <User className="h-4 w-4" /> Ficha da lead
                      </Link>
                      {meeting && (
                        <Link to="/reuniao/$meetingId" params={{ meetingId: meeting.id }} className={btn.ghost}>
                          <ExternalLink className="h-4 w-4" /> Abrir reunião
                        </Link>
                      )}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
      </ol>
    </div>
  );
}
