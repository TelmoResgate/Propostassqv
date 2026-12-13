import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import {
  Phone,
  MessageCircle,
  Presentation,
  MoreHorizontal,
  GripVertical,
  Flame,
  User,
  MapPin,
  TriangleAlert,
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
import { LEAD_STATUSES, isStalled, statusLabel, stageOf, daysInStage } from "@/lib/sqv";
import { leadWhatsAppUrl } from "@/lib/presentation-link";
import { computeSalesIntel } from "@/lib/sales-intel";
import type { Lead, ProposalMeeting } from "@/types";

interface LeadCardProps {
  lead: Lead;
  meeting?: ProposalMeeting;
  hot?: boolean;
  onMove: (lead: Lead, status: string) => void;
  pending?: boolean;
}

export function LeadCard({ lead, meeting, hot, onMove, pending }: LeadCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id });
  const name = lead.restaurant_name;
  const since = lead.stage_changed_at || lead.updated_at;
  const stalled = isStalled(lead.status, since);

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
        "min-w-0 rounded-lg border border-border bg-card p-3",
        isDragging && "opacity-30",
        pending && "opacity-60",
      )}
    >
      <div className="flex items-start gap-2">
        <Link
          to="/leads/$leadId"
          params={{ leadId: lead.id }}
          className="min-w-0 flex-1 break-words font-semibold leading-snug hover:text-primary"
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
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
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
      <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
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
      <div className="mt-3 flex items-center justify-between border-t border-border pt-2">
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

export function LeadBoard({
  leads,
  meetings,
  hotLeadIds,
  onMove,
  pendingLeadId,
}: {
  leads: Lead[];
  meetings?: ProposalMeeting[];
  hotLeadIds: Set<string>;
  onMove: (lead: Lead, status: string) => void;
  pendingLeadId?: string;
}) {
  const meetingsByLead = new Map<string, ProposalMeeting>();
  meetings?.forEach((m) => {
    if (!meetingsByLead.has(m.lead_id)) meetingsByLead.set(m.lead_id, m);
  });

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
      {LEAD_STATUSES.map((status) => {
        const columnLeads = leads.filter((l) => l.status === status.id);
        return (
          <div key={status.id} className="flex flex-col rounded-xl border border-border bg-muted/40 p-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">{status.label}</h3>
              <span className="rounded-full bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {columnLeads.length}
              </span>
            </div>
            <DropArea id={status.id} className="flex flex-1 flex-col gap-2.5">
              {columnLeads.map((lead) => (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  meeting={meetingsByLead.get(lead.id)}
                  hot={hotLeadIds.has(lead.id)}
                  onMove={onMove}
                  pending={pendingLeadId === lead.id}
                />
              ))}
            </DropArea>
          </div>
        );
      })}
    </div>
  );
}
