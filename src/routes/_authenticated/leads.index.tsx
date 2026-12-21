import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Columns3, List, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { engagementQ, leadsQ, meetingsQ, moveLead, type Lead } from "@/lib/queries";
import { LeadBoard } from "@/components/lead/LeadBoard";
import { Button } from "@/components/ui/button";
import { LEAD_STATUSES, statusLabel } from "@/lib/sqv";
import { Card, inputCls, PageHeader, StatusPill, fmtDate } from "@/components/kit";
import { RESEARCH_KEY, type LeadResearch } from "@/lib/research";

export const Route = createFileRoute("/_authenticated/leads/")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(leadsQ),
      context.queryClient.ensureQueryData(meetingsQ),
      context.queryClient.ensureQueryData(engagementQ),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Leads — SQV Sales Studio" },
      { name: "description", content: "Lista e acompanhamento das leads comerciais do SQV." },
      { property: "og:title", content: "Leads — SQV Sales Studio" },
      { property: "og:description", content: "Lista e acompanhamento das leads comerciais do SQV." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Leads,
});

type AuditFilter = "no_photo" | "no_logo" | "no_email" | "no_phone" | "escalate";

function hasPhoto(lead: Lead): boolean {
  const research = (lead.discovery_answers as Record<string, unknown>)?.[RESEARCH_KEY] as LeadResearch | undefined;
  return Boolean(research?.photo_url?.trim());
}

function hasLogo(lead: Lead): boolean {
  return Boolean(lead.logo_url?.trim());
}

function hasEmail(lead: Lead): boolean {
  return Boolean(lead.email?.trim());
}

function hasPhone(lead: Lead): boolean {
  return Boolean(lead.phone?.trim());
}

