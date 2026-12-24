import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Columns3, List, RefreshCw, Upload, X } from "lucide-react";
import { CsvLeadImporterModal } from "@/components/lead/CsvLeadImporterModal";
import { supabase } from "@/integrations/supabase/client";
import { crmCountsQ, engagementQ, leadsQ, meetingsQ, moveLead, useMe, type Lead } from "@/lib/queries";
import { engagementQ, leadsQ, meetingsQ, moveLead, useMe, type Lead } from "@/lib/queries";
import { LeadBoard } from "@/components/lead/LeadBoard";
import { Button } from "@/components/ui/button";
import { LEAD_STATUSES, statusLabel } from "@/lib/sqv";
import { Card, inputCls, PageHeader, StatusPill, fmtDate } from "@/components/kit";
import { RESEARCH_KEY, type LeadResearch } from "@/lib/research";
import {
  OPEN_TASK_STATUSES,
  STEP_LABEL,
  STEP_ORDER,
  highestUrgency,
  type LeadTaskRow,
  type TaskStepCode,
  type TaskUrgency,
} from "@/lib/lead-tasks";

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
  const [showCsvImport, setShowCsvImport] = useState(false);
  const queryClient = useQueryClient();

  const me = useMe().data;
  const isAdmin = me?.isAdmin;

  // Filtros principais
  const [q, setQ] = useState("");
  const [st, setSt] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [audit, setAudit] = useState<AuditFilter[]>([]);
  const [stepFilter, setStepFilter] = useState<TaskStepCode | "">("");
  const [urgencyFilter, setUrgencyFilter] = useState<TaskUrgency | "">("");

  // Estado da seleção em lote (modo tabela para Admin)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [targetOwnerId, setTargetOwnerId] = useState<string>("");

  // Carregar consultores ativos para atribuição (apenas para Admin)
  const { data: consultants = [] } = useQuery({
    queryKey: ["consultants_active"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data: profiles } = await supabase.from("profiles").select("id, full_name, email").order("full_name");
      const { data: roles } = await supabase.from("user_roles").select("user_id, role");
      const validRoles = new Set(["admin", "consultor"]);
      const activeIds = new Set((roles ?? []).filter((r) => validRoles.has(r.role)).map((r) => r.user_id));
      return (profiles ?? []).filter((p) => activeIds.has(p.id));
    },
  });

  const consultantMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of consultants) {
      map.set(c.id, c.full_name || c.email || "Consultor");
    }
    return map;
  }, [consultants]);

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

  // Tarefas de follow-up abertas, agrupadas por lead
  const { data: openTasks = [] } = useQuery({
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
  const tasksTruncated = openTasks.length >= 1000;

  const { data: crmCounts } = useQuery(crmCountsQ);
  const hasScopeFilter = Boolean(st || ownerFilter || q.trim());

  const tasksByLead = useMemo(() => {
    const map = new Map<string, LeadTaskRow[]>();
    for (const t of openTasks) {
      const arr = map.get(t.lead_id);
      if (arr) arr.push(t);
      else map.set(t.lead_id, [t]);
    }
    return map;
  }, [openTasks]);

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

  const toggleAudit = (key: AuditFilter) => {
    setAudit((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  // Base comum: respeita estado, comercial e pesquisa (usada nas contagens de auditoria e tarefas)
  const scopedLeads = useMemo(() => {
    const query = q.trim().toLowerCase();
    return leads.filter((l) => {
      if (st && l.status !== st) return false;
      if (ownerFilter && l.owner_id !== ownerFilter) return false;
      if (query) {
        const match = [l.restaurant, l.contact_name, l.email, l.phone, l.location].join(" ").toLowerCase();
        if (!match.includes(query)) return false;
      }
      return true;
    });
  }, [leads, st, ownerFilter, q]);

  // Contagens contextuais de auditoria
  const countNoPhoto = useMemo(() => scopedLeads.filter((l) => !hasPhoto(l)).length, [scopedLeads]);
  const countNoLogo = useMemo(() => scopedLeads.filter((l) => !hasLogo(l)).length, [scopedLeads]);
  const countNoEmail = useMemo(() => scopedLeads.filter((l) => !hasEmail(l)).length, [scopedLeads]);
  const countNoPhone = useMemo(() => scopedLeads.filter((l) => !hasPhone(l)).length, [scopedLeads]);
  const countEscalate = useMemo(() => scopedLeads.filter((l) => escalated.has(l.id)).length, [scopedLeads, escalated]);

  // Contagens contextuais de tarefas (respeitam estado, comercial e pesquisa)
  const urgencyCounts = useMemo(() => {
    let atrasada = 0;
    let hoje = 0;
    let breve = 0;
    for (const l of scopedLeads) {
      const tasks = tasksByLead.get(l.id);
      if (!tasks || tasks.length === 0) continue;
      const u = highestUrgency(tasks);
      if (u === "atrasada") atrasada += 1;
      else if (u === "hoje") hoje += 1;
      else if (u === "breve") breve += 1;
    }
    return { atrasada, hoje, breve };
  }, [scopedLeads, tasksByLead]);

  const stepLeadCounts = useMemo(() => {
    const map = new Map<TaskStepCode, number>();
    for (const l of scopedLeads) {
      const tasks = tasksByLead.get(l.id);
      if (!tasks || tasks.length === 0) continue;
      const seen = new Set(tasks.map((t) => t.step_code));
      for (const s of seen) map.set(s, (map.get(s) ?? 0) + 1);
    }
    return map;
  }, [scopedLeads, tasksByLead]);

  // Filtro cumulativo: base (pesquisa + estado + comercial) + auditoria + tarefas
  const list = useMemo(() => {
    return scopedLeads.filter((l) => {
      if (audit.includes("no_photo") && hasPhoto(l)) return false;
      if (audit.includes("no_logo") && hasLogo(l)) return false;
      if (audit.includes("no_email") && hasEmail(l)) return false;
      if (audit.includes("no_phone") && hasPhone(l)) return false;
      if (audit.includes("escalate") && !escalated.has(l.id)) return false;
      const lt = tasksByLead.get(l.id) ?? [];
      if (stepFilter && !lt.some((t) => t.step_code === stepFilter)) return false;
      if (urgencyFilter && (lt.length === 0 || highestUrgency(lt) !== urgencyFilter)) return false;
      return true;
    });
  }, [scopedLeads, audit, escalated, tasksByLead, stepFilter, urgencyFilter]);

    // Contagens contextuais de auditoria (servidor sem filtros; cliente quando filtrado)
  const countNoPhoto = useMemo(
    () => (!hasScopeFilter && crmCounts ? crmCounts.audit.no_photo : scopedLeads.filter((l) => !hasPhoto(l)).length),
    [hasScopeFilter, crmCounts, scopedLeads],
  );
  const countNoLogo = useMemo(
    () => (!hasScopeFilter && crmCounts ? crmCounts.audit.no_logo : scopedLeads.filter((l) => !hasLogo(l)).length),
    [hasScopeFilter, crmCounts, scopedLeads],
  );
  const countNoEmail = useMemo(
    () => (!hasScopeFilter && crmCounts ? crmCounts.audit.no_email : scopedLeads.filter((l) => !hasEmail(l)).length),
    [hasScopeFilter, crmCounts, scopedLeads],
  );
  const countNoPhone = useMemo(
    () => (!hasScopeFilter && crmCounts ? crmCounts.audit.no_phone : scopedLeads.filter((l) => !hasPhone(l)).length),
    [hasScopeFilter, crmCounts, scopedLeads],
  );
  const countEscalate = useMemo(() => scopedLeads.filter((l) => escalated.has(l.id)).length, [scopedLeads, escalated]);

  // Remove da seleção em lote qualquer lead que tenha deixado de estar visível após mudar filtros
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const visible = new Set(list.map((l) => l.id));
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (visible.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [list]);

  // Funções de seleção de leads
  const isAllSelected = list.length > 0 && list.every((l) => selectedIds.has(l.id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(list.map((l) => l.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Mutação para atribuição em lote
  const assignBulk = useMutation({
    mutationFn: async ({ leadIds, newOwnerId }: { leadIds: string[]; newOwnerId: string }) => {
      const { error } = await supabase.from("leads").update({ owner_id: newOwnerId }).in("id", leadIds);
      if (error) throw error;
    },
    onSuccess: (_, { leadIds, newOwnerId }) => {
      const targetName = consultantMap.get(newOwnerId) || "consultor";
      void queryClient.invalidateQueries({ queryKey: leadsQ.queryKey });
      setSelectedIds(new Set());
      setTargetOwnerId("");
      toast.success(
        `${leadIds.length} ${leadIds.length === 1 ? "lead atribuída" : "leads atribuídas"} a ${targetName}.`,
      );
    },
    onError: (err: any) => {
      toast.error("Erro ao atribuir leads: " + (err?.message || "Tente novamente."));
    },
  });

  return (
    <div className="mx-auto max-w-7xl pb-16">
      <PageHeader
                sub={`${crmCounts?.leads_total ?? leads.length} leads registadas`}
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
                void queryClient.invalidateQueries({ queryKey: ["lead-tasks-open"] });
              }}
            >
              <RefreshCw />
            </Button>
            <Button variant="outline" onClick={() => setShowCsvImport(true)} className="gap-1.5">
              <Upload className="h-4 w-4" />
              Importar CSV
            </Button>
void queryClient.invalidateQueries({ queryKey: crmCountsQ.queryKey });

          </div>
        }
      />

      {tasksTruncated && (
        <p className="mb-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
          A carregar as primeiras 1000 tarefas abertas. Algumas contagens podem estar parciais até concluir tarefas
          antigas.
        </p>
      )}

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

        {isAdmin && consultants.length > 0 && (
          <select
            aria-label="Filtrar por comercial"
            className={`${inputCls} sm:max-w-xs`}
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
          >
            <option value="">Todos os comerciais</option>
            {consultants.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name || c.email}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Chips de Auditoria Rápida */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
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

      {/* Contadores clicáveis de tarefas: urgência e fase */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-muted-foreground mr-1">Tarefas:</span>
        <Button
          type="button"
          size="sm"
          className="h-7 text-xs"
          variant={urgencyFilter === "atrasada" ? "default" : "outline"}
          aria-pressed={urgencyFilter === "atrasada"}
          onClick={() => setUrgencyFilter((p) => (p === "atrasada" ? "" : "atrasada"))}
        >
          Atrasadas ({urgencyCounts.atrasada})
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-7 text-xs"
          variant={urgencyFilter === "hoje" ? "default" : "outline"}
          aria-pressed={urgencyFilter === "hoje"}
          onClick={() => setUrgencyFilter((p) => (p === "hoje" ? "" : "hoje"))}
        >
          Hoje ({urgencyCounts.hoje})
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-7 text-xs"
          variant={urgencyFilter === "breve" ? "default" : "outline"}
          aria-pressed={urgencyFilter === "breve"}
          onClick={() => setUrgencyFilter((p) => (p === "breve" ? "" : "breve"))}
        >
          ≤ 3 dias ({urgencyCounts.breve})
        </Button>
        {STEP_ORDER.filter((c) => (stepLeadCounts.get(c) ?? 0) > 0).map((c) => (
          <Button
            key={c}
            type="button"
            size="sm"
            className="h-7 text-xs"
            variant={stepFilter === c ? "default" : "outline"}
            aria-pressed={stepFilter === c}
            onClick={() => setStepFilter((p) => (p === c ? "" : c))}
          >
            {STEP_LABEL[c]} ({stepLeadCounts.get(c) ?? 0})
          </Button>
        ))}
        {(stepFilter || urgencyFilter) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            onClick={() => {
              setStepFilter("");
              setUrgencyFilter("");
            }}
          >
            <X className="mr-1 h-3 w-3" /> Limpar
          </Button>
        )}
      </div>

      {view === "board" ? (
        <LeadBoard
          leads={list}
          meetings={meetings}
          signals={signals}
          tasksByLead={tasksByLead}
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
                {isAdmin && (
                  <th className="w-10 p-4">
                    <input
                      type="checkbox"
                      aria-label="Selecionar todas as leads visíveis"
                      checked={isAllSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                    />
                  </th>
                )}
                <th className="p-4">Restaurante</th>
                {isAdmin && <th>Comercial</th>}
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
                  {isAdmin && (
                    <td className="w-10 p-4">
                      <input
                        type="checkbox"
                        aria-label={`Selecionar ${l.restaurant || "lead"}`}
                        checked={selectedIds.has(l.id)}
                        onChange={() => toggleSelectOne(l.id)}
                        className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                      />
                    </td>
                  )}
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
                  {isAdmin && (
                    <td className="text-xs text-muted-foreground whitespace-nowrap">
                      {l.owner_id ? consultantMap.get(l.owner_id) || "Atribuído" : "Por atribuir"}
                    </td>
                  )}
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
                  <td colSpan={isAdmin ? 8 : 6} className="p-6 text-center text-muted-foreground">
                    Nenhuma lead encontrada com os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}

      {/* Barra de Ação Flutuante para Atribuição em Lote (Apenas Admin em Modo Tabela) */}
      {isAdmin && view === "table" && selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-card/95 px-5 py-3 shadow-2xl backdrop-blur-md">
          <span className="text-sm font-semibold text-foreground whitespace-nowrap">
            {selectedIds.size} {selectedIds.size === 1 ? "lead selecionada" : "leads selecionadas"}
          </span>
          <div className="h-4 w-px bg-border" />
          <select
            className={`${inputCls} h-9 text-xs py-1 min-w-[160px]`}
            value={targetOwnerId}
            onChange={(e) => setTargetOwnerId(e.target.value)}
            aria-label="Selecionar consultor para atribuição"
          >
            <option value="">Atribuir a…</option>
            {consultants.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name || c.email}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            disabled={!targetOwnerId || assignBulk.isPending}
            onClick={() => {
              if (!targetOwnerId) return;
              assignBulk.mutate({
                leadIds: Array.from(selectedIds),
                newOwnerId: targetOwnerId,
              });
            }}
          >
            {assignBulk.isPending ? "A atribuir…" : "Atribuir"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setSelectedIds(new Set())}
          >
            Limpar
          </Button>
        </div>
      )}

      <CsvLeadImporterModal open={showCsvImport} onOpenChange={setShowCsvImport} existingLeads={leads} />
    </div>
  );
}
