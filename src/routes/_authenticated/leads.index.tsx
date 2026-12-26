import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Columns3, List, RefreshCw, Upload, X } from "lucide-react";
import { CsvLeadImporterModal } from "@/components/lead/CsvLeadImporterModal";
import { supabase } from "@/integrations/supabase/client";
import { crmCountsQ, engagementQ, leadsQ, meetingsQ, moveLead, useMe, type Lead } from "@/lib/queries";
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

/** Comerciais a quem o utilizador atual pode atribuir leads (devolvidos pela RPC list_assignable_consultants). */
type AssignableConsultant = { id: string; full_name: string | null; email: string | null; role: string };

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
  // Admin e Team Leader podem atribuir/dividir leads.
  const canAssign = !!me?.canAssignLeads;

  // Filtros principais
  const [q, setQ] = useState("");
  const [st, setSt] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [audit, setAudit] = useState<AuditFilter[]>([]);
  const [stepFilter, setStepFilter] = useState<TaskStepCode | "">("");
  const [urgencyFilter, setUrgencyFilter] = useState<TaskUrgency | "">("");

  // Estado da seleção em lote (modo tabela)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [targetOwnerIds, setTargetOwnerIds] = useState<string[]>([]);

  const toggleTargetOwner = (id: string) => {
    setTargetOwnerIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Comerciais atribuíveis (a RPC não expõe o Admin ao Team Leader)
  const { data: consultants = [] } = useQuery({
    queryKey: ["consultants_active"],
    enabled: canAssign,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_assignable_consultants" as never);
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as AssignableConsultant[];
    },
  });

  const consultantMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of consultants) {
      map.set(c.id, c.full_name || c.email || "Consultor");
    }
    return map;
  }, [consultants]);

  const ownerName = (id: string) => consultantMap.get(id) || "consultor";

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

  // Atribuição em lote: reparte as leads por 1 ou mais comerciais de forma equilibrada (131 ÷ 2 → 66 e 65).
  const assignBulk = useMutation({
    mutationFn: async ({ leadIds, ownerIds }: { leadIds: string[]; ownerIds: string[] }) => {
      const buckets = ownerIds.map((ownerId) => ({ ownerId, ids: [] as string[] }));
      leadIds.forEach((id, idx) => {
        buckets[idx % buckets.length]!.ids.push(id);
      });
      return Promise.all(
        buckets
          .filter((b) => b.ids.length > 0)
          .map(async (b) => {
            // .select("id") devolve as linhas realmente atualizadas: com RLS um update recusado dá 0 linhas, sem erro.
            const { data, error } = await supabase
              .from("leads")
              .update({ owner_id: b.ownerId })
              .in("id", b.ids)
              .select("id");
            const done = error ? 0 : (data?.length ?? 0);
            return {
              ownerId: b.ownerId,
              expected: b.ids.length,
              count: done,
              message: error ? error.message : done === b.ids.length ? null : "sem permissão ou lead inexistente",
            };
          }),
      );
    },
    onSuccess: (results) => {
      void queryClient.invalidateQueries({ queryKey: leadsQ.queryKey });
      const okParts = results.filter((r) => r.count > 0).map((r) => `${r.count} → ${ownerName(r.ownerId)}`);
      const failed = results.filter((r) => r.message);
      if (okParts.length > 0) toast.success(`Leads distribuídas: ${okParts.join(" · ")}`);
      if (failed.length > 0) {
        toast.error(
          `Não foi possível atribuir a ${failed
            .map((f) => `${ownerName(f.ownerId)} (${f.count}/${f.expected}: ${f.message})`)
            .join(" · ")}`,
        );
      }
      setSelectedIds(new Set());
      setTargetOwnerIds([]);
    },
    onError: (err: unknown) => {
      toast.error("Erro ao atribuir leads: " + (err instanceof Error ? err.message : "Tente novamente."));
    },
  });

  return (
    <div className="mx-auto max-w-7xl pb-16">
      <PageHeader
        title="Leads"
        sub={`${crmCounts?.leads_total ?? leads.length} leads registadas`}
        actions={
          <div className="flex gap-1">
            <Button
              variant={view === "board" ? "secondary" : "ghost"}
              onClick={() => chooseView("board")}
              aria-pressed={view === "board"}
            >
              <Columns3 />
              Quadro