import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Plus, Send, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { logActivity, type Lead } from "@/lib/queries";
import {
  addBusinessAdjustedDays,
  CHANNEL_LABEL,
  isTaskOverdue,
  STATUS_LABEL,
  STEP_LABEL,
  suggestNextTask,
  TRACK_LABEL,
  TRACK_OWNERS,
  type TaskChannel,
  type TaskStatus,
  type TaskStepCode,
  type TaskTrack,
} from "@/lib/lead-tasks";
import { btn, Card, inputCls } from "@/components/kit";
import { cn } from "@/lib/utils";

type TaskRow = {
  id: string;
  lead_id: string;
  track: TaskTrack;
  channel: TaskChannel;
  step_code: TaskStepCode;
  title: string;
  status: TaskStatus;
  assigned_to: string | null;
  due_at: string | null;
  outcome: string | null;
  notes: string | null;
  completed_at: string | null;
  created_at: string;
};

export function LeadTasksSection({ lead }: { lead: Lead }) {
  const qc = useQueryClient();
  const hasPhone = Boolean(lead.phone?.trim());
  const today = addBusinessAdjustedDays(new Date(), 0);

  const [newTrack, setNewTrack] = useState<TaskTrack>("rider");
  const [newChannel, setNewChannel] = useState<TaskChannel>("email");
  const [newStep, setNewStep] = useState<TaskStepCode>("fase1");
  const [newDue, setNewDue] = useState<string>(today);
  const [newTitle, setNewTitle] = useState("");
  const [showForm, setShowForm] = useState(false);

  const tasksQ = useQuery({
    queryKey: ["lead-tasks", lead.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("lead_tasks")
        .select("*")
        .eq("lead_id", lead.id)
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as TaskRow[];
    },
  });

  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["lead-tasks", lead.id] }),
      qc.invalidateQueries({ queryKey: ["activities", lead.id] }),
    ]);
  };

  const createTask = useMutation({
    mutationFn: async (input: {
      track: TaskTrack;
      channel: TaskChannel;
      step_code: TaskStepCode;
      title: string;
      assigned_to: string | null;
      due_at: string;
    }) => {
      if (input.step_code === "fase1" && !hasPhone) {
        throw new Error("Sem telefone válido: não entra na Fase 1 RIDER.");
      }
      const { error } = await supabase.from("lead_tasks").insert({
        lead_id: lead.id,
        track: input.track,
        channel: input.channel,
        step_code: input.step_code,
        title: input.title,
        assigned_to: input.assigned_to,
        due_at: input.due_at,
      });
      if (error) throw new Error(error.message);
      await logActivity(
        lead.id,
        "tarefa",
        `[${TRACK_LABEL[input.track]} · ${CHANNEL_LABEL[input.channel]}] Criada: ${input.title} (prazo: ${input.due_at})`,
      );
    },
    onSuccess: async () => {
      await invalidate();
      setNewTitle("");
      setShowForm(false);
      toast.success("Tarefa criada.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao criar tarefa."),
  });

  const completeTask = useMutation({
    mutationFn: async ({
      task,
      outcome,
      createNext,
    }: {
      task: TaskRow;
      outcome: "enviado" | "sem_canal" | "respondeu";
      createNext: boolean;
    }) => {
      const { error } = await supabase
        .from("lead_tasks")
        .update({
          status: "concluida",
          outcome,
          completed_at: new Date().toISOString(),
        })
        .eq("id", task.id);
      if (error) throw new Error(error.message);

      const outcomeText =
        outcome === "respondeu" ? "Lead respondeu" : outcome === "sem_canal" ? "Sem canal" : "Executado / enviado";
      await logActivity(
        lead.id,
        "tarefa",
        `[${TRACK_LABEL[task.track]} · ${CHANNEL_LABEL[task.channel]}] Concluída: ${task.title} — ${outcomeText}`,
      );

      if (createNext) {
        const next = suggestNextTask(task, lead, outcome);
        if (next) {
          const { error: nextErr } = await supabase.from("lead_tasks").insert({
            lead_id: lead.id,
            track: next.track,
            channel: next.channel,
            step_code: next.step_code,
            title: next.title,
            assigned_to: next.assigned_to,
            due_at: next.due_at,
          });
          // Ignora duplicado caso já exista tarefa aberta no mesmo percurso/etapa
          if (nextErr && nextErr.code !== "23505") throw new Error(nextErr.message);
          if (!nextErr) {
            await logActivity(
              lead.id,
              "tarefa",
              `[${TRACK_LABEL[next.track]} · ${CHANNEL_LABEL[next.channel]}] Próximo passo criado: ${next.title} (prazo: ${next.due_at})`,
            );
          }
        }
      }
    },
    onSuccess: async () => {
      await invalidate();
      toast.success("Tarefa concluída.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao concluir tarefa."),
  });

  const tasks = tasksQ.data ?? [];
  const byTrack = (track: TaskTrack) => tasks.filter((t) => t.track === track);

  const renderTrackColumn = (track: TaskTrack, subtitle: string) => {
    const items = byTrack(track);
    const open = items.filter((t) => t.status !== "concluida" && t.status !== "cancelada");
    const done = items.filter((t) => t.status === "concluida");

    return (
      <div className="rounded-xl border border-border bg-card/50 p-3 space-y-2.5">
        <div className="flex items-center justify-between border-b border-border pb-2">
          <div>
            <p className="text-sm font-semibold">{TRACK_LABEL[track]}</p>
            <p className="text-[11px] text-muted-foreground">{subtitle}</p>
          </div>
          <span className="text-xs font-medium text-muted-foreground">{open.length} aberta(s)</span>
        </div>

        {open.length === 0 ? (
          <p className="text-xs text-muted-foreground py-2">Sem tarefas pendentes neste percurso.</p>
        ) : (
          <div className="space-y-2">
            {open.map((t) => {
              const overdue = isTaskOverdue(t.status, t.due_at, today);
              return (
                <div
                  key={t.id}
                  className={cn(
                    "rounded-lg border p-2.5 text-xs space-y-2",
                    overdue ? "border-destructive/50 bg-destructive/5" : "border-border bg-background",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">{t.title}</p>
                      <p className="text-muted-foreground">
                        {CHANNEL_LABEL[t.channel]} · {STEP_LABEL[t.step_code]} · {STATUS_LABEL[t.status]}
                      </p>
                    </div>
                    {t.due_at && (
                      <span
                        className={cn(
                          "shrink-0 flex items-center gap-1 rounded px-1.5 py-0.5 font-medium",
                          overdue ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {overdue && <AlertTriangle className="h-3 w-3" />}
                        {t.due_at}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={completeTask.isPending}
                      onClick={() => completeTask.mutate({ task: t, outcome: "enviado", createNext: true })}
                      className={`${btn.primary} text-[11px] px-2 py-1 gap-1`}
                    >
                      <Send className="h-3 w-3" /> Feito → próximo passo
                    </button>
                    <button
                      type="button"
                      disabled={completeTask.isPending}
                      onClick={() => completeTask.mutate({ task: t, outcome: "respondeu", createNext: false })}
                      className={`${btn.ghost} text-[11px] px-2 py-1 gap-1`}
                    >
                      <CheckCircle2 className="h-3 w-3" /> Respondeu
                    </button>
                    <button
                      type="button"
                      disabled={completeTask.isPending}
                      onClick={() => completeTask.mutate({ task: t, outcome: "sem_canal", createNext: true })}
                      className={`${btn.ghost} text-[11px] px-2 py-1`}
                    >
                      Sem canal
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {done.length > 0 && (
          <details className="pt-1">
            <summary className="cursor-pointer text-[11px] text-muted-foreground">
              {done.length} concluída(s)
            </summary>
            <ul className="mt-1.5 space-y-1 text-[11px] text-muted-foreground">
              {done.slice(0, 5).map((d) => (
                <li key={d.id} className="flex justify-between gap-2">
                  <span className="truncate">{d.title}</span>
                  <span className="shrink-0">{d.outcome ?? "concluída"}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    );
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <UserRound className="h-4 w-4 text-primary" />
          <h2 className="font-semibold">Percursos & Tarefas (RIDER / TELMO)</h2>
        </div>
        <button type="button" onClick={() => setShowForm((v) => !v)} className={`${btn.ghost} text-xs gap-1`}>
          <Plus className="h-3.5 w-3.5" /> Nova tarefa
        </button>
      </div>

      {!hasPhone && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
          Sem telefone válido: esta lead não pode entrar na Fase 1 RIDER até ter número.
        </p>
      )}

      {showForm && (
        <div className="grid gap-2 rounded-lg border border-border bg-muted/40 p-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            className={inputCls}
            value={newTrack}
            onChange={(e) => {
              const t = e.target.value as TaskTrack;
              setNewTrack(t);
              if (t === "telmo") setNewChannel("whatsapp");
              if (t === "rider" && newChannel === "whatsapp") setNewChannel("email");
            }}
          >
            <option value="rider">RIDER (Email / DM)</option>
            <option value="telmo">TELMO (WhatsApp)</option>
            <option value="geral">Geral / Decisão</option>
          </select>

          <select className={inputCls} value={newChannel} onChange={(e) => setNewChannel(e.target.value as TaskChannel)}>
            <option value="email">Email</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="instagram">Instagram / DM</option>
            <option value="chamada">Chamada</option>
            <option value="interno">Interno</option>
          </select>

          <select className={inputCls} value={newStep} onChange={(e) => setNewStep(e.target.value as TaskStepCode)}>
            {(Object.keys(STEP_LABEL) as TaskStepCode[]).map((code) => (
              <option key={code} value={code}>
                {STEP_LABEL[code]}
              </option>
            ))}
          </select>

          <input type="date" className={inputCls} value={newDue} onChange={(e) => setNewDue(e.target.value)} />

          <button
            type="button"
            disabled={createTask.isPending}
            onClick={() =>
              createTask.mutate({
                track: newTrack,
                channel: newChannel,
                step_code: newStep,
                title: newTitle.trim() || STEP_LABEL[newStep],
                assigned_to: newTrack === "telmo" ? TRACK_OWNERS.telmo : newTrack === "rider" ? TRACK_OWNERS.rider : TRACK_OWNERS.telmo,
                due_at: newDue,
              })
            }
            className={`${btn.primary} text-xs`}
          >
            {createTask.isPending ? "A criar…" : "Adicionar"}
          </button>

          <input
            type="text"
            className={`${inputCls} sm:col-span-2 lg:col-span-5 text-xs`}
            placeholder="Título opcional (se vazio usa o nome da etapa)"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
        </div>
      )}

      {tasksQ.isLoading ? (
        <p className="text-xs text-muted-foreground">A carregar tarefas…</p>
      ) : tasksQ.isError ? (
        <p className="text-xs text-destructive">Erro ao carregar tarefas desta lead.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {renderTrackColumn("rider", "Pré-qualificação, Email e Instagram/DM")}
          {renderTrackColumn("telmo", "WhatsApp e follow-ups próprios")}
        </div>
      )}

      {byTrack("geral").length > 0 && renderTrackColumn("geral", "Decisão / tarefas gerais")}
    </Card>
  );
}
