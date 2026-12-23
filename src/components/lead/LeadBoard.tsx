import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Flame,
  GripVertical,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Presentation,
  TriangleAlert,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { LEAD_STATUSES, statusLabel } from "@/lib/sqv";
import { daysInStage, isHot, isStalled, stageOf, statusForDrop, STAGES } from "@/lib/pipeline";
import { proposalMeeting } from "@/lib/meeting-edit";
import { leadWhatsAppUrl } from "@/lib/presentation-link";
import { computeSalesIntel } from "@/lib/sales-intel";
import {
  highestUrgency,
  STEP_LABEL,
  URGENCY_BADGE,
  URGENCY_BORDER,
  URGENCY_LABEL,
  type LeadTaskRow,
} from "@/lib/lead-tasks";
import type { Lead, Meeting } from "@/lib/queries";

type Signal = { lead_id: string; last_at: string | null; reactivated_at: string | null };
type Props = {
  leads: Lead[];
  meetings: Meeting[];
  signals: Signal[];
  tasksByLead?: Map<string, LeadTaskRow[]>;
  pendingId: string | null;
  onMove: (lead: Lead, status: string) => void;
};

interface LeadCardProps {
  lead: Lead;
  meeting: Meeting | null | undefined;
  hot?: boolean;
  tasks?: LeadTaskRow[];
  onMove: (lead: Lead, status: string) => void;
  pending?: boolean;
}

