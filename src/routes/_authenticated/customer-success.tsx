import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  ExternalLink,
  Globe,
  HeartHandshake,
  Key,
  MessageCircle,
  Phone,
  Rocket,
  Search,
  Store,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { btn, inputCls } from "@/components/kit";
import { extrasQ, leadsQ, meetingsQ, plansQ } from "@/lib/queries";
import { proposalMeeting } from "@/lib/meeting-edit";
import { computeConfiguredBudget, eur, type Calc } from "@/lib/sqv";
import { leadWhatsAppUrl } from "@/lib/presentation-link";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Json } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/customer-success")({
  head: () => ({
    meta: [
      { title: "Customer Success & Onboarding | SQV Sales Studio" },
      { name: "description", content: "Acompanhamento e arranque de clientes fechados (prazo SQV de 15 dias úteis)." },
    ],
  }),
  component: CustomerSuccessPage,
});

export interface OnboardingState {
  docs_received?: boolean;
  docs_received_at?: string | null;
  store_configured?: boolean;
  domain_setup?: boolean;
  domain_name?: string;
  domain_type?: "apontamento" | "compra_sqv";
  credentials_sent?: boolean;
  go_live?: boolean;
  go_live_at?: string | null;
  store_url?: string;
  notes?: string;
}

// Feriados Nacionais Fixos em Portugal (Mês-Dia)
const PT_FIXED_HOLIDAYS = [
  "01-01", // Ano Novo
  "04-25", // Dia da Liberdade
  "05-01", // Dia do Trabalhador
  "06-10", // Dia de Portugal
  "08-15", // Assunção de N.ª Sr.ª
  "10-05", // Implantação da República
  "11-01", // Todos os Santos
  "12-01", // Restauração da Independência
  "12-08", // Imaculada Conceição
  "12-25", // Natal
];

