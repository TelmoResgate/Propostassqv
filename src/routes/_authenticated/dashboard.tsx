import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  Clock,
  FileText,
  Link2,
  Plus,
  MessageCircle,
  Phone,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { leadsQ, meetingsQ, proposalConversationsQ } from "@/lib/queries";
import { hasPendingQuestion } from "@/lib/clone-alerts";
import { adherenceByMonth, statusLabel } from "@/lib/sqv";
import { leadWhatsAppUrl } from "@/lib/presentation-link";
import { computeSalesIntel } from "@/lib/sales-intel";
import { proposalMeeting } from "@/lib/meeting-edit";
import { countBusinessDays, type OnboardingState } from "./customer-success";
import { Button } from "@/components/ui/button";
import { btn, Card, fmtDate, PageHeader, StatusPill } from "@/components/kit";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — SQV Sales Studio" },
      { name: "description", content: "Atividade comercial, leads e reuniões do SQV Sales Studio." },
      { property: "og:title", content: "Dashboard — SQV Sales Studio" },
      { property: "og:description", content: "Atividade comercial, leads e reuniões do SQV Sales Studio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const conversations = useQuery(proposalConversationsQ);
  const pending = (conversations.data ?? []).filter(hasPendingQuestion);
  const leads = useQuery(leadsQ).data ?? [];
  const meetings = useQuery(meetingsQ).data ?? [];
  const acts =
    useQuery({
      queryKey: ["activity-types"],
      queryFn: async () =>
        (await supabase.from("activities").select("type, meeting_id, lead_id, description, created_at")).data ?? [],
    }).data ?? [];
  const distinct = (types: string[]) =>
    new Set(acts.filter((a) => types.includes(a.type)).map((a) => a.meeting_id)).size;
  const today = new Date().toISOString().slice(0, 10);
  const adherence = adherenceByMonth(leads, acts);
  const followUp = leads
    .filter(
      (l) =>
        (l.next_action_date && l.next_action_date <= today) ||
        ["acompanhamento", "link_enviado", "proposta"].includes(l.status),
    )
    .slice(0, 6);

  const stats: { label: string; value: number; icon: LucideIcon; sub?: string }[] = [
    { label: "Perguntas pendentes do Clone", value: pending.length, icon: MessageCircle },
    { label: "Leads registadas", value: leads.length, icon: Users },
    {
      label: "Apresentações preparadas",
      value: meetings.filter((m) => m.status !== "rascunho").length,
      icon: CalendarCheck,
    },
    { label: "Propostas apresentadas", value: distinct(["proposta_apresentada"]), icon: FileText },
    { label: "Links de adesão enviados", value: distinct(["link_enviado", "clique_adesao"]), icon: Link2 },
    {
      label: "Adesões confirmadas este mês",
      value: adherence.thisMonth,
      icon: Trophy,
      sub: `Mês passado: ${adherence.lastMonth} · Total: ${adherence.total}`,
    },
  ];

  // Alertas de Onboarding em Risco (limite de 15 dias úteis após entrega de documentação)
  const urgentOnboarding = leads
    .filter((l) => l.status === "confirmada")
    .map((l) => {
      const ans = (l.discovery_answers ?? {}) as Record<string, unknown>;
      const ob = (ans["onboarding"] as OnboardingState) || {};
      const days = countBusinessDays(ob.docs_received_at);
      return { lead: l, ob, days };
    })
    .filter(({ ob, days }) => !ob.go_live && ob.docs_received && days >= 12);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Dashboard"
        sub="A sua atividade comercial num relance."
        actions={
          <Link
            to="/nova"
            className={`${btn.primary} px-7 py-3.5 text-base font-bold uppercase tracking-wide shadow-[var(--shadow-glow)]`}
          >
            <Plus className="h-5 w-5" /> Nova Apresentação
          </Link>
        }
      />

      {/* Cartões Principais do Funil Comercial */}
      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <s.icon className="h-5 w-5 text-primary" />
            <p className="mt-4 font-display text-4xl font-bold">{s.value}</p>
            <p className="mt-1 text-sm text-muted-foreground">{s.label}</p>
            {s.sub && <p className="mt-1 text-xs text-muted-foreground/80">{s.sub}</p>}
          </Card>
        ))}
      </div>

      {/* Alerta de Onboarding em Risco (15 dias úteis) */}
      {urgentOnboarding.length > 0 && (
        <Card className="mt-6 border-amber-500/40 bg-amber-500/5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold flex items-center gap-2 text-amber-500">
              <AlertTriangle className="h-5 w-5" />
              Atenção ao Prazo de Onboarding ({urgentOnboarding.length})
            </h2>
            <Link to="/customer-success" className={btn.ghost}>
              Ver em Customer Success
            </Link>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Clientes com documentação completa perto ou acima do limite contratual de 15 dias úteis.
          </p>
          <ul className="mt-3 divide-y divide-border">
            {urgentOnboarding.map(({ lead, days }) => {
              const isOver = days > 15;
              return (
                <li key={lead.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold">{lead.restaurant}</p>
                    <p
                      className={`text-xs font-medium flex items-center gap-1 ${isOver ? "text-destructive" : "text-amber-400"}`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Dia {days} de 15 dias úteis {isOver ? "(Prazo Contratual Ultrapassado!)" : "(Prazo a Terminar)"}
                    </p>
                  </div>
                  <Link to="/customer-success" className={`${btn.primary} text-xs py-1.5 px-3`}>
                    Gerir Arranque
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Bloco de Alertas do Clone AI */}
      <Card className="mt-6 border-warning/40 bg-warning/5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">Alertas do Clone AI</h2>
          <Link to="/prioridades" search={{ t: "perguntas_clone" }} className={btn.ghost}>
            Ver perguntas pendentes
          </Link>
        </div>
        {conversations.isLoading ? (
          <p className="mt-3 text-sm text-muted-foreground">A carregar conversas…</p>
        ) : conversations.isError ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            Não foi possível carregar os alertas.{" "}
            <button onClick={() => void conversations.refetch()} className="underline">
              Tentar novamente
            </button>
          </p>
        ) : pending.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Não há perguntas à espera da tua resposta.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {pending.map((conversation) => (
              <li key={conversation.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {leads.find((lead) => lead.id === conversation.lead_id)?.restaurant || "Lead"}
                  </p>
                  <p className="text-xs text-muted-foreground">Última atividade: {fmtDate(conversation.updated_at)}</p>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm">{conversation.pending_question}</p>
                </div>
                <Link
                  to="/leads/$leadId"
                  params={{ leadId: conversation.lead_id }}
                  search={{ c: conversation.id }}
                  hash="clone-chat"
                  className={`${btn.primary} self-start`}
                >
                  Responder na Lead
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Secção Inferior: Últimas Apresentações & Acompanhamento */}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Últimas apresentações</h2>
            <Link to="/reunioes" className="text-sm text-primary">
              Ver todas
            </Link>
          </div>
          {meetings.length === 0 && (
            <p className="text-sm text-muted-foreground">Ainda não há apresentações. Comece uma nova.</p>
          )}
          <div className="divide-y divide-border">
            {meetings.slice(0, 6).map((m) => (
              <Link
                key={m.id}
                to="/reuniao/$meetingId"
                params={{ meetingId: m.id }}
                className="flex items-center justify-between py-3 hover:text-primary"
              >
                <div>
                  <p className="font-medium">{m.leads?.restaurant || "Sem nome"}</p>
                  <p className="text-xs text-muted-foreground">{fmtDate(m.created_at)}</p>
                </div>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ))}
          </div>
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Precisam de acompanhamento</h2>
            <Link to="/leads" className="text-sm text-primary">
              Ver leads
            </Link>
          </div>
          {followUp.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma lead pendente.</p>}
          <div className="divide-y divide-border">
            {followUp.map((l) => {
              const meeting = proposalMeeting((meetings ?? []).filter((m) => m.lead_id === l.id));
              const digits = (l.phone ?? "").replace(/\D/g, "");
              const telHref = digits ? `tel:+${digits.startsWith("351") ? digits : "351" + digits}` : undefined;
              const intel = meeting ? computeSalesIntel(l, meeting) : null;
              const waUrl =
                intel?.scripts[0]?.waUrl ??
                (l.phone
                  ? leadWhatsAppUrl(
                      l.phone,
                      `Olá! Gostaria de falar consigo sobre a proposta SQV para ${l.restaurant || "o seu restaurante"}.`,
                    )
                  : undefined);

              return (
                <div key={l.id} className="flex items-center justify-between gap-3 py-3">
                  <Link to="/leads/$leadId" params={{ leadId: l.id }} className="min-w-0 flex-1 hover:text-primary">
                    <p className="truncate font-medium">{l.restaurant || "Sem nome"}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {l.next_action || "Sem próxima ação"}
                      {l.next_action_date ? ` · ${l.next_action_date}` : ""}
                    </p>
                  </Link>

                  <div className="flex shrink-0 items-center gap-1">
                    {waUrl ? (
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-emerald-500"
                      >
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`WhatsApp para ${l.restaurant || "Lead"}`}
                          title="Abrir WhatsApp Web com guião"
                        >
                          <MessageCircle className="h-4 w-4" />
                        </a>
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground/30"
                        disabled
                        title="Sem telefone"
                      >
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
                        <a
                          href={telHref}
                          aria-label={`Ligar para ${l.restaurant || "Lead"}`}
                          title="Fazer chamada telefónica"
                        >
                          <Phone className="h-4 w-4" />
                        </a>
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground/30"
                        disabled
                        title="Sem telefone"
                      >
                        <Phone className="h-4 w-4" />
                      </Button>
                    )}

                    <StatusPill label={statusLabel(l.status)} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