export function LeadCard({ lead, meeting, hot, tasks, onMove, pending }: LeadCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id, disabled: pending ?? false });
  const name = lead.restaurant || "Sem nome";
  const since = lead.stage_changed_at || lead.updated_at;
  const stalled = isStalled(lead.status, since);
  const urgency = tasks && tasks.length > 0 ? highestUrgency(tasks) : "normal";

  // Número limpo para ligação telefónica direta
  const digits = (lead.phone ?? "").replace(/\D/g, "");
  const telHref = digits ? `tel:+${digits.startsWith("351") ? digits : "351" + digits}` : undefined;

  // WhatsApp com guião de abordagem inteligente (se existir proposta) ou mensagem padrão
  const intel = meeting ? computeSalesIntel(lead, meeting) : null;
  const waUrl =
    intel?.scripts[0]?.waUrl ??
    (lead.phone
      ? leadWhatsAppUrl(lead.phone, `Olá! Gostaria de falar consigo sobre a proposta SQV para ${name}.`)
      : undefined);

  return (
    <article
      ref={setNodeRef}
      aria-label={`Lead ${name}`}
      aria-busy={pending}
      className={cn(
        "min-w-0 rounded-lg border border-border bg-card p-2.5",
        tasks && tasks.length > 0 && URGENCY_BORDER[urgency],
        isDragging && "opacity-30",
        pending && "opacity-60",
      )}
    >
      <div className="flex items-start gap-2">
        <Link
          to="/leads/$leadId"
          params={{ leadId: lead.id }}
          className="min-w-0 flex-1 break-words text-sm font-semibold leading-snug hover:text-primary"
        >
          {name}
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 shrink-0 touch-none cursor-grab"
          aria-label={`Arrastar ${name}`}
          title="Arrastar lead"
          {...attributes}
          {...listeners}
        >
          <GripVertical />
        </Button>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {lead.recommended_plan && (
          <span className="rounded bg-primary/15 px-1.5 py-0.5 text-xs font-semibold text-primary">
            {lead.recommended_plan}
          </span>
        )}
        {(lead.num_locations ?? 1) > 1 && (
          <span className="text-xs text-muted-foreground">{lead.num_locations} restaurantes</span>
        )}
        {hot && (
          <Flame className="h-4 w-4 text-warning" aria-label="Lead quente">
            <title>Abriu ou reativou nas últimas 48 horas</title>
          </Flame>
        )}
      </div>

      {tasks && tasks.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          <span className={cn("rounded border px-1.5 py-0.5 text-[10px] font-medium", URGENCY_BADGE[urgency])}>
            {URGENCY_LABEL[urgency]} · {tasks.length}
          </span>
          {tasks.slice(0, 2).map((t) => (
            <span key={t.id} className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {t.track === "rider" ? "R" : t.track === "telmo" ? "T" : "G"} · {STEP_LABEL[t.step_code]}
            </span>
          ))}
        </div>
      )}

      <div className="mt-2 space-y-1 text-xs text-muted-foreground">
        <p className="flex items-start gap-1.5">
          <User className="h-3.5 w-3.5 shrink-0" />
          <span className="break-words">{lead.contact_name || "Sem contacto"}</span>
        </p>
        {lead.location && (
          <p className="flex items-start gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="break-words">{lead.location}</span>
          </p>
        )}
        <p className={cn("flex items-center gap-1.5", stalled && "text-warning")}>
          {stalled && <TriangleAlert className="h-3.5 w-3.5" />}Há {daysInStage(since)} dias nesta etapa
        </p>
        {stageOf(lead.status) === "reuniao" && <p>{statusLabel(lead.status)}</p>}
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-border pt-1.5">
        {waUrl ? (
          <Button asChild variant="ghost" size="icon">
            <a href={waUrl} target="_blank" rel="noreferrer" aria-label={`WhatsApp de ${name}`} title="WhatsApp">
              <MessageCircle />
            </a>
          </Button>
        ) : (
          <Button variant="ghost" size="icon" disabled title="Sem telefone válido" aria-label="WhatsApp indisponível">
            <MessageCircle />
          </Button>
        )}

        {telHref ? (
          <Button asChild variant="ghost" size="icon">
            <a href={telHref} aria-label={`Ligar a ${name}`} title="Ligar">
              <Phone />
            </a>
          </Button>
        ) : (
          <Button variant="ghost" size="icon" disabled title="Sem telefone válido" aria-label="Chamada indisponível">
            <Phone />
          </Button>
        )}

        {meeting ? (
          <Button asChild variant="ghost" size="icon">
            <Link
              to="/reuniao/$meetingId"
              params={{ meetingId: meeting.id }}
              aria-label={`Ver proposta de ${name}`}
              title="Ver proposta"
            >
              <Presentation />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="ghost" size="icon">
            <Link
              to="/preparar/$leadId"
              params={{ leadId: lead.id }}
              search={{ step: 4 }}
              aria-label={`Preparar proposta de ${name}`}
              title="Preparar apresentação"
            >
              <Presentation />
            </Link>
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              disabled={pending}
              aria-label={`Mover ${name} para outra etapa`}
              title="Mover para…"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Mover para…</DropdownMenuLabel>
            {LEAD_STATUSES.map((status) => (
              <DropdownMenuItem
                key={status.id}
                disabled={status.id === lead.status}
                onSelect={() => onMove(lead, status.id)}
              >
                {status.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
}

function DropArea({ id, children, className }: { id: string; children: React.ReactNode; className?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "min-h-32 rounded-lg border border-transparent p-1",
        isOver && "border-primary bg-primary/10",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function LeadBoard({ leads, meetings, signals, tasksByLead, pendingId, onMove }: Props) {
  const [closedOpen, setClosedOpen] = useState(false);
  const [outcome, setOutcome] = useState("confirmada");
  const [dragId, setDragId] = useState<string | null>(null);
  const [collapsedStages, setCollapsedStages] = useState<Set<string>>(new Set());

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const toggleStage = (stageId: string) =>
    setCollapsedStages((prev) => {
      const next = new Set(prev);
      if (next.has(stageId)) next.delete(stageId);
      else next.add(stageId);
      return next;
    });

  const end = ({ active, over }: DragEndEvent) => {
    setDragId(null);
    const lead = leads.find((l) => l.id === active.id);
    if (!lead || !over) return;
    const target = String(over.id);
    const status = statusForDrop(target, lead.status);
    if (status !== lead.status) onMove(lead, status);
  };

  const tile = (lead: Lead) => {
    const e = signals.find((s) => s.lead_id === lead.id);
    return (
      <LeadCard
        key={lead.id}
        lead={lead}
        meeting={proposalMeeting(meetings.filter((m) => m.lead_id === lead.id))}
        hot={isHot(e ? { lastAt: e.last_at, reactivatedAt: e.reactivated_at } : null)}
        tasks={tasksByLead?.get(lead.id) ?? []}
        pending={pendingId !== null}
        onMove={onMove}
      />
    );
  };

  const closed = leads.filter((l) => stageOf(l.status) === "concluidas");

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={(args) => (args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args))}
      onDragStart={({ active }) => setDragId(String(active.id))}
      onDragCancel={() => setDragId(null)}
      onDragEnd={end}
    >
      <div className="overflow-x-auto pb-4" role="region" aria-label="Quadro das leads" tabIndex={0}>
        <div
          className={cn(
            "grid min-w-[940px] items-start gap-3",
            closedOpen ? "grid-cols-[repeat(5,minmax(210px,1fr))]" : "grid-cols-[repeat(4,minmax(210px,1fr))_56px]",
          )}
        >
          {STAGES.filter((s) => s.id !== "concluidas").map((stage) => {
            const rows = leads.filter((l) => stageOf(l.status) === stage.id);
            const isCollapsed = collapsedStages.has(stage.id);
            return (
              <section key={stage.id} aria-label={stage.label} className="min-w-0">
                <header className="mb-2 flex min-h-11 items-center justify-between gap-2 border-b border-border px-1 pb-2">
                  <button
                    type="button"
                    onClick={() => toggleStage(stage.id)}
                    aria-expanded={!isCollapsed}
                    className="flex min-w-0 items-center gap-1 text-left text-xs font-semibold hover:text-primary"
                  >
                    {isCollapsed ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">{stage.label}</span>
                  </button>
                  <span className="text-xs font-medium text-muted-foreground">{rows.length}</span>
                </header>
                {!isCollapsed && (
                  <DropArea id={stage.id} className="space-y-2">
                    {rows.map(tile)}
                    {rows.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">Sem leads</p>}
                  </DropArea>
                )}
              </section>
            );
          })}

          <section aria-label="Concluídas" className="min-w-0">
            <Button
              variant="ghost"
              className={cn("mb-2 h-11 w-full justify-between gap-1 border-b border-border", !closedOpen && "px-1")}
              onClick={() => setClosedOpen(!closedOpen)}
              aria-expanded={closedOpen}
              aria-label={closedOpen ? "Recolher concluídas" : `Expandir concluídas (${closed.length})`}
              title="Concluídas"
            >
              {closedOpen ? (
                <>
                  <span>Concluídas · {closed.length}</span>
                  <ChevronRight />
                </>
              ) : (
                <>
                  <ChevronLeft />
                  <span>{closed.length}</span>
                </>
              )}
            </Button>
            {!closedOpen && (
              <p className="mx-auto text-center text-xs text-muted-foreground [writing-mode:vertical-rl]">Concluídas</p>
            )}
            {closedOpen && (
              <>
                <div className="mb-2 grid grid-cols-2 gap-1">
                  {[
                    { id: "confirmada", label: "Confirmada" },
                    { id: "nao_avancou", label: "Não avançou" },
                  ].map((o) => (
                    <DropArea key={o.id} id={`outcome-tab:${o.id}`} className="min-h-0 p-0">
                      <Button
                        className="w-full px-1"
                        size="sm"
                        variant={outcome === o.id ? "secondary" : "ghost"}
                        aria-pressed={outcome === o.id}
                        onClick={() => setOutcome(o.id)}
                      >
                        {o.label} · {closed.filter((l) => l.status === o.id).length}
                      </Button>
                    </DropArea>
                  ))}
                </div>
                <DropArea id={`outcome:${outcome}`} className="space-y-2">
                  {closed.filter((l) => l.status === outcome).map(tile)}
                  {!closed.some((l) => l.status === outcome) && (
                    <p className="py-6 text-center text-xs text-muted-foreground">Sem leads</p>
                  )}
                </DropArea>
              </>
            )}
          </section>
        </div>
      </div>

      <DragOverlay>
        {dragId && (
          <div className="max-w-64 rounded-lg border border-primary bg-card p-4 font-semibold shadow-lg">
            {leads.find((l) => l.id === dragId)?.restaurant || "Lead"}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
