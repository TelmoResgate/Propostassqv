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
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Flame,
  GripVertical,
  Instagram,
  Link2,
  Mail,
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
import { LEAD_STATUSES, normalizeCalc, statusLabel, type Calc } from "@/lib/sqv";
import { daysInStage, isHot, isStalled, stageOf, statusForDrop, STAGES } from "@/lib/pipeline";
import { proposalMeeting } from "@/lib/meeting-edit";
import { leadWhatsAppUrl, linkStatus, publicProposalUrl } from "@/lib/presentation-link";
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

function socialHref(raw: string | null | undefined): string | null {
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
  if (/^(www\.)?(instagram\.com|facebook\.com|fb\.com|tiktok\.com|linkedin\.com)\//i.test(val)) {
    try {
      const url = new URL(`https://${val.replace(/^\/+/, "")}`);
      url.searchParams.delete("igsh");
      url.searchParams.delete("igshid");
      return url.toString();
    } catch {
      return `https://${val.replace(/^\/+/, "")}`;
    }
  }
  const bare = val.replace(/[^a-zA-Z0-9._]/g, "");
  return bare ? `https://instagram.com/${bare}` : null;
}

function daysToExpiry(expires: string | null | undefined): number | null {
  if (!expires) return null;
  const ms = Date.parse(expires);
  if (!Number.isFinite(ms)) return null;
  return Math.ceil((ms - Date.now()) / 86_400_000);
}

