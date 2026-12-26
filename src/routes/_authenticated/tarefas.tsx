import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  Instagram,
  Mail,
  MessageCircle,
  MessageSquareWarning,
  Send,
  ShieldAlert,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { crmCountsQ, leadsQ, logActivity, meetingsQ, proposalConversationsQ, type Lead } from "@/lib/queries";
import {
  addBusinessAdjustedDays,
  CHANNEL_LABEL,
  OPEN_TASK_STATUSES,
  STEP_LABEL,
  STEP_ORDER,
  suggestNextTask,
  taskUrgency,
  TRACK_LABEL,
  URGENCY_BADGE,
  URGENCY_BORDER,
  URGENCY_LABEL,
  type LeadTaskRow,
  type TaskStepCode,
  type TaskTrack,
  type TaskUrgency,
} from "@/lib/lead-tasks";
import { cloneAlertsByLead } from "@/lib/clone-alerts";
import { proposalMeeting } from "@/lib/meeting-edit";
import { leadWhatsAppUrl, linkStatus } from "@/lib/presentation-link";
import { computeSalesIntel } from "@/lib/sales-intel";
import { normalizeCalc, type Calc } from "@/lib/sqv";
import { btn, Card, PageHeader } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/tarefas")({
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(leadsQ), context.queryClient.ensureQueryData(meetingsQ)]);
  },
  head: () => ({
    meta: [
      { title: "Tarefas — SQV Sales Studio" },
      { name: "description", content: "Fila diária RIDER e TELMO: hoje, atrasadas, próximas e alertas quentes." },
      { property: "og:title", content: "Tarefas — SQV Sales Studio" },
      {
        property: "og:description",
        content: "Fila diária RIDER e TELMO: hoje, atrasadas, próximas e alertas quentes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TarefasPage,
});

type TabKey = "hoje" | "atrasadas" | "proximas";

function cleanSocialHref(raw: string | null | undefined): string | null {
  const val = raw?.trim();
  if (!val) return null;
  if (/^https?:\/\//i.test(val)) {
    try {
      const url = new URL(val);
      url.searchParams.delete("igsh");
      url.searchParams.delete("igshid");
      return url.toString();
    } catch {
      return val;
    }
  }
  if (val.startsWith("@")) {
    const handle = val.slice(1).replace(/[^a-zA-Z0-9._]/g, "");
    return handle ? `https://instagram.com/${handle}` : null;
  }
  if (val.includes("instagram.com")) {
    try {
      const url = new URL(`https://${val}`);
      url.searchParams.delete("igsh");
      url.searchParams.delete("igshid");
      return url.toString();
    } catch {
      return `https://${val}`;
    }
  }
  const clean = val.replace(/[^a-zA-Z0-9._]/g, "");
  return clean ? `https://instagram.com/${clean}` : null;
}

function TarefasPage() {
  const qc = useQueryClient();
  const { data: leads } = useSuspenseQuery(leadsQ);
  const { data: meetings } = useSuspenseQuery(meetingsQ);
  const today = addBusinessAdjustedDays(new Date(), 0);

  const [tab, setTab] = useState<TabKey>("hoje");
  const [trackFilter, setTrackFilter] = useState<TaskTrack | "todos">("todos");
  const [stepFilter, setStepFilter] = useState<TaskStepCode | "todas">("todas");
  const [urgencyFilter, setUrgencyFilter] = useState<TaskUrgency | "todas">("todas");

  const leadMap = useMemo(() => {
    const map = new Map<string, Lead>();
    for (const l of leads) map.set(l.id, l);
    return map;
  }, [leads]);

  const meetingByLead = useMemo(() => {
    const grouped = new Map<string, typeof meetings>();
    for (const m of meetings) {
      const list = grouped.get(m.lead_id) ?? [];
      list.push(m);
      grouped.set(m.lead_id, list);
    }
    const result = new Map<string, (typeof meetings)[number] | null>();
    for (const [leadId, list] of grouped.entries()) {
      result.set(leadId, proposalMeeting(list) ?? null);
    }
    return result;
  }, [meetings]);

  const tasksQ = useQuery({
    queryKey: ["lead-tasks-open"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lead_tasks")
        .select("*")
        .in("status", OPEN_TASK_STATUSES)
        .order("due_at", { ascending: true, nullsFirst: false })
        .limit(1000);
      if (error) throw new Error(error.message);
      return (data ?? []) as LeadTaskRow[];
    },
  });

  const { data: crmCounts } = useQuery(crmCountsQ);
  const { data: conversations = [] } = useQuery(proposalConversationsQ);

  const alertsByLead = useMemo(() => cloneAlertsByLead(conversations, Date.now()), [conversations]);

  const allTasks = tasksQ.data ?? [];
  const totalOpenTasks = crmCounts?.tasks_open_total ?? allTasks.length;
  const truncated = allTasks.length >= 1000 || totalOpenTasks > allTasks.length;

  const hotLeadsCount = useMemo(() => {
    const ids = new Set<string>();
    for (const t of allTasks) {
      const alert = alertsByLead.get(t.lead_id);
      if (alert && (alert.pending.length > 0 || alert.recent)) ids.add(t.lead_id);
    }
    return ids.size;
  }, [allTasks, alertsByLead]);

  const pendingQuestionsTotal = useMemo(() => {
    let n = 0;
    for (const entry of alertsByLead.values()) n += entry.pending.length;
    return n;
  }, [alertsByLead]);

  const getProposalGuard = (lead: Lead | undefined) => {
    const meeting = lead ? (meetingByLead.get(lead.id) ?? null) : null;
    const missingProposal = !meeting?.public_token;
    const linkExpired = meeting ? linkStatus(meeting.token_expires_at).expired : false;
    const unconfirmed =
      Boolean(meeting?.selected_plan) &&
      !normalizeCalc((meeting?.calc ?? undefined) as Partial<Calc> | undefined).structureConfirmed;
    const linkBlocked = missingProposal || linkExpired || unconfirmed;
    const blockReason = missingProposal
      ? "Sem proposta ativa — prepara a apresentação antes de enviar o link."
      : linkExpired
        ? "Link expirado — reativa a proposta antes de enviar o link."
        : "Orçamento por confirmar — confirma o orçamento antes de enviar o link.";
    return { meeting, missingProposal, linkExpired, unconfirmed, linkBlocked, blockReason };
  };

  const getSafeMessage = (lead: Lead | undefined, meeting: (typeof meetings)[number] | null, linkBlocked: boolean) => {
    const name = lead?.restaurant || "o vosso restaurante";
    const fallbackMsg = `Olá! Sobre a proposta SQV para ${name}.`;
    if (!lead || !meeting) return fallbackMsg;
    const intel = computeSalesIntel(lead, meeting);
    const firstScript = intel.scripts[0];
    if (!firstScript) return fallbackMsg;
    if (!linkBlocked) return firstScript.text;
    const safePart = firstScript.parts?.find((p) => !p.includesLink);
    return safePart?.text ?? (!firstScript.includesLink ? firstScript.text : fallbackMsg);
  };

  const completeTask = useMutation({
    mutationFn: async ({
      task,
      outcome,
      createNext,
      sentVia,
    }: {
      task: LeadTaskRow;
      outcome: "enviado" | "sem_canal" | "respondeu";
      createNext: boolean;
      sentVia?: string | null;
    }) => {
      const lead = leadMap.get(task.lead_id);
      const { error } = await supabase
        .from("lead_tasks")
        .update({
          status: "concluida",
          outcome,
          completed_at: new Date().toISOString(),
        })
        .eq("id", task.id);
      if (error) throw new Error(error.message);

      const viaNote = sentVia ? ` via ${sentVia}` : "";
      await logActivity(
        task.lead_id,
        "tarefa",
        `[${TRACK_LABEL[task.track]} · ${CHANNEL_LABEL[task.channel]}] Concluída${viaNote}: ${task.title} (${outcome})`,
      );

      let createdNextTitle: string | null = null;
      let duplicateSkipped = false;

      if (createNext && lead) {
        const next = suggestNextTask(
          { track: task.track, channel: task.channel, step_code: task.step_code },
          { phone: lead.phone, email: lead.email, social: lead.social },
          outcome,
        );
        if (next) {
          // Prevenção de duplicados no cliente + fallback no índice único (23505)
          const { data: existing, error: existingErr } = await supabase
            .from("lead_tasks")
            .select("id")
            .eq("lead_id", task.lead_id)
            .eq("track", next.track)
            .eq("step_code", next.step_code)
            .in("status", OPEN_TASK_STATUSES)
            .limit(1);

          if (!existingErr && existing && existing.length > 0) {
            duplicateSkipped = true;
          } else {
            const { error: nextErr } = await supabase.from("lead_tasks").insert({
              lead_id: task.lead_id,
              track: next.track,
              channel: next.channel,
              step_code: next.step_code,
              title: next.title,
              assigned_to: next.assigned_to,
              due_at: next.due_at,
            });
            if (nextErr) {
              if (nextErr.code === "23505") {
                duplicateSkipped = true;
              } else {
                throw new Error(nextErr.message);
              }
            } else {
              createdNextTitle = next.title;
              await logActivity(
                task.lead_id,
                "tarefa",
                `[${TRACK_LABEL[next.track]} · ${CHANNEL_LABEL[next.channel]}] Próximo passo criado: ${next.title} (prazo: ${next.due_at})`,
              );
            }
          }
        }
      }
      return { createdNextTitle, duplicateSkipped };
    },
    onSuccess: async (res, vars) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["lead-tasks-open"] }),
        qc.invalidateQueries({ queryKey: crmCountsQ.queryKey }),
        qc.invalidateQueries({ queryKey: ["lead-tasks", vars.task.lead_id] }),
        qc.invalidateQueries({ queryKey: ["activities", vars.task.lead_id] }),
      ]);

      if (res.createdNextTitle) {
        toast.success(`Enviado e registado · próxima criada: ${res.createdNextTitle}`);
      } else if (res.duplicateSkipped) {
        toast.success("Concluída e registada · próximo passo já existia aberto (sem duplicar).");
      } else {
        toast.success("Tarefa concluída e registada no histórico.");
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao concluir tarefa."),
  });

  const handleSendAndRegister = (
    task: LeadTaskRow,
    actionUrl: string | null,
    channelName: string,
    blocked: boolean,
  ) => {
    if (actionUrl) {
      window.open(actionUrl, "_blank", "noopener,noreferrer");
    }
    completeTask.mutate({
      task,
      outcome: "enviado",
      createNext: true,
      sentVia: blocked ? `${channelName} (sem link — bloqueado)` : channelName,
    });
  };

  // Contagens por separador (servidor via get_crm_counts; cliente como fallback)
  const counts = useMemo(() => {
    if (crmCounts) {
      const atrasadas = crmCounts.tasks_by_urgency.atrasada;
      const hoje = crmCounts.tasks_by_urgency.hoje;
      const breve = crmCounts.tasks_by_urgency.breve;
      const proximas = Math.max(0, crmCounts.tasks_open_total - atrasadas - hoje);
      return { hoje, atrasadas, proximas, breve };
    }
    let hoje = 0;
    let atrasadas = 0;
    let proximas = 0;
    let breve = 0;
    for (const t of allTasks) {
      const u = taskUrgency(t.status, t.due_at, today);
      if (u === "atrasada") atrasadas += 1;
      else if (u === "hoje") hoje += 1;
      else proximas += 1;
      if (u === "breve") breve += 1;
    }
    return { hoje, atrasadas, proximas, breve };
  }, [crmCounts, allTasks, today]);

  // Contagens por etapa/fase (servidor sem filtro de percurso; cliente quando filtrado)
  const stepCounts = useMemo(() => {
    const map = new Map<TaskStepCode, number>();
    if (trackFilter === "todos" && crmCounts) {
      for (const code of STEP_ORDER) {
        const n = crmCounts.tasks_by_step[code] ?? 0;
        if (n > 0) map.set(code, n);
      }
      return map;
    }
    for (const t of allTasks) {
      if (trackFilter !== "todos" && t.track !== trackFilter) continue;
      map.set(t.step_code, (map.get(t.step_code) ?? 0) + 1);
    }
    return map;
  }, [allTasks, trackFilter, crmCounts]);

  const trackCounts = useMemo(() => {
    let rider = 0;
    let telmo = 0;
    let geral = 0;
    for (const t of allTasks) {
      if (t.track === "rider") rider += 1;
      else if (t.track === "telmo") telmo += 1;
      else geral += 1;
    }
    return { rider, telmo, geral };
  }, [allTasks]);

  const visibleTasks = useMemo(() => {
    const filtered = allTasks.filter((t) => {
      const u = taskUrgency(t.status, t.due_at, today);
      if (tab === "atrasadas" && u !== "atrasada") return false;
      if (tab === "hoje" && u !== "hoje") return false;
      if (tab === "proximas" && (u === "atrasada" || u === "hoje")) return false;
      if (trackFilter !== "todos" && t.track !== trackFilter) return false;
      if (stepFilter !== "todas" && t.step_code !== stepFilter) return false;
      if (urgencyFilter !== "todas" && u !== urgencyFilter) return false;
      return true;
    });

    // Leads com pergunta pendente ou conversa nas últimas 24h aparecem primeiro
    return filtered.sort((a, b) => {
      const alA = alertsByLead.get(a.lead_id);
      const alB = alertsByLead.get(b.lead_id);
      const scoreA = (alA?.pending.length ?? 0) > 0 ? 2 : alA?.recent ? 1 : 0;
      const scoreB = (alB?.pending.length ?? 0) > 0 ? 2 : alB?.recent ? 1 : 0;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (a.due_at ?? "9999-99-99").localeCompare(b.due_at ?? "9999-99-99");
    });
  }, [allTasks, tab, trackFilter, stepFilter, urgencyFilter, today, alertsByLead]);

  const renderGroup = (track: TaskTrack, title: string, subtitle: string) => {
    const rows = visibleTasks.filter((t) => t.track === track);
    if (trackFilter !== "todos" && trackFilter !== track) return null;
    if (rows.length === 0) return null;

    return (
      <section key={track} className="space-y-2">
        <div className="flex items-baseline justify-between gap-2 border-b border-border pb-1.5">
          <div className="flex items-center gap-2">
            <UserRound className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">{title}</h2>
            <span className="text-xs text-muted-foreground">{subtitle}</span>
          </div>
          <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium">{rows.length}</span>
        </div>
        <div className="space-y-2">
          {rows.map((t) => {
            const lead = leadMap.get(t.lead_id);
            const u = taskUrgency(t.status, t.due_at, today);
            const guard = getProposalGuard(lead);
            const alert = alertsByLead.get(t.lead_id);
            const hasPending = Boolean(alert && alert.pending.length > 0);
            const isRecentReply = Boolean(alert?.recent);
            const pendingConv = alert?.pending[0];

            const msgText = getSafeMessage(lead, guard.meeting, guard.linkBlocked);
            const waUrl = lead?.phone ? leadWhatsAppUrl(lead.phone, msgText) : null;
            const mailUrl = lead?.email?.trim()
              ? `mailto:${encodeURIComponent(lead.email.trim())}?subject=${encodeURIComponent(
                  `Proposta SQV — ${lead.restaurant || "O seu restaurante"}`,
                )}&body=${encodeURIComponent(msgText)}`
              : null;
            const igUrl = cleanSocialHref(lead?.social);

            const primaryUrl =
              t.channel === "whatsapp"
                ? waUrl
                : t.channel === "email"
                  ? mailUrl
                  : t.channel === "instagram"
                    ? igUrl
                    : waUrl;

            const primaryLabel =
              t.channel === "whatsapp"
                ? "Enviar WA + registar"
                : t.channel === "email"
                  ? "Enviar email + registar"
                  : t.channel === "instagram"
                    ? "Abrir DM + registar"
                    : "Enviar + registar";

            const PrimaryIcon = t.channel === "email" ? Mail : t.channel === "instagram" ? Instagram : MessageCircle;

            return (
              <div
                key={t.id}
                className={cn(
                  "flex flex-wrap items-center gap-3 rounded-lg border bg-card px-3 py-2.5",
                  hasPending ? "border-warning/60 bg-warning/5" : isRecentReply ? "border-primary/40" : "border-border",
                  URGENCY_BORDER[u],
                )}
              >
                <button
                  type="button"
                  disabled={completeTask.isPending}
                  onClick={() => completeTask.mutate({ task: t, outcome: "enviado", createNext: true })}
                  aria-label={`Concluir ${t.title}`}
                  title="Picar e registar no histórico"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-background hover:border-primary hover:bg-primary/10 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5 text-primary" />
                </button>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      to="/leads/$leadId"
                      params={{ leadId: t.lead_id }}
                      className="truncate text-sm font-semibold hover:text-primary"
                    >
                      {lead?.restaurant || "Lead"}
                    </Link>

                    {hasPending && (
                      <Link
                        to="/leads/$leadId"
                        params={{ leadId: t.lead_id }}
                        search={pendingConv ? { c: pendingConv.id } : {}}
                        hash="clone-chat"
                        className="inline-flex items-center gap-1 rounded border border-warning/40 bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning hover:underline"
                      >
                        <MessageSquareWarning className="h-3 w-3" />
                        Resposta quente ({alert?.pending.length})
                      </Link>
                    )}

                    {!hasPending && isRecentReply && (
                      <Link
                        to="/leads/$leadId"
                        params={{ leadId: t.lead_id }}
                        hash="clone-chat"
                        className="inline-flex items-center gap-1 rounded border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary hover:underline"
                      >
                        <Flame className="h-3 w-3" />
                        Conversa recente (24h)
                      </Link>
                    )}

                    <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-medium", URGENCY_BADGE[u])}>
                      {URGENCY_LABEL[u]}
                      {t.due_at ? ` · ${t.due_at}` : ""}
                    </span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {STEP_LABEL[t.step_code]}
                    </span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {CHANNEL_LABEL[t.channel]}
                    </span>

                    {guard.linkBlocked && (
                      <span
                        title={guard.blockReason}
                        className="inline-flex items-center gap-1 rounded border border-destructive/30 bg-destructive/10 px-1.5 py-0.5 text-[10px] font-medium text-destructive"
                      >
                        <ShieldAlert className="h-3 w-3" />
                        {guard.missingProposal
                          ? "Sem proposta"
                          : guard.linkExpired
                            ? "Link expirado"
                            : "Orç. por confirmar"}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.title}
                    {guard.linkBlocked ? " · envio automático sem link da proposta" : ""}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    disabled={completeTask.isPending || !primaryUrl}
                    onClick={() => handleSendAndRegister(t, primaryUrl, CHANNEL_LABEL[t.channel], guard.linkBlocked)}
                    title={
                      !primaryUrl
                        ? `Sem contacto de ${CHANNEL_LABEL[t.channel]} válido`
                        : guard.linkBlocked
                          ? `${guard.blockReason} Envia mensagem segura sem link e regista.`
                          : "Abre o canal com a mensagem, regista no histórico e cria o próximo passo."
                    }
                    className="h-7 gap-1 px-2.5 text-[11px]"
                  >
                    <PrimaryIcon className="h-3 w-3" />
                    {primaryLabel}
                    <ExternalLink className="h-2.5 w-2.5 opacity-80" />
                  </Button>

                  <button
                    type="button"
                    disabled={completeTask.isPending}
                    onClick={() => completeTask.mutate({ task: t, outcome: "enviado", createNext: true })}
                    className={`${btn.ghost} gap-1 px-2 py-1 text-[11px]`}
                    title="Concluir e sugerir próximo passo"
                  >
                    <Send className="h-3 w-3" /> Feito
                  </button>
                  <button
                    type="button"
                    disabled={completeTask.isPending}
                    onClick={() => completeTask.mutate({ task: t, outcome: "respondeu", createNext: false })}
                    className={`${btn.ghost} gap-1 px-2 py-1 text-[11px]`}
                    title="Lead respondeu (não cria próxima automática)"
                  >
                    <Flame className="h-3 w-3 text-warning" /> Respondeu
                  </button>
                  <button
                    type="button"
                    disabled={completeTask.isPending}
                    onClick={() => completeTask.mutate({ task: t, outcome: "sem_canal", createNext: true })}
                    className={`${btn.ghost} px-2 py-1 text-[11px]`}
                  >
                    Sem canal
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-16">
      <PageHeader
        title="Fila Hoje · Tarefas"
        sub={`${totalOpenTasks} aberta(s) · RIDER ${trackCounts.rider} · TELMO ${trackCounts.telmo} · Geral ${trackCounts.geral}`}
      />

      {(pendingQuestionsTotal > 0 || hotLeadsCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <span>
              {pendingQuestionsTotal > 0
                ? `${pendingQuestionsTotal} pergunta(s) pendente(s) do Clone`
                : `${hotLeadsCount} lead(s) com conversa quente nas últimas 24h`}
              {hotLeadsCount > 0 && pendingQuestionsTotal > 0 ? ` · ${hotLeadsCount} na fila de tarefas` : ""}
            </span>
          </div>
          <Link to="/prioridades" search={{ t: "todas" }} className="font-semibold text-warning hover:underline">
            Abrir Prioridades →
          </Link>
        </div>
      )}

      {truncated && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
          A mostrar as primeiras {allTasks.length} de {totalOpenTasks} tarefas abertas. Filtra ou conclui tarefas
          antigas para ver todas.
        </p>
      )}

      {/* Separadores principais + Mapa de calor resumo */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "hoje", label: "Hoje", count: counts.hoje, tone: "text-warning" },
              { key: "atrasadas", label: "Atrasadas", count: counts.atrasadas, tone: "text-destructive" },
              { key: "proximas", label: "Próximas", count: counts.proximas, tone: "text-primary" },
            ] as const
          ).map((item) => (
            <Button
              key={item.key}
              type="button"
              size="sm"
              variant={tab === item.key ? "default" : "outline"}
              onClick={() => setTab(item.key)}
              aria-pressed={tab === item.key}
              className="gap-1.5"
            >
              <span className={tab === item.key ? "" : item.tone}>{item.label}</span>
              <span className="rounded bg-background/20 px-1.5 py-0.5 text-[11px]">{item.count}</span>
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="mr-1 text-muted-foreground">Percurso:</span>
          {(["todos", "rider", "telmo", "geral"] as const).map((tr) => (
            <Button
              key={tr}
              type="button"
              size="sm"
              className="h-7 text-xs"
              variant={trackFilter === tr ? "secondary" : "ghost"}
              onClick={() => setTrackFilter(tr)}
            >
              {tr === "todos"
                ? "Todos"
                : tr === "rider"
                  ? `RIDER (${trackCounts.rider})`
                  : tr === "telmo"
                    ? `TELMO (${trackCounts.telmo})`
                    : `Geral (${trackCounts.geral})`}
            </Button>
          ))}
        </div>
      </div>

      {/* Contadores clicáveis por fase/etapa + urgência */}
      <Card className="space-y-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-muted-foreground">Fases:</span>
          {STEP_ORDER.filter((code) => (stepCounts.get(code) ?? 0) > 0).map((code) => (
            <Button
              key={code}
              type="button"
              size="sm"
              className="h-7 text-xs"
              variant={stepFilter === code ? "default" : "outline"}
              onClick={() => setStepFilter((prev) => (prev === code ? "todas" : code))}
            >
              {STEP_LABEL[code]} ({stepCounts.get(code) ?? 0})
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            className={cn("h-7 text-xs", urgencyFilter === "breve" ? "" : "border-primary/40")}
            variant={urgencyFilter === "breve" ? "default" : "outline"}
            onClick={() => setUrgencyFilter((prev) => (prev === "breve" ? "todas" : "breve"))}
          >
            ≤ 3 dias ({counts.breve})
          </Button>
          {(stepFilter !== "todas" || urgencyFilter !== "todas" || trackFilter !== "todos") && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={() => {
                setStepFilter("todas");
                setUrgencyFilter("todas");
                setTrackFilter("todos");
              }}
            >
              <X className="mr-1 h-3 w-3" /> Limpar
            </Button>
          )}
        </div>
      </Card>

      {tasksQ.isLoading ? (
        <p className="text-sm text-muted-foreground">A carregar tarefas…</p>
      ) : tasksQ.isError ? (
        <p className="text-sm text-destructive">Erro ao carregar tarefas.</p>
      ) : visibleTasks.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 py-12 text-center">
          <CheckCircle2 className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium">Sem tarefas neste separador</p>
          <p className="text-xs text-muted-foreground">Ajusta os filtros ou muda de separador para ver o resto.</p>
        </Card>
      ) : (
        <div className="space-y-5">
          {renderGroup("rider", "RIDER", "Pré-qualificação, Email e DM")}
          {renderGroup("telmo", "TELMO", "WhatsApp e follow-ups próprios")}
          {renderGroup("geral", "Geral / Decisão", "Aguardam decisão da equipa")}
        </div>
      )}
    </div>
  );
}
