import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Check, CheckCircle2, Flame, MessageCircle, Send, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { crmCountsQ, leadsQ, logActivity, type Lead } from "@/lib/queries";
import { leadsQ, logActivity, type Lead } from "@/lib/queries";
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
import { leadWhatsAppUrl } from "@/lib/presentation-link";
import { btn, Card, PageHeader } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/tarefas")({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(leadsQ);
  },
  head: () => ({
    meta: [
      { title: "Tarefas — SQV Sales Studio" },
      { name: "description", content: "Tarefas diárias RIDER e TELMO: hoje, atrasadas e próximas." },
      { property: "og:title", content: "Tarefas — SQV Sales Studio" },
      { property: "og:description", content: "Tarefas diárias RIDER e TELMO: hoje, atrasadas e próximas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TarefasPage,
});

type TabKey = "hoje" | "atrasadas" | "proximas";

function TarefasPage() {
  const qc = useQueryClient();
  const { data: leads } = useSuspenseQuery(leadsQ);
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

  const allTasks = tasksQ.data ?? [];
  const totalOpenTasks = crmCounts?.tasks_open_total ?? allTasks.length;
  const truncated = allTasks.length >= 1000 || totalOpenTasks > allTasks.length;
  const allTasks = tasksQ.data ?? [];
  const truncated = allTasks.length >= 1000;

  const completeTask = useMutation({
    mutationFn: async ({
      task,
      outcome,
      createNext,
    }: {
      task: LeadTaskRow;
      outcome: "enviado" | "sem_canal" | "respondeu";
      createNext: boolean;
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

      await logActivity(
        task.lead_id,
        "tarefa",
        `[${TRACK_LABEL[task.track]} · ${CHANNEL_LABEL[task.channel]}] Concluída: ${task.title} (${outcome})`,
      );

      let createdNextTitle: string | null = null;
      if (createNext && lead) {
        const next = suggestNextTask(
          { track: task.track, channel: task.channel, step_code: task.step_code },
          { phone: lead.phone, email: lead.email, social: lead.social },
          outcome,
        );
        if (next) {
          const { error: nextErr } = await supabase.from("lead_tasks").insert({
            lead_id: task.lead_id,
            track: next.track,
            channel: next.channel,
            step_code: next.step_code,
            title: next.title,
            assigned_to: next.assigned_to,
            due_at: next.due_at,
          });
          if (!nextErr) {
            createdNextTitle = next.title;
            await logActivity(
              task.lead_id,
              "tarefa",
              `[${TRACK_LABEL[next.track]} · ${CHANNEL_LABEL[next.channel]}] Próximo passo criado: ${next.title} (prazo: ${next.due_at})`,
            );
          }
        }
      }
      return { createdNextTitle };
    },
    onSuccess: async (res, vars) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["lead-tasks-open"] }),
        qc.invalidateQueries({ queryKey: crmCountsQ.queryKey }),
        qc.invalidateQueries({ queryKey: ["lead-tasks", vars.task.lead_id] }),
        qc.invalidateQueries({ queryKey: ["activities", vars.task.lead_id] }),
      ]);

      toast.success(
        res.createdNextTitle
          ? `Tarefa concluída · criada: ${res.createdNextTitle}`
          : "Tarefa concluída e registada no histórico.",
      );
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao concluir tarefa."),
  });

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

  // Contagens por etapa/fase (clicáveis)
  const stepCounts = useMemo(() => {
    const map = new Map<TaskStepCode, number>();
    for (const t of allTasks) {
      if (trackFilter !== "todos" && t.track !== trackFilter) continue;
      map.set(t.step_code, (map.get(t.step_code) ?? 0) + 1);
    }
    return map;
  }, [allTasks, trackFilter]);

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
    return allTasks.filter((t) => {
      const u = taskUrgency(t.status, t.due_at, today);
      if (tab === "atrasadas" && u !== "atrasada") return false;
      if (tab === "hoje" && u !== "hoje") return false;
      if (tab === "proximas" && (u === "atrasada" || u === "hoje")) return false;
      if (trackFilter !== "todos" && t.track !== trackFilter) return false;
      if (stepFilter !== "todas" && t.step_code !== stepFilter) return false;
      if (urgencyFilter !== "todas" && u !== urgencyFilter) return false;
      return true;
    });
  }, [allTasks, tab, trackFilter, stepFilter, urgencyFilter, today]);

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
            const waUrl = lead?.phone
              ? leadWhatsAppUrl(
                  lead.phone,
                  `Olá! Sobre a proposta SQV para ${lead.restaurant || "o vosso restaurante"}.`,
                )
              : undefined;

            return (
              <div
                key={t.id}
                className={cn(
                  "flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5",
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

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      to="/leads/$leadId"
                      params={{ leadId: t.lead_id }}
                      className="truncate text-sm font-semibold hover:text-primary"
                    >
                      {lead?.restaurant || "Lead"}
                    </Link>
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
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{t.title}</p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1">
                  {waUrl && (
                    <Button asChild variant="ghost" size="icon" className="h-7 w-7" title="Abrir WhatsApp">
                      <a href={waUrl} target="_blank" rel="noreferrer" aria-label="WhatsApp">
                        <MessageCircle className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  )}
                  <button
                    type="button"
                    disabled={completeTask.isPending}
                    onClick={() => completeTask.mutate({ task: t, outcome: "enviado", createNext: true })}
                    className={`${btn.ghost} px-2 py-1 text-[11px] gap-1`}
                    title="Concluir e sugerir próximo passo"
                  >
                    <Send className="h-3 w-3" /> Feito
                  </button>
                  <button
                    type="button"
                    disabled={completeTask.isPending}
                    onClick={() => completeTask.mutate({ task: t, outcome: "respondeu", createNext: false })}
                    className={`${btn.ghost} px-2 py-1 text-[11px] gap-1`}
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
    <div className="mx-auto max-w-6xl pb-16 space-y-4">
      <PageHeader
        title="Tarefas"
        sub={`${totalOpenTasks} aberta(s) · RIDER ${trackCounts.rider} · TELMO ${trackCounts.telmo} · Geral ${trackCounts.geral}`}
      />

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
              { key: "atrasadas", label: "Atrasadas", count: counts.atrasadas, tone: "text-destructive" },
              { key: "hoje", label: "Hoje", count: counts.hoje, tone: "text-warning" },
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
          <span className="text-muted-foreground mr-1">Percurso:</span>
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
      <Card className="p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-muted-foreground mr-1">Fases:</span>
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