export function LeadCard({ lead, meeting, hot, tasks, onMove, pending }: LeadCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id, disabled: pending ?? false });
  const [copied, setCopied] = useState<"link" | "msg" | null>(null);

  const name = lead.restaurant || "Sem nome";
  const since = lead.stage_changed_at || lead.updated_at;
  const stalled = isStalled(lead.status, since);
  const days = daysInStage(since);
  const urgency = tasks && tasks.length > 0 ? highestUrgency(tasks) : "normal";

  // Estado por canal
  const hasEmail = Boolean(lead.email?.trim());
  const waCheck = leadWhatsAppUrl(lead.phone);
  const hasWa = Boolean(waCheck);
  const igUrl = socialHref(lead.social);
  const hasDm = Boolean(igUrl);

  // Estado da proposta / bloqueio de link (mesmas regras do SalesIntelCard)
  const missingProposal = !meeting?.public_token;
  const expiryInfo = meeting ? linkStatus(meeting.token_expires_at) : null;
  const linkExpired = Boolean(expiryInfo?.expired);
  const unconfirmed =
    Boolean(meeting?.selected_plan) &&
    !normalizeCalc((meeting?.calc ?? undefined) as Partial<Calc> | undefined).structureConfirmed;
  const linkBlocked = missingProposal || linkExpired || unconfirmed;
  const blockReason = missingProposal
    ? "Ainda não existe proposta ativa — prepara a apresentação antes de partilhar o link."
    : linkExpired
      ? "Link expirado — reativa a proposta antes de copiar ou enviar o link."
      : "Orçamento por confirmar — confirma o orçamento antes de partilhar o link.";

  const daysLeft = meeting ? daysToExpiry(meeting.token_expires_at) : null;
  const proposalUrl =
    !missingProposal && meeting?.public_token ? publicProposalUrl(meeting.public_token, lead.restaurant) : null;

  // Número limpo para ligação telefónica direta
  const digits = (lead.phone ?? "").replace(/\D/g, "");
  const telHref = digits ? `tel:+${digits.startsWith("351") ? digits : "351" + digits}` : undefined;

  // Mensagem e link do WhatsApp (nunca inclui link se linkBlocked)
  const intel = meeting ? computeSalesIntel(lead, meeting) : null;
  const firstScript = intel?.scripts[0];
  const safePart = firstScript?.parts?.find((p) => !p.includesLink);
  const fallbackMsg = `Olá! Gostaria de falar consigo sobre a proposta SQV para ${name}.`;
  const waText = !linkBlocked
    ? (firstScript?.text ?? fallbackMsg)
    : (safePart?.text ?? (firstScript && !firstScript.includesLink ? firstScript.text : fallbackMsg));
  const waUrl = hasWa ? (leadWhatsAppUrl(lead.phone, waText) ?? undefined) : undefined;

  const handleCopy = (kind: "link" | "msg", text: string) => {
    if (kind === "link" && linkBlocked) {
      toast.error(blockReason);
      return;
    }
    if (!navigator.clipboard?.writeText) {
      toast.error("Não foi possível copiar neste navegador.");
      return;
    }
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(kind);
        toast.success(
          kind === "link"
            ? "Link da proposta copiado!"
            : linkBlocked
              ? "Mensagem sem link copiada!"
              : "Mensagem copiada!",
        );
        setTimeout(() => setCopied((prev) => (prev === kind ? null : prev)), 1600);
      })
      .catch(() => {
        toast.error("Não foi possível copiar para a área de transferência.");
      });
  };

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

      {/* Plano, multi-loja e quente */}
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

      {/* Selo de expiração / confirmação da proposta */}
      {!missingProposal && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {linkExpired ? (
            <span
              className="inline-flex items-center gap-1 rounded border border-destructive/40 bg-destructive/15 px-1.5 py-0.5 text-[10px] font-medium text-destructive"
              title={expiryInfo?.label}
            >
              <Clock className="h-2.5 w-2.5" />
              Link expirado
            </span>
          ) : unconfirmed ? (
            <span
              className="inline-flex items-center gap-1 rounded border border-warning/40 bg-warning/15 px-1.5 py-0.5 text-[10px] font-medium text-warning"
              title="Orçamento por confirmar antes de enviar o link"
            >
              <TriangleAlert className="h-2.5 w-2.5" />
              Orç. p/ confirmar
            </span>
          ) : daysLeft !== null && daysLeft <= 3 ? (
            <span
              className="inline-flex items-center gap-1 rounded border border-warning/40 bg-warning/15 px-1.5 py-0.5 text-[10px] font-medium text-warning"
              title={expiryInfo?.label}
            >
              <Clock className="h-2.5 w-2.5" />
              {daysLeft <= 0 ? "Expira hoje" : `Expira em ${daysLeft}d`}
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
              title={expiryInfo?.label}
            >
              <Link2 className="h-2.5 w-2.5" />
              Ativa
            </span>
          )}
        </div>
      )}

      {/* Estado por canal */}
      <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
        <span
          className={cn(
            "inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5",
            hasEmail
              ? "border-border bg-muted/60 text-foreground"
              : "border-destructive/30 bg-destructive/10 text-destructive",
          )}
          title={hasEmail ? (lead.email ?? "Email disponível") : "Sem email"}
        >
          <Mail className="h-2.5 w-2.5" />
          {hasEmail ? "✓" : "✗"}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5",
            hasWa
              ? "border-border bg-muted/60 text-foreground"
              : "border-destructive/30 bg-destructive/10 text-destructive",
          )}
          title={hasWa ? (lead.phone ?? "WhatsApp disponível") : "Sem número válido"}
        >
          <MessageCircle className="h-2.5 w-2.5" />
          {hasWa ? "✓" : "✗"}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5",
            hasDm ? "border-border bg-muted/60 text-foreground" : "border-border bg-muted/30 text-muted-foreground",
          )}
          title={hasDm ? (lead.social ?? "Instagram / DM disponível") : "Sem rede social"}
        >
          <Instagram className="h-2.5 w-2.5" />
          {hasDm ? "✓" : "✗"}
        </span>
      </div>

      {/* Tarefas abertas */}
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
          {stalled && <TriangleAlert className="h-3.5 w-3.5 shrink-0" />}
          <span>
            Há {days} {days === 1 ? "dia" : "dias"} nesta etapa
          </span>
        </p>
        {stageOf(lead.status) === "reuniao" && <p>{statusLabel(lead.status)}</p>}
      </div>

      {/* Ações rápidas */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-0.5 border-t border-border pt-1.5">
        {waUrl ? (
          <Button asChild variant="ghost" size="icon" className="h-7 w-7">
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`WhatsApp de ${name}`}
              title={linkBlocked ? "Abrir WhatsApp (mensagem sem link)" : "Abrir WhatsApp"}
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </a>
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            disabled
            title="Sem telefone válido"
            aria-label="WhatsApp indisponível"
          >
            <MessageCircle className="h-3.5 w-3.5" />
          </Button>
        )}

        {telHref ? (
          <Button asChild variant="ghost" size="icon" className="h-7 w-7">
            <a href={telHref} aria-label={`Ligar a ${name}`} title="Ligar">
              <Phone className="h-3.5 w-3.5" />
            </a>
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            disabled
            title="Sem telefone válido"
            aria-label="Chamada indisponível"
          >
            <Phone className="h-3.5 w-3.5" />
          </Button>
        )}

        {igUrl ? (
          <Button asChild variant="ghost" size="icon" className="h-7 w-7">
            <a
              href={igUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`Instagram de ${name}`}
              title="Abrir Instagram / rede social"
            >
              <Instagram className="h-3.5 w-3.5" />
            </a>
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            disabled
            title="Sem rede social"
            aria-label="Instagram indisponível"
          >
            <Instagram className="h-3.5 w-3.5" />
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          disabled={linkBlocked || !proposalUrl}
          aria-label={`Copiar link da proposta de ${name}`}
          title={linkBlocked ? blockReason : "Copiar link da proposta"}
          onClick={() => {
            if (proposalUrl) handleCopy("link", proposalUrl);
          }}
        >
          {copied === "link" ? <Check className="h-3.5 w-3.5 text-primary" /> : <Link2 className="h-3.5 w-3.5" />}
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={`Copiar mensagem para ${name}`}
          title={linkBlocked ? "Copiar mensagem (sem link)" : "Copiar mensagem"}
          onClick={() => handleCopy("msg", waText)}
        >
          {copied === "msg" ? <Check className="h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
        </Button>

        {meeting ? (
          <Button asChild variant="ghost" size="icon" className="h-7 w-7">
            <Link
              to="/reuniao/$meetingId"
              params={{ meetingId: meeting.id }}
              aria-label={`Ver proposta de ${name}`}
              title="Ver proposta"
            >
              <Presentation className="h-3.5 w-3.5" />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="ghost" size="icon" className="h-7 w-7">
            <Link
              to="/preparar/$leadId"
              params={{ leadId: lead.id }}
              search={{ step: 4 }}
              aria-label={`Preparar proposta de ${name}`}
              title="Preparar apresentação"
            >
              <Presentation className="h-3.5 w-3.5" />
            </Link>
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              disabled={pending}
              aria-label={`Mover ${name} para outra etapa`}
              title="Mover para…"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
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