export function countBusinessDays(startDateStr?: string | null): number {
  if (!startDateStr) return 0;
  const start = new Date(startDateStr);
  const end = new Date();
  if (isNaN(start.getTime()) || end < start) return 0;

  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    const mmDd = `${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`;
    const isWeekend = day === 0 || day === 6;
    const isHoliday = PT_FIXED_HOLIDAYS.includes(mmDd);

    if (!isWeekend && !isHoliday) {
      count++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function CustomerSuccessPage() {
  const qc = useQueryClient();
  const leadsQuery = useQuery(leadsQ);
  const plansQuery = useQuery(plansQ);
  const extrasQuery = useQuery(extrasQ);
  const meetingsQuery = useQuery(meetingsQ);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"todos" | "onboarding" | "no_ar">("todos");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (leadsQuery.isLoading || plansQuery.isLoading || extrasQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">A carregar carteira de clientes…</p>;
  }

  const leads = leadsQuery.data ?? [];
  const plans = plansQuery.data ?? [];
  const extras = extrasQuery.data ?? [];
  const meetings = meetingsQuery.data ?? [];

  const defaultMonthly = 149;

  // Filtrar apenas leads ganhas (Adesão Confirmada)
  const confirmedLeads = leads.filter((l) => l.status === "confirmada");

  // Cálculo do orçamento real da proposta para cada cliente (suporta multi-lojas e extras)
  const getLeadBudget = (lead: (typeof confirmedLeads)[number]) => {
    const meeting = proposalMeeting(meetings.filter((m) => m.lead_id === lead.id));
    const plan = plans.find((p) => p.id === (lead.recommended_plan || "S2")) ??
      plans[1] ?? { id: "S2", monthly: 100.8, setup_fee: 399.9 };

    if (meeting?.calc && typeof meeting.calc === "object") {
      const budget = computeConfiguredBudget(meeting.calc as Partial<Calc>, plan, extras);
      return {
        planName: plan.id,
        monthly: budget.monthlyTotal,
        locations: budget.locations,
        storefronts: budget.storefronts,
      };
    }

    const basePrice = plan.monthly ?? defaultMonthly;
    return {
      planName: plan.id,
      monthly: basePrice,
      locations: 1,
      storefronts: 1,
    };
  };

  // Métricas de carteira com os valores reais das propostas
  const totalMRR = confirmedLeads.reduce((acc, l) => {
    return acc + getLeadBudget(l).monthly;
  }, 0);

  const getOnboarding = (l: (typeof confirmedLeads)[number]): OnboardingState => {
    const ans = (l.discovery_answers ?? {}) as Record<string, unknown>;
    return (ans["onboarding"] as OnboardingState) || {};
  };

  const completedCount = (ob: OnboardingState): number => {
    let count = 0;
    if (ob.docs_received) count++;
    if (ob.store_configured) count++;
    if (ob.domain_setup) count++;
    if (ob.credentials_sent) count++;
    if (ob.go_live) count++;
    return count;
  };

  const inOnboardingCount = confirmedLeads.filter((l) => !getOnboarding(l).go_live).length;
  const liveCount = confirmedLeads.filter((l) => Boolean(getOnboarding(l).go_live)).length;

  // Filtragem de pesquisa
  const filtered = confirmedLeads.filter((l) => {
    const ob = getOnboarding(l);
    const matchesSearch =
      (l.restaurant ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (l.contact_name ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (l.location ?? "").toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;
    if (filter === "onboarding") return !ob.go_live;
    if (filter === "no_ar") return Boolean(ob.go_live);
    return true;
  });

  // Atualização atómica do onboarding nas discovery_answers da lead
  const updateOnboarding = async (lead: (typeof confirmedLeads)[number], patch: Partial<OnboardingState>) => {
    const currentAnswers = (lead.discovery_answers ?? {}) as Record<string, unknown>;
    const currentOb = (currentAnswers["onboarding"] as OnboardingState) || {};
    const updatedOb = { ...currentOb, ...patch };
    const updatedAnswers = { ...currentAnswers, onboarding: updatedOb };

    try {
      const { error } = await supabase
        .from("leads")
        .update({ discovery_answers: updatedAnswers as NonNullable<Json>, updated_at: new Date().toISOString() })
        .eq("id", lead.id);

      if (error) throw error;
      toast.success("Progresso de arranque atualizado!");
      await qc.invalidateQueries({ queryKey: ["leads"] });
    } catch {
      toast.error("Erro ao guardar alteração de arranque.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Topo / Cockpit de Customer Success */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <HeartHandshake className="h-6 w-6 text-primary" />
            <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
              Customer Success & Onboarding
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Acompanhamento dos clientes com adesão confirmada e cumprimento do prazo de 15 dias úteis de arranque.
          </p>
        </div>

        {/* Resumo de Métricas Rápidas */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-border bg-card px-4 py-2 text-center">
            <p className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Total Clientes</p>
            <p className="mt-0.5 font-display text-xl font-bold text-foreground">{confirmedLeads.length}</p>
          </div>
          <div className="rounded-xl border border-border bg-card px-4 py-2 text-center">
            <p className="text-xs uppercase tracking-wider text-amber-500 font-semibold">Em Onboarding</p>
            <p className="mt-0.5 font-display text-xl font-bold text-amber-500">{inOnboardingCount}</p>
          </div>
          <div className="rounded-xl border border-border bg-card px-4 py-2 text-center">
            <p className="text-xs uppercase tracking-wider text-emerald-500 font-semibold">Lojas no Ar</p>
            <p className="mt-0.5 font-display text-xl font-bold text-emerald-500">{liveCount}</p>
          </div>
          <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-2 text-center">
            <p className="text-xs uppercase tracking-wider text-primary font-semibold">MRR em Carteira</p>
            <p className="mt-0.5 font-display text-xl font-bold text-primary">
              {totalMRR.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
            </p>
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Pesquisa */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Pesquisar cliente, responsável ou cidade…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={cn(inputCls, "pl-9 text-sm")}
          />
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-border p-1 bg-muted/20">
          <button
            onClick={() => setFilter("todos")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition",
              filter === "todos" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Todos ({confirmedLeads.length})
          </button>
          <button
            onClick={() => setFilter("onboarding")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition",
              filter === "onboarding"
                ? "bg-amber-500/10 text-amber-500 font-semibold shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Em Arranque ({inOnboardingCount})
          </button>
          <button
            onClick={() => setFilter("no_ar")}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition",
              filter === "no_ar"
                ? "bg-emerald-500/10 text-emerald-500 font-semibold shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Lançados ({liveCount})
          </button>
        </div>
      </div>

      {/* Lista com Checklist Expansível */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center text-sm">
          <Store className="mx-auto h-8 w-8 text-muted-foreground/40 mb-2" />
          <p className="text-muted-foreground">Nenhum cliente encontrado com os filtros selecionados.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((lead) => {
            const ob = getOnboarding(lead);
            const done = completedCount(ob);
            const isExpanded = expandedId === lead.id;
            const budgetInfo = getLeadBudget(lead);
            const digits = (lead.phone ?? "").replace(/\D/g, "");
            const telHref = digits ? `tel:+${digits.startsWith("351") ? digits : "351" + digits}` : undefined;
            const waUrl = leadWhatsAppUrl(
              lead.phone,
              `Olá ${lead.contact_name || ""}! Daqui é o Telmo da SQV. Como estão a correr os preparativos da loja online da ${lead.restaurant}?`,
            );
            const businessDays = countBusinessDays(ob.docs_received_at);

            return (
              <div
                key={lead.id}
                className={cn(
                  "rounded-2xl border border-border bg-card",
                  "transition border-border hover:border-border/80 overflow-hidden",
                )}
              >
                {/* Linha Resumida (Clicável para expandir) */}
                <div
                  onClick={() => setExpandedId(isExpanded ? null : lead.id)}
                  className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between cursor-pointer hover:bg-muted/10"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary font-bold">
                      {lead.logo_url ? (
                        <img src={lead.logo_url} alt="" className="h-10 w-10 rounded-xl object-contain" />
                      ) : (
                        <Store className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground text-base">{lead.restaurant}</span>
                        {ob.go_live ? (
                          <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-500">
                            Loja no Ar
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-500">
                            Em Onboarding ({done}/5)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {lead.location || "Sem localidade"} {lead.cuisine_type ? `· ${lead.cuisine_type}` : ""}
                        {lead.contact_name ? ` · ${lead.contact_name} (${lead.contact_role || "Responsável"})` : ""}
                      </p>
                    </div>
                  </div>

                  {/* Informações Centrais & Progresso */}
                  <div className="flex flex-wrap items-center gap-4">
                    {/* Indicador de Dias Úteis */}
                    <div className="text-right">
                      {ob.go_live ? (
                        <span className="text-xs text-emerald-500 font-medium flex items-center gap-1">
                          <Rocket className="h-3.5 w-3.5" /> Lançamento concluído
                        </span>
                      ) : ob.docs_received ? (
                        <span
                          className={`text-xs font-medium flex items-center gap-1 ${
                            businessDays > 15 ? "text-red-400" : "text-amber-400"
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" /> Dia {businessDays} de 15 dias úteis
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> Aguarda documentação
                        </span>
                      )}
                      <p className="text-[11px] text-muted-foreground">
                        Plano: <strong className="text-foreground">{budgetInfo.planName}</strong> (
                        {budgetInfo.locations > 1 ? `${budgetInfo.locations} lojas · ` : ""}
                        {eur(budgetInfo.monthly)}/mês)
                      </p>
                    </div>

                    {/* Barra de Progresso */}
                    <div className="w-24">
                      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${ob.go_live ? "bg-emerald-500" : "bg-primary"}`}
                          style={{ width: `${(done / 5) * 100}%` }}
                        />
                      </div>
                      <p className="mt-1 text-center text-[10px] text-muted-foreground font-medium">
                        {done} de 5 etapas
                      </p>
                    </div>

                    {/* Ações Rápidas */}
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-emerald-500"
                        title="Enviar WhatsApp de acompanhamento"
                      >
                        <a href={waUrl ?? undefined} target="_blank" rel="noopener noreferrer">
                          <MessageCircle className="h-4 w-4" />
                        </a>
                      </Button>
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        disabled={!telHref}
                        className="h-8 w-8 text-muted-foreground hover:text-primary"
                        title={telHref ? "Ligar para o cliente" : "Sem telefone"}
                      >
                        {telHref ? (
                          <a href={telHref}>
                            <Phone className="h-4 w-4" />
                          </a>
                        ) : (
                          <span>
                            <Phone className="h-4 w-4 opacity-30" />
                          </span>
                        )}
                      </Button>
                      <Button
                        asChild
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                        title="Abrir ficha da lead"
                      >
                        <Link to="/leads/$leadId" params={{ leadId: lead.id }}>
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                      </Button>
                    </div>

                    <button
                      className="p-1 text-muted-foreground hover:text-foreground"
                      aria-label={isExpanded ? "Fechar checklist" : "Abrir checklist"}
                    >
                      {isExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                {/* Bloco Expansível com a Checklist dos 5 Passos Oficiais */}
                {isExpanded && (
                  <div className="border-t border-border/60 bg-muted/20 p-5 space-y-5">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider flex items-center gap-2">
                        <span>Checklist de Arranque Oficial SQV (15 Dias Úteis)</span>
                        {budgetInfo.locations > 1 && (
                          <span className="text-xs font-normal text-muted-foreground lowercase">
                            · {budgetInfo.locations} localizações físicas
                          </span>
                        )}
                      </h3>
                      <span className="text-xs text-muted-foreground">As alterações gravam automaticamente</span>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      {/* Passo 1: Documentação & Menu */}
                      <div
                        className={cn(
                          "rounded-xl border p-4 transition",
                          ob.docs_received ? "border-emerald-500/30 bg-emerald-500/5" : "border-border bg-card",
                        )}
                      >
                        <label className="flex items-start gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(ob.docs_received)}
                            onChange={(e) =>
                              updateOnboarding(lead, {
                                docs_received: e.target.checked,
                                docs_received_at: e.target.checked
                                  ? ob.docs_received_at || new Date().toISOString()
                                  : null,
                              })
                            }
                            className="mt-1 h-4 w-4 rounded border-border text-emerald-600 focus:ring-emerald-500"
                          />
                          <div className="space-y-1 w-full">
                            <span className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                              1. Documentação & Menu Recebidos
                              {ob.docs_received ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <Circle className="h-4 w-4 text-muted-foreground/40" />
                              )}
                            </span>
                            <p className="text-xs text-muted-foreground">
                              Ementa completa, fotografias dos pratos e dados da empresa recebidos.
                            </p>
                            {ob.docs_received ? (
                              <div className="pt-1 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                <span className="text-[11px] text-emerald-500 font-medium">Recebido a:</span>
                                <input
                                  type="date"
                                  value={
                                    ob.docs_received_at
                                      ? ob.docs_received_at.slice(0, 10)
                                      : new Date().toISOString().slice(0, 10)
                                  }
                                  onChange={(e) =>
                                    updateOnboarding(lead, {
                                      docs_received_at: e.target.value ? new Date(e.target.value).toISOString() : null,
                                    })
                                  }
                                  className={cn(inputCls, "h-7 text-xs w-auto py-0 px-2")}
                                />
                              </div>
                            ) : (
                              <p className="text-[11px] text-amber-500/90">
                                O prazo oficial de 15 dias só arranca após este passo.
                              </p>
                            )}
                          </div>
                        </label>
                      </div>

                      {/* Passo 2: Configuração da Loja & Menu */}
                      <div
                        className={cn(
                          "rounded-xl border p-4 transition",
                          ob.store_configured ? "border-emerald-500/30 bg-emerald-500/5" : "border-border bg-card",
                        )}
                      >
                        <label className="flex items-start gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(ob.store_configured)}
                            onChange={(e) => updateOnboarding(lead, { store_configured: e.target.checked })}
                            className="mt-1 h-4 w-4 rounded border-border text-emerald-600 focus:ring-emerald-500"
                          />
                          <div className="space-y-1">
                            <span className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                              2. Configuração do Menu Inicial
                              {ob.store_configured ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <Circle className="h-4 w-4 text-muted-foreground/40" />
                              )}
                            </span>
                            <p className="text-xs text-muted-foreground">
                              Loja criada e menu inicial carregado pela SQV com categorias e artigos.
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {ob.store_configured
                                ? "Concluído pela equipa técnica"
                                : "Configuração em curso pela equipa"}
                            </p>
                          </div>
                        </label>
                      </div>

                      {/* Passo 3: Domínio Próprio */}
                      <div
                        className={cn(
                          "rounded-xl border p-4 transition",
                          ob.domain_setup ? "border-emerald-500/30 bg-emerald-500/5" : "border-border bg-card",
                        )}
                      >
                        <label className="flex items-start gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(ob.domain_setup)}
                            onChange={(e) => updateOnboarding(lead, { domain_setup: e.target.checked })}
                            className="mt-1 h-4 w-4 rounded border-border text-emerald-600 focus:ring-emerald-500"
                          />
                          <div className="space-y-1 w-full">
                            <span className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                              3. Domínio Próprio Configurado
                              <Globe className="h-3.5 w-3.5 text-muted-foreground ml-auto" />
                            </span>
                            <p className="text-xs text-muted-foreground">
                              Domínio existente do restaurante apontado para a SQV.
                            </p>
                            <div className="pt-2 flex gap-2" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="text"
                                placeholder="Ex: pedidos.restaurante.pt"
                                defaultValue={ob.domain_name || ""}
                                onBlur={(e) => updateOnboarding(lead, { domain_name: e.target.value })}
                                className={cn(inputCls, "h-8 text-xs flex-1")}
                              />
                            </div>
                          </div>
                        </label>
                      </div>

                      {/* Passo 4: Acessos ao Backoffice & Formação */}
                      <div
                        className={cn(
                          "rounded-xl border p-4 transition",
                          ob.credentials_sent ? "border-emerald-500/30 bg-emerald-500/5" : "border-border bg-card",
                        )}
                      >
                        <label className="flex items-start gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(ob.credentials_sent)}
                            onChange={(e) => updateOnboarding(lead, { credentials_sent: e.target.checked })}
                            className="mt-1 h-4 w-4 rounded border-border text-emerald-600 focus:ring-emerald-500"
                          />
                          <div className="space-y-1">
                            <span className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                              4. Acessos ao Backoffice Entregues
                              <Key className="h-3.5 w-3.5 text-muted-foreground ml-auto" />
                            </span>
                            <p className="text-xs text-muted-foreground">
                              Acessos enviados para o cliente poder alterar artigos e preços livremente.
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {ob.credentials_sent ? "Acessos entregues ao cliente" : "Pendente de envio dos acessos"}
                            </p>
                          </div>
                        </label>
                      </div>

                      {/* Passo 5: Go-Live Oficial (Loja no Ar) */}
                      <div
                        className={cn(
                          "sm:col-span-2 rounded-xl border p-4 transition",
                          ob.go_live ? "border-emerald-500/40 bg-emerald-500/10" : "border-border bg-card",
                        )}
                      >
                        <label className="flex items-start gap-3 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(ob.go_live)}
                            onChange={(e) =>
                              updateOnboarding(lead, {
                                go_live: e.target.checked,
                                go_live_at: e.target.checked ? ob.go_live_at || new Date().toISOString() : null,
                              })
                            }
                            className="mt-1 h-5 w-5 rounded border-border text-emerald-600 focus:ring-emerald-500"
                          />
                          <div className="space-y-2 w-full">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-bold text-foreground flex items-center gap-2">
                                <Rocket className="h-4 w-4 text-emerald-500" />
                                5. Go-Live: Loja Pronta a Vender Online!
                              </span>
                              {ob.go_live && (
                                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                  <span className="text-[11px] text-emerald-500 font-medium">No ar desde:</span>
                                  <input
                                    type="date"
                                    value={
                                      ob.go_live_at ? ob.go_live_at.slice(0, 10) : new Date().toISOString().slice(0, 10)
                                    }
                                    onChange={(e) =>
                                      updateOnboarding(lead, {
                                        go_live_at: e.target.value ? new Date(e.target.value).toISOString() : null,
                                      })
                                    }
                                    className={cn(inputCls, "h-7 text-xs w-auto py-0 px-2")}
                                  />
                                </div>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Tablet operacional, impressões testadas e pagamentos (MB WAY / Multibanco) a receber
                              pedidos.
                            </p>
                            <div className="flex items-center gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="text"
                                placeholder="Link da loja oficial (ex: https://pedidos.restaurante.pt)"
                                defaultValue={ob.store_url || ""}
                                onBlur={(e) => updateOnboarding(lead, { store_url: e.target.value })}
                                className={cn(inputCls, "h-8 text-xs flex-1")}
                              />
                              {ob.store_url && (
                                <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                                  <a href={ob.store_url} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink className="h-3.5 w-3.5" /> Visitar Loja
                                  </a>
                                </Button>
                              )}
                            </div>
                          </div>
                        </label>
                      </div>
                    </div>

                    {/* Notas Internas de Onboarding */}
                    <div className="pt-2">
                      <label className="text-xs font-medium text-muted-foreground mb-1 block">
                        Notas internas de suporte / particularidades do restaurante
                      </label>
                      <textarea
                        key={lead.id}
                        rows={2}
                        defaultValue={ob.notes || ""}
                        onBlur={(e) => updateOnboarding(lead, { notes: e.target.value })}
                        placeholder="Ex.: contacto do técnico ou gerente, particularidades da ementa, requisitos de equipamento."
                        className={cn(inputCls, "text-xs resize-none")}
                      />
                      <p className="mt-1 text-xs text-muted-foreground">
                        Não guarde aqui palavras-passe: use o gestor de palavras-passe.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}