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
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { btn, inputCls } from "@/components/kit";
import { leadsQ, meetingsQ, plansQ } from "@/lib/queries";
import { proposalMeeting } from "@/lib/meeting-edit";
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

function countBusinessDays(startDateStr?: string | null): number {
  if (!startDateStr) return 0;
  const start = new Date(startDateStr);
  const end = new Date();
  if (isNaN(start.getTime()) || end < start) return 0;
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) {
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
  const meetingsQuery = useQuery(meetingsQ);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"todos" | "onboarding" | "no_ar">("todos");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (leadsQuery.isLoading || plansQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">A carregar carteira de clientes…</p>;
  }

  const leads = leadsQuery.data ?? [];
  const plans = plansQuery.data ?? [];
  const meetings = meetingsQuery.data ?? [];

  const planPrices = new Map(plans.map((p) => [p.id, p.monthly ?? 149]));
  const defaultMonthly = 149;

  // Filtrar apenas leads ganhas (Adesão Confirmada)
  const confirmedLeads = leads.filter((l) => l.status === "confirmada");

  // Métricas de carteira
  const totalMRR = confirmedLeads.reduce((acc, l) => {
    const p = l.recommended_plan ? planPrices.get(l.recommended_plan) ?? defaultMonthly : defaultMonthly;
    return acc + p;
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
    if (filter === "onboarding" && ob.go_live) return false;
    if (filter === "no_ar" && !ob.go_live) return false;
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      (l.restaurant ?? "").toLowerCase().includes(term) ||
      (l.location ?? "").toLowerCase().includes(term) ||
      (l.contact_name ?? "").toLowerCase().includes(term)
    );
  });

  const toggleStep = async (leadId: string, currentAnswers: Record<string, unknown> | null, patch: Partial<OnboardingState>) => {
    const existing = (currentAnswers ?? {}) as Record<string, unknown>;
    const currentOnboarding = (existing["onboarding"] as OnboardingState) || {};
    const updatedOnboarding = { ...currentOnboarding, ...patch };
    const updatedAnswers = { ...existing, onboarding: updatedOnboarding };

    try {
      const { error } = await supabase
        .from("leads")
        .update({ discovery_answers: updatedAnswers as NonNullable<Json>, updated_at: new Date().toISOString() })
        .eq("id", leadId);

      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["leads"] });
      toast.success("Onboarding atualizado!");
    } catch {
      toast.error("Erro ao guardar alteração de onboarding.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <HeartHandshake className="h-6 w-6 text-primary" />
            <h1 className="font-display text-2xl font-bold">Customer Success & Onboarding</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Acompanhamento de clientes fechados e processo de arranque oficial SQV (15 dias úteis após documentação).
          </p>
        </div>
      </div>

      {/* Cockpit de Indicadores */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className={cn("rounded-2xl border border-border bg-card", "p-4")}>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Clientes Ativos</p>
          <p className="mt-1 font-display text-2xl font-bold text-foreground">{confirmedLeads.length}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Contratos fechados</p>
        </div>
        <div className={cn("rounded-2xl border border-border bg-card", "p-4 border-amber-500/30 bg-amber-500/5")}>
          <p className="text-xs uppercase tracking-wider text-amber-500 font-semibold">Em Onboarding</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-500">{inOnboardingCount}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">A preparar loja / domínio</p>
        </div>
        <div className={cn("rounded-2xl border border-border bg-card", "p-4 border-emerald-500/30 bg-emerald-500/5")}>
          <p className="text-xs uppercase tracking-wider text-emerald-500 font-semibold">Lojas no Ar (Go-Live)</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-500">{liveCount}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">A faturar 0% comissões</p>
        </div>
        <div className={cn("rounded-2xl border border-border bg-card", "p-4 border-primary/30 bg-primary/5")}>
          <p className="text-xs uppercase tracking-wider text-primary font-semibold">MRR em Carteira</p>
          <p className="mt-1 font-display text-2xl font-bold text-primary">{totalMRR.toLocaleString("pt-PT")} €</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Receita mensal recorrente</p>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 md:max-w-xs">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Pesquisar restaurante ou responsável…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={cn(inputCls, "pl-9 py-1.5 text-sm")}
          />
        </div>
        <div className="flex gap-1 rounded-lg border border-border p-1 bg-muted/20">
          <button
            onClick={() => setFilter("todos")}
            className={btn.ghost + (filter === "todos" ? " bg-card text-foreground font-semibold shadow-xs" : " text-muted-foreground")}
          >
            Todos ({confirmedLeads.length})
          </button>
          <button
            onClick={() => setFilter("onboarding")}
            className={btn.ghost + (filter === "onboarding" ? " bg-card text-amber-500 font-semibold shadow-xs" : " text-muted-foreground")}
          >
            Em Arranque ({inOnboardingCount})
          </button>
          <button
            onClick={() => setFilter("no_ar")}
            className={btn.ghost + (filter === "no_ar" ? " bg-card text-emerald-500 font-semibold shadow-xs" : " text-muted-foreground")}
          >
            No Ar ({liveCount})
          </button>
        </div>
      </div>

      {/* Lista de Clientes com Checklist Expansível */}
      {filtered.length === 0 ? (
        <div className={cn("rounded-2xl border border-border bg-card", "p-8 text-center")}>
          <p className="text-muted-foreground">Nenhum cliente encontrado com os filtros selecionados.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((lead) => {
            const ob = getOnboarding(lead);
            const done = completedCount(ob);
            const isExpanded = expandedId === lead.id;
            const meeting = proposalMeeting(meetings.filter((m) => m.lead_id === lead.id));
            const planPrice = lead.recommended_plan ? planPrices.get(lead.recommended_plan) ?? defaultMonthly : defaultMonthly;
            const digits = (lead.phone ?? "").replace(/\D/g, "");
            const telHref = digits ? `tel:+${digits.startsWith("351") ? digits : "351" + digits}` : undefined;
            const waUrl = leadWhatsAppUrl(lead.phone, `Olá ${lead.contact_name || ""}! Daqui é o Telmo da SQV. Como estão a correr os preparativos da loja online da ${lead.restaurant}?`);
            const businessDays = countBusinessDays(ob.docs_received_at);

            return (
              <div key={lead.id} className={cn("rounded-2xl border border-border bg-card", "transition border-border hover:border-border/80 overflow-hidden")}>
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
                        Plano: <strong className="text-foreground">{lead.recommended_plan || "S2"}</strong> ({planPrice} €/mês)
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
                      <p className="mt-1 text-center text-[10px] text-muted-foreground">{done} de 5 etapas</p>
                    </div>

                    {/* Contactos Rápidos */}
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          title="Enviar WhatsApp Web ao cliente"
                          className="rounded-lg p-2 text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-500 transition"
                        >
                          <MessageCircle className="h-4 w-4" />
                        </a>
                      )}
                      {telHref && (
                        <a
                          href={telHref}
                          title="Ligar para o cliente"
                          className="rounded-lg p-2 text-muted-foreground hover:bg-primary/10 hover:text-primary transition"
                        >
                          <Phone className="h-4 w-4" />
                        </a>
                      )}
                      <Link
                        to="/leads/$leadId"
                        params={{ leadId: lead.id }}
                        title="Ver ficha completa da lead"
                        className="rounded-lg p-2 text-muted-foreground hover:bg-muted transition"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Link>
                    </div>

                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                {/* Checklist Expansível Oficial SQV (5 Passos) */}
                {isExpanded && (
                  <div className="border-t border-border bg-card/60 p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                        Checklist de Arranque Oficial SQV (15 Dias Úteis)
                      </h4>
                      <span className="text-xs text-muted-foreground">As alterações gravam automaticamente</span>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      {/* Passo 1: Documentação e Menu */}
                      <div className="rounded-xl border border-border p-3.5 bg-card flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer font-medium text-sm">
                              <input
                                type="checkbox"
                                checked={Boolean(ob.docs_received)}
                                onChange={(e) =>
                                  toggleStep(lead.id, lead.discovery_answers as Record<string, unknown>, {
                                    docs_received: e.target.checked,
                                    docs_received_at: e.target.checked
                                      ? ob.docs_received_at || new Date().toISOString()
                                      : null,
                                  })
                                }
                                className="h-4 w-4 rounded accent-primary cursor-pointer"
                              />
                              <span>1. Documentação & Menu Recebidos</span>
                            </label>
                            {ob.docs_received ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                            ) : (
                              <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                            )}
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground pl-6">
                            Ementa completa, fotografias dos pratos e dados da empresa recebidos.
                          </p>
                        </div>
                        <div className="mt-3 pl-6 pt-2 border-t border-border/50 text-[11px] text-muted-foreground flex items-center justify-between">
                          <span>
                            {ob.docs_received_at
                              ? `Recebido em: ${new Date(ob.docs_received_at).toLocaleDateString("pt-PT")}`
                              : "O prazo oficial de 15 dias só arranca após este passo."}
                          </span>
                        </div>
                      </div>

                      {/* Passo 2: Configuração de Menu Inicial */}
                      <div className="rounded-xl border border-border p-3.5 bg-card flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer font-medium text-sm">
                              <input
                                type="checkbox"
                                checked={Boolean(ob.store_configured)}
                                onChange={(e) =>
                                  toggleStep(lead.id, lead.discovery_answers as Record<string, unknown>, {
                                    store_configured: e.target.checked,
                                  })
                                }
                                className="h-4 w-4 rounded accent-primary cursor-pointer"
                              />
                              <span>2. Configuração do Menu Inicial</span>
                            </label>
                            {ob.store_configured ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                            ) : (
                              <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                            )}
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground pl-6">
                            Loja criada e menu inicial carregado pela SQV com categorias e artigos.
                          </p>
                        </div>
                        <div className="mt-3 pl-6 pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
                          {ob.store_configured
                            ? "✅ Menu configurado pela equipa SQV"
                            : "Configuração em curso pela equipa"}
                        </div>
                      </div>

                      {/* Passo 3: Domínio Próprio */}
                      <div className="rounded-xl border border-border p-3.5 bg-card flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer font-medium text-sm">
                              <input
                                type="checkbox"
                                checked={Boolean(ob.domain_setup)}
                                onChange={(e) =>
                                  toggleStep(lead.id, lead.discovery_answers as Record<string, unknown>, {
                                    domain_setup: e.target.checked,
                                  })
                                }
                                className="h-4 w-4 rounded accent-primary cursor-pointer"
                              />
                              <span>3. Domínio Próprio Configurado</span>
                            </label>
                            {ob.domain_setup ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                            ) : (
                              <Globe className="h-4 w-4 text-muted-foreground shrink-0" />
                            )}
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground pl-6">
                            {ob.domain_type === "compra_sqv"
                              ? "Domínio comprado por 1 ano pela SQV (renovações seguintes pelo restaurante)."
                              : "Domínio existente do restaurante apontado para a SQV."}
                          </p>
                        </div>
                        <div className="mt-3 pl-6 pt-2 border-t border-border/50 flex flex-col gap-2">
                          <input
                            type="text"
                            placeholder="Ex: pedidos.restaurante.pt"
                            value={ob.domain_name || ""}
                            onChange={(e) =>
                              toggleStep(lead.id, lead.discovery_answers as Record<string, unknown>, {
                                domain_name: e.target.value,
                              })
                            }
                            className={cn(inputCls, "py-1 text-xs")}
                          />
                        </div>
                      </div>

                      {/* Passo 4: Credenciais e Backoffice */}
                      <div className="rounded-xl border border-border p-3.5 bg-card flex flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <label className="flex items-center gap-2 cursor-pointer font-medium text-sm">
                              <input
                                type="checkbox"
                                checked={Boolean(ob.credentials_sent)}
                                onChange={(e) =>
                                  toggleStep(lead.id, lead.discovery_answers as Record<string, unknown>, {
                                    credentials_sent: e.target.checked,
                                  })
                                }
                                className="h-4 w-4 rounded accent-primary cursor-pointer"
                              />
                              <span>4. Acessos ao Backoffice Entregues</span>
                            </label>
                            {ob.credentials_sent ? (
                              <Key className="h-4 w-4 text-emerald-500 shrink-0" />
                            ) : (
                              <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
                            )}
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground pl-6">
                            Acessos enviados para o cliente poder alterar artigos e preços livremente.
                          </p>
                        </div>
                        <div className="mt-3 pl-6 pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
                          {ob.credentials_sent
                            ? "✅ Credenciais transmitidas ao responsável"
                            : "Pendente de envio dos acessos"}
                        </div>
                      </div>
                    </div>

                    {/* Passo 5: Go-Live (Destaque Largo) */}
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                      <div>
                        <label className="flex items-center gap-2 cursor-pointer font-semibold text-sm text-foreground">
                          <input
                            type="checkbox"
                            checked={Boolean(ob.go_live)}
                            onChange={(e) =>
                              toggleStep(lead.id, lead.discovery_answers as Record<string, unknown>, {
                                go_live: e.target.checked,
                                go_live_at: e.target.checked ? ob.go_live_at || new Date().toISOString() : null,
                              })
                            }
                            className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
                          />
                          <span>5. Go-Live: Loja Online Ativa & Aberta a Pedidos (0% Comissões)</span>
                        </label>
                        <p className="mt-1 text-xs text-muted-foreground pl-6">
                          Canal digital próprio a faturar. Cliente apto para serviços de crescimento (Marketing SQV).
                        </p>
                      </div>

                      <div className="flex items-center gap-2 pl-6 md:pl-0">
                        <input
                          type="url"
                          placeholder="https://loja.restaurante.pt"
                          value={ob.store_url || ""}
                          onChange={(e) =>
                            toggleStep(lead.id, lead.discovery_answers as Record<string, unknown>, {
                              store_url: e.target.value,
                            })
                          }
                          className={cn(inputCls, "py-1 text-xs max-w-xs")}
                        />
                        {ob.store_url && (
                          <a
                            href={ob.store_url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg p-2 text-emerald-500 hover:bg-emerald-500/10 transition"
                            title="Abrir loja do restaurante"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                      </div>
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