function Leads() {
  const { data: leads } = useSuspenseQuery(leadsQ);
  const { data: meetings } = useSuspenseQuery(meetingsQ);
  const { data: signals } = useSuspenseQuery(engagementQ);
  const queryClient = useQueryClient();

  // IDs das leads com pelo menos uma objeção marcada para escalar ao Telmo
  const { data: escalatedIds = [] } = useQuery({
    queryKey: ["leads_escalated"],
    queryFn: async () => {
      const { data, error } = await supabase.from("lead_objections").select("lead_id").eq("escalate_to_telmo", true);
      if (error) throw error;
      return Array.from(new Set((data ?? []).map((d) => d.lead_id as string)));
    },
  });
  const escalated = useMemo(() => new Set(escalatedIds), [escalatedIds]);

  const [view, setView] = useState<"board" | "table">("board");
  useEffect(() => {
    try {
      if (localStorage.getItem("sqv-leads-view") === "table") setView("table");
    } catch {
      /* Storage can be unavailable. */
    }
  }, []);

  const chooseView = (next: "board" | "table") => {
    setView(next);
    try {
      localStorage.setItem("sqv-leads-view", next);
    } catch {
      /* The choice still works for this visit. */
    }
  };

  const change = useMutation({
    mutationFn: ({ lead, status }: { lead: Lead; status: string }) => moveLead(lead.id, status),
    onSuccess: async (_, { lead, status }) => {
      queryClient.setQueryData(leadsQ.queryKey, (old) =>
        old?.map((l) => (l.id === lead.id ? { ...l, status, stage_changed_at: new Date().toISOString() } : l)),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: leadsQ.queryKey }),
        queryClient.invalidateQueries({ queryKey: ["lead", lead.id] }),
        queryClient.invalidateQueries({ queryKey: ["activities", lead.id] }),
      ]);
      toast.success(`Lead movida para ${statusLabel(status)}.`);
    },
    onError: () => {
      toast.error("Não foi possível mover a lead. Tente novamente.");
      void queryClient.invalidateQueries({ queryKey: leadsQ.queryKey });
    },
  });

  const [q, setQ] = useState("");
  const [st, setSt] = useState("");
  const [audit, setAudit] = useState<AuditFilter[]>([]);

  const toggleAudit = (key: AuditFilter) => {
    setAudit((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  // Contagens contextuais de auditoria (respeitam o estado de pipeline selecionado)
  const scopedLeads = useMemo(() => leads.filter((l) => !st || l.status === st), [leads, st]);
  const countNoPhoto = useMemo(() => scopedLeads.filter((l) => !hasPhoto(l)).length, [scopedLeads]);
  const countNoLogo = useMemo(() => scopedLeads.filter((l) => !hasLogo(l)).length, [scopedLeads]);
  const countNoEmail = useMemo(() => scopedLeads.filter((l) => !hasEmail(l)).length, [scopedLeads]);
  const countNoPhone = useMemo(() => scopedLeads.filter((l) => !hasPhone(l)).length, [scopedLeads]);
  const countEscalate = useMemo(() => scopedLeads.filter((l) => escalated.has(l.id)).length, [scopedLeads, escalated]);

  // Filtro cumulativo: pesquisa + estado + chips de auditoria (E)
  const list = leads.filter((l) => {
    if (st && l.status !== st) return false;
    if (q) {
      const match = [l.restaurant, l.contact_name, l.email, l.phone, l.location].join(" ").toLowerCase();
      if (!match.includes(q.toLowerCase())) return false;
    }
    if (audit.includes("no_photo") && hasPhoto(l)) return false;
    if (audit.includes("no_logo") && hasLogo(l)) return false;
    if (audit.includes("no_email") && hasEmail(l)) return false;
    if (audit.includes("no_phone") && hasPhone(l)) return false;
    if (audit.includes("escalate") && !escalated.has(l.id)) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Leads"
        sub={`${leads.length} leads registadas`}
        actions={
          <div className="flex gap-1">
            <Button
              variant={view === "board" ? "secondary" : "ghost"}
              onClick={() => chooseView("board")}
              aria-pressed={view === "board"}
            >
              <Columns3 />
              Quadro
            </Button>
            <Button
              variant={view === "table" ? "secondary" : "ghost"}
              onClick={() => chooseView("table")}
              aria-pressed={view === "table"}
            >
              <List />
              Tabela
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Atualizar leads"
              aria-label="Atualizar leads"
              onClick={() => {
                void queryClient.invalidateQueries({ queryKey: leadsQ.queryKey });
                void queryClient.invalidateQueries({ queryKey: engagementQ.queryKey });
                void queryClient.invalidateQueries({ queryKey: meetingsQ.queryKey });
                void queryClient.invalidateQueries({ queryKey: ["leads_escalated"] });
              }}
            >
              <RefreshCw />
            </Button>
          </div>
        }
      />

      <div className="mb-3 flex flex-wrap gap-3">
        <input
          className={`${inputCls} min-w-0 flex-1 basis-64`}
          aria-label="Pesquisar leads"
          placeholder="Pesquisar restaurante, contacto, email…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          aria-label="Filtrar por estado"
          className={`${inputCls} sm:max-w-xs`}
          value={st}
          onChange={(e) => setSt(e.target.value)}
        >
          <option value="">Todos os estados</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {/* Chips de Auditoria Rápida */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground mr-1">Auditoria:</span>
        <Button
          type="button"
          variant={audit.includes("escalate") ? "default" : "outline"}
          size="sm"
          className="h-7 text-xs"
          onClick={() => toggleAudit("escalate")}
          aria-pressed={audit.includes("escalate")}
        >
          🔥 A escalar ({countEscalate})
        </Button>
        <Button
          type="button"
          variant={audit.includes("no_photo") ? "default" : "outline"}
          size="sm"
          className="h-7 text-xs"
          onClick={() => toggleAudit("no_photo")}
          aria-pressed={audit.includes("no_photo")}
        >
          Sem foto ({countNoPhoto})
        </Button>
        <Button
          type="button"
          variant={audit.includes("no_logo") ? "default" : "outline"}
          size="sm"
          className="h-7 text-xs"
          onClick={() => toggleAudit("no_logo")}
          aria-pressed={audit.includes("no_logo")}
        >
          Sem logótipo ({countNoLogo})
        </Button>
        <Button
          type="button"
          variant={audit.includes("no_email") ? "default" : "outline"}
          size="sm"
          className="h-7 text-xs"
          onClick={() => toggleAudit("no_email")}
          aria-pressed={audit.includes("no_email")}
        >
          Sem email ({countNoEmail})
        </Button>
        <Button
          type="button"
          variant={audit.includes("no_phone") ? "default" : "outline"}
          size="sm"
          className="h-7 text-xs"
          onClick={() => toggleAudit("no_phone")}
          aria-pressed={audit.includes("no_phone")}
        >
          Sem número ({countNoPhone})
        </Button>

        {audit.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setAudit([])}
          >
            <X className="mr-1 h-3 w-3" /> Limpar filtros
          </Button>
        )}
      </div>

      {view === "board" ? (
        <LeadBoard
          leads={list}
          meetings={meetings}
          signals={signals}
          pendingId={change.isPending ? change.variables.lead.id : null}
          onMove={(lead, status) => {
            if (!change.isPending) change.mutate({ lead, status });
          }}
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-sm [&_th]:px-4 [&_th]:py-4 [&_td]:px-4 [&_td]:py-3">
            <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr className="border-b border-border">
                <th className="p-4">Restaurante</th>
                <th>Contacto</th>
                <th>Localização</th>
                <th>Plano</th>
                <th>Estado</th>
                <th>Atualizado</th>
              </tr>
            </thead>
            <tbody>
              {list.map((l) => (
                <tr key={l.id} className="border-b border-border/60 hover:bg-muted/30">
                  <td className="p-4">
                    <Link to="/leads/$leadId" params={{ leadId: l.id }} className="font-medium hover:text-primary">
                      {l.restaurant || "Sem nome"}
                    </Link>
                    {escalated.has(l.id) && (
                      <span className="ml-2 inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-500">
                        🔥 A escalar
                      </span>
                    )}
                  </td>
                  <td>{l.contact_name}</td>
                  <td>{l.location}</td>
                  <td>{l.recommended_plan}</td>
                  <td>
                    <StatusPill
                      label={statusLabel(l.status)}
                      tone={l.status === "confirmada" ? "primary" : l.status === "nao_avancou" ? "danger" : "default"}
                    />
                  </td>
                  <td className="text-muted-foreground">{fmtDate(l.updated_at)}</td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    Nenhuma lead encontrada com os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
