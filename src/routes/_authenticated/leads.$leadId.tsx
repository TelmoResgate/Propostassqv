import { LeadTasksSection } from "@/components/lead/LeadTasksSection";
import { AlertTriangle } from "lucide-react";
import { LeadObjections, useLeadObjectionsCount } from "@/components/lead/LeadObjections";
import { SalesIntelCard } from "@/components/lead/SalesIntelCard";
import { ContactRoleSelect } from "@/components/lead/ContactRoleSelect";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertCircle, Bot, CheckCircle2, MessageSquare, Pencil, Play, Send, Trash2, User } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { activitiesQ, extrasQ, leadMeetingsQ, logActivity, plansQ, useMe } from "@/lib/queries";
import { hasPendingQuestion, MANUAL_REPLY_PATCH } from "@/lib/clone-alerts";
import { planChangePatch, proposalMeeting } from "@/lib/meeting-edit";
import { PLAN_KEY } from "@/lib/journey";
import type { Answers } from "@/lib/discovery";
import { ProposalLink } from "@/components/lead/ProposalLink";
import { useLeadDraft } from "@/lib/useLeadDraft";
import { LEAD_STATUSES, needLabel, statusLabel } from "@/lib/sqv";
import { LeadRadar } from "@/components/lead/LeadRadar";
import { LogoField } from "@/components/LogoField";
import { btn, Card, Field, fmtDate, inputCls, TextInput } from "@/components/kit";

export const Route = createFileRoute("/_authenticated/leads/$leadId")({
  validateSearch: (search: Record<string, unknown>): { c?: string } =>
    typeof search["c"] === "string" ? { c: search["c"] } : {},
  head: () => ({
    meta: [
      { title: "Lead — SQV Sales Studio" },
      { name: "description", content: "Diagnóstico e histórico comercial de uma lead SQV." },
      { property: "og:title", content: "Lead — SQV Sales Studio" },
      { property: "og:description", content: "Diagnóstico e histórico comercial de uma lead SQV." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LeadPage,
});

function LeadPage() {
  const { leadId } = Route.useParams();
  const { c } = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { lead, update, saving } = useLeadDraft(leadId);
  const acts = useQuery(activitiesQ(leadId)).data ?? [];
  const meetings = useQuery(leadMeetingsQ(leadId)).data ?? [];
  const plans = useQuery(plansQ).data ?? [];
  const extras = useQuery(extrasQ).data ?? [];
  // The lead's one proposal: every edit here changes it in place, so its link never changes.
  const proposal = proposalMeeting(meetings);

  // Quem pode eliminar: só com o perfil carregado, e o Team Leader não (a base de dados também o recusa).
  const me = useMe().data;
  const canDelete = !!me && (me.isAdmin || !me.isTeamLeader);

  // Guardrail "Primeira Negativa": nº de objeções registadas + modal de confirmação
  const { data: objCount = 0 } = useLeadObjectionsCount(leadId);
  const [pendingLostStatus, setPendingLostStatus] = useState(false);

  const [actType, setActType] = useState("nota");
  const [actNote, setActNote] = useState("");
  const [addingAct, setAddingAct] = useState(false);

  // Conversas com o Clone AI nesta lead
  const { data: conversations = [], refetch: refetchConversations } = useQuery({
    queryKey: ["lead-clone-conversations", leadId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposal_conversations")
        .select("id, meeting_id, session_id, manual, handoff, pending_question, updated_at")
        .eq("lead_id", leadId)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    refetchInterval: 5000,
  });

  // Escolhe a conversa indicada pelo alerta do Dashboard ou Prioridades (?c=id),
  // a primeira que tenha uma pergunta pendente, ou a mais recente.
  const activeConv =
    (c && conversations.find((conversation) => conversation.id === c)) ||
    conversations.find(hasPendingQuestion) ||
    conversations[0];

  // Mensagens da conversa ativa
  const { data: messages = [], refetch: refetchMessages } = useQuery({
    queryKey: ["clone-messages", activeConv?.id],
    queryFn: async () => {
      if (!activeConv) return [];
      const { data, error } = await supabase
        .from("proposal_messages")
        .select("id, role, content, created_at")
        .eq("conversation_id", activeConv.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!activeConv,
    refetchInterval: 3000,
  });

  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [togglingManual, setTogglingManual] = useState(false);

  if (!lead) return <p className="text-muted-foreground">A carregar…</p>;

  // Alternar controlo manual (Assumir conversa / Ligar Clone)
  const toggleManualTakeover = async () => {
    if (!activeConv || togglingManual) return;
    setTogglingManual(true);
    try {
      const next = !activeConv.manual;
      const { error } = await supabase
        .from("proposal_conversations")
        .update({ manual: next, handoff: false, updated_at: new Date().toISOString() })
        .eq("id", activeConv.id);
      if (error) throw error;
      toast.success(next ? "Conversa assumida. O Clone não responderá automaticamente." : "Clone AI reativado.");
      void qc.invalidateQueries({ queryKey: ["clone-conversations"] });
      void refetchConversations();
    } catch {
      toast.error("Não foi possível alterar o estado da conversa.");
    } finally {
      setTogglingManual(false);
    }
  };

  // Enviar mensagem manual como Telmo diretamente para a apresentação da lead
  const sendManualReply = async () => {
    if (!activeConv || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      const { error: msgErr } = await supabase.from("proposal_messages").insert({
        conversation_id: activeConv.id,
        role: "telmo",
        content: replyText.trim(),
      });
      if (msgErr) throw msgErr;

      const { error: updateError } = await supabase
        .from("proposal_conversations")
        .update({ updated_at: new Date().toISOString(), ...MANUAL_REPLY_PATCH })
        .eq("id", activeConv.id);
      if (updateError) {
        toast.error("A resposta foi enviada, mas não foi possível resolver o alerta. Atualiza a conversa.");
      }
      void qc.invalidateQueries({ queryKey: ["clone-conversations"] });

      setReplyText("");
      toast.success("Mensagem enviada para a apresentação da lead.");
      void refetchMessages();
      void refetchConversations();
    } catch {
      toast.error("Não foi possível enviar a mensagem.");
    } finally {
      setSendingReply(false);
    }
  };

  // Marcar a pergunta pendente como resolvida (sem precisar de enviar nova mensagem)
  const resolvePendingQuestion = async () => {
    if (!activeConv) return;
    try {
      const { error } = await supabase
        .from("proposal_conversations")
        .update({ updated_at: new Date().toISOString(), pending_question: null, handoff: false })
        .eq("id", activeConv.id);
      if (error) throw error;
      toast.success("Pergunta marcada como resolvida.");
      void qc.invalidateQueries({ queryKey: ["clone-conversations"] });
      void refetchConversations();
    } catch {
      toast.error("Não foi possível atualizar o estado da pergunta.");
    }
  };

  const applyStatus = async (s: string) => {
    update("status", s);
    await logActivity(leadId, "estado", `Estado alterado para ${statusLabel(s)}`);
    qc.invalidateQueries({ queryKey: ["activities", leadId] });
    qc.invalidateQueries({ queryKey: ["leads"] });
  };

  const setStatus = async (s: string) => {
    // Guardrail: fechar como "nao_avancou" com 0 ou 1 objeções registadas pede confirmação
    if (s === "nao_avancou" && objCount <= 1) {
      setPendingLostStatus(true);
      return;
    }
    await applyStatus(s);
  };

  const changePlan = async (id: string) => {
    if (id === (lead.recommended_plan ?? "")) return;
    update("recommended_plan", id || null);
    const patch = proposal && id ? planChangePatch(proposal, id, plans, extras) : null;
    if (proposal && patch) {
      const { error } = await supabase.from("meetings").update(patch).eq("id", proposal.id);
      if (error) {
        toast.error("Não foi possível atualizar o plano da apresentação.");
        return;
      }
      const { data: fresh } = await supabase.from("leads").select("discovery_answers").eq("id", leadId).single();
      const current = (fresh?.discovery_answers ?? {}) as Answers;
      if (current[PLAN_KEY] && current[PLAN_KEY] !== id) {
        const { [PLAN_KEY]: _, ...rest } = current;
        await supabase.from("leads").update({ discovery_answers: rest }).eq("id", leadId);
      }
      qc.invalidateQueries({ queryKey: ["lead-meetings", leadId] });
      toast.success("Plano atualizado na apresentação existente.");
    }
  };

  const addActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actNote.trim()) return;
    setAddingAct(true);
    await logActivity(leadId, actType, actNote.trim());
    setActNote("");
    setAddingAct(false);
    qc.invalidateQueries({ queryKey: ["activities", leadId] });
  };

  const deleteLead = async () => {
    if (!confirm(`Tens a certeza que queres eliminar "${lead.restaurant}"?`)) return;
    const { error } = await supabase.from("leads").delete().eq("id", leadId);
    if (error) {
      toast.error("Erro ao eliminar lead.");
      return;
    }
    toast.success("Lead eliminada.");
    navigate({ to: "/leads" });
  };

  return (
    <div className="space-y-6">
      {/* Topo: Título + Ações */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">{lead.restaurant || "Sem nome"}</h1>
            {saving === "saving" && <span className="text-xs text-muted-foreground animate-pulse">A guardar...</span>}
          </div>
          <p className="text-sm text-muted-foreground">
            Criada a {fmtDate(lead.created_at)}
            {lead.location ? ` · ${lead.location}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Link
            to="/preparar/$leadId"
            params={{ leadId }}
            search={{ step: 0 }}
            className={`${btn.primary} inline-flex items-center gap-2`}
          >
            <Pencil className="h-4 w-4" />
            {proposal ? "Editar Apresentação" : "Criar Apresentação"}
          </Link>

          {proposal && (
            <Link
              to="/reuniao/$meetingId"
              params={{ meetingId: proposal.id }}
              className={`${btn.ghost} inline-flex items-center gap-2`}
            >
              <Play className="h-4 w-4" />
              Apresentar
            </Link>
          )}

          {canDelete && (
            <button
              onClick={deleteLead}
              className="p-2 text-muted-foreground hover:text-destructive transition-colors rounded-lg hover:bg-muted"
              title="Eliminar lead"
              aria-label="Eliminar lead"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Cartão de Acesso à Proposta */}
      {proposal && (
        <ProposalLink
          leadId={leadId}
          restaurant={lead.restaurant}
          contactName={lead.contact_name}
          email={lead.email}
          meeting={proposal}
          status={lead.status}
          phone={lead.phone}
          onSent={(status) => update("status", status)}
        />
      )}

      {/* Grelha Principal: 2 colunas */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Coluna Esquerda: Radar + Ficha da Lead (2 cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Radar Comercial: engajamento na proposta */}
          <LeadRadar leadId={leadId} />

          {/* Cartão: Conversa com o Clone AI */}
          <div id="clone-chat">
            <Card>
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Bot className="h-5 w-5 text-primary" />
                  <h2 className="font-semibold">Conversa com o Clone AI</h2>
                  {activeConv && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        activeConv.manual
                          ? "bg-amber-500/15 text-amber-500 border border-amber-500/30"
                          : "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
                      }`}
                    >
                      {activeConv.manual ? "Em direto (Assumido por ti)" : "Clone Automático"}
                    </span>
                  )}
                </div>
                {activeConv && (
                  <button
                    type="button"
                    onClick={toggleManualTakeover}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeConv.manual
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "border border-amber-500/50 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20"
                    }`}
                  >
                    {activeConv.manual ? "Ligar Clone AI" : "Assumir conversa"}
                  </button>
                )}
              </div>

              {conversations.length > 1 && (
                <div className="mt-3">
                  <label htmlFor="clone-conversation" className="text-sm text-muted-foreground">
                    Conversa
                  </label>
                  <select
                    id="clone-conversation"
                    value={activeConv?.id ?? ""}
                    className={inputCls}
                    onChange={(event) => {
                      setReplyText("");
                      void navigate({
                        to: "/leads/$leadId",
                        params: { leadId },
                        search: { c: event.target.value },
                        hash: "clone-chat",
                      });
                    }}
                  >
                    {conversations.map((conversation) => (
                      <option key={conversation.id} value={conversation.id}>
                        {hasPendingQuestion(conversation) ? "Pendente · " : ""}
                        {fmtDate(conversation.updated_at)} · {conversation.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Alerta de Pergunta Pendente */}
              {activeConv && hasPendingQuestion(activeConv) && (
                <div className="mt-3 flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-500">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="flex-1">
                    <p className="font-semibold">A lead fez uma pergunta complexa ou fora do catálogo:</p>
                    <p className="mt-1 italic text-foreground/90">
                      «{activeConv.pending_question || "Dúvida a aguardar confirmação"}»
                    </p>
                    <p className="mt-1 text-xs opacity-80">
                      O Clone respondeu que ias verificar. Podes responder diretamente abaixo ou marcar como resolvida
                      se já foi tratada.
                    </p>
                    <button
                      type="button"
                      onClick={resolvePendingQuestion}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-500/30 transition-colors"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Marcar pergunta como resolvida
                    </button>
                  </div>
                </div>
              )}

              {/* Histórico de Mensagens */}
              <div className="mt-4 flex max-h-[350px] flex-col gap-2 overflow-y-auto rounded-lg border border-border/60 bg-muted/20 p-3">
                {!messages.length ? (
                  <div className="py-8 text-center text-xs text-muted-foreground">
                    <MessageSquare className="mx-auto mb-2 h-6 w-6 opacity-40" />
                    Ainda não existem mensagens trocadas nesta proposta.
                  </div>
                ) : (
                  messages.map((m) => {
                    const isUser = m.role === "user";
                    const isTelmo = m.role === "telmo";
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col max-w-[85%] rounded-lg p-2.5 text-xs ${
                          isUser
                            ? "self-start bg-card border border-border text-foreground"
                            : isTelmo
                              ? "self-end bg-amber-500/15 border border-amber-500/30 text-amber-200"
                              : "self-end bg-primary/15 border border-primary/20 text-foreground"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-[11px] mb-1 opacity-80">
                          {isUser ? (
                            <>
                              <User className="h-3 w-3" />
                              {lead.contact_name || lead.restaurant || "Lead"}
                            </>
                          ) : isTelmo ? (
                            <>
                              <User className="h-3 w-3 text-amber-400" />
                              Tu (Telmo)
                            </>
                          ) : (
                            <>
                              <Bot className="h-3 w-3 text-primary" />
                              Clone AI
                            </>
                          )}
                          <span className="font-normal opacity-50 ml-auto">
                            {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Campo de Resposta Direta */}
              {activeConv && (
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        sendManualReply();
                      }
                    }}
                    placeholder="Responde como Telmo diretamente na proposta..."
                    className={`${inputCls} text-xs`}
                    disabled={sendingReply}
                  />
                  <button
                    type="button"
                    onClick={sendManualReply}
                    disabled={!replyText.trim() || sendingReply}
                    className={`${btn.primary} px-3 text-xs shrink-0 inline-flex items-center gap-1`}
                  >
                    <Send className="h-3.5 w-3.5" />
                    {sendingReply ? "A enviar..." : "Responder"}
                  </button>
                </div>
              )}
            </Card>
          </div>

          {/* Dados do Restaurante */}
          <Card>
            <h2 className="font-semibold border-b border-border pb-3 mb-4">Dados do Restaurante</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome do Restaurante">
                <TextInput
                  value={lead.restaurant}
                  onChange={(v) => update("restaurant", v)}
                  placeholder="Ex: Restaurante Central"
                />
              </Field>
              <Field label="Cidade">
                <TextInput
                  value={lead.location ?? ""}
                  onChange={(v) => update("location", v || null)}
                  placeholder="Ex: Lisboa"
                />
              </Field>
              <Field label="Tipo de Cozinha">
                <TextInput
                  value={lead.cuisine_type ?? ""}
                  onChange={(v) => update("cuisine_type", v || null)}
                  placeholder="Ex: Tradicional Portuguesa"
                />
              </Field>
              <Field label="Website / Instagram">
                <TextInput
                  value={lead.website ?? ""}
                  onChange={(v) => update("website", v || null)}
                  placeholder="Ex: instagram.com/restaurante"
                />
              </Field>
              <div className="sm:col-span-2">
                <LogoField value={lead.logo_url} onChange={(url) => update("logo_url", url)} />
              </div>
            </div>
          </Card>

          {/* Contacto Principal */}
          <Card>
            <h2 className="font-semibold border-b border-border pb-3 mb-4">Contacto Principal</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome">
                <TextInput
                  value={lead.contact_name ?? ""}
                  onChange={(v) => update("contact_name", v || null)}
                  placeholder="Ex: João Silva"
                />
              </Field>
              <Field label="Cargo">
                <ContactRoleSelect value={lead.contact_role} onChange={(v) => update("contact_role", v)} />
              </Field>
              <Field label="Telefone">
                <TextInput
                  value={lead.phone ?? ""}
                  onChange={(v) => update("phone", v || null)}
                  placeholder="Ex: 912 345 678"
                />
              </Field>
              <Field label="Email">
                <TextInput
                  value={lead.email ?? ""}
                  onChange={(v) => update("email", v || null)}
                  placeholder="Ex: joao@restaurante.pt"
                />
              </Field>
            </div>
          </Card>

          {/* Memória Comercial / Objeções */}
          <LeadObjections leadId={leadId} phone={lead.phone} />

          {/* Notas Internas */}
          <Card>
            <h2 className="font-semibold border-b border-border pb-3 mb-4">Notas Internas</h2>
            <textarea
              rows={4}
              className={`${inputCls} resize-none`}
              value={lead.notes ?? ""}
              onChange={(e) => update("notes", e.target.value || null)}
              placeholder="Notas sobre o restaurante, dores identificadas, objeções, próximos passos..."
            />
          </Card>
        </div>

        {/* Coluna Direita: Estado + Ações + Atividade (1 col) */}
        <div className="space-y-6">
          {/* Sales Intelligence & WhatsApp 1-Clique */}
          <SalesIntelCard lead={lead} proposal={proposal} />

          {/* Cartão de Estado */}
          <Card>
            <h2 className="font-semibold border-b border-border pb-3 mb-4">Estado Comercial</h2>
            <div className="space-y-4">
              <Field label="Fase do Pipeline">
                <select className={inputCls} value={lead.status} onChange={(e) => setStatus(e.target.value)}>
                  {LEAD_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Plano Recomendado">
                <select
                  className={inputCls}
                  value={lead.recommended_plan ?? ""}
                  onChange={(e) => changePlan(e.target.value)}
                >
                  <option value="">Nenhum / A definir</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.monthly !== null
                        ? ` (${p.monthly.toFixed(2).replace(".", ",")} €/mês)`
                        : " (Preço por validar)"}
                    </option>
                  ))}
                </select>
              </Field>

              {lead.needs.length > 0 && (
                <Field label="Necessidade Principal">
                  <p className="text-sm font-medium">{lead.needs.map(needLabel).join(", ")}</p>
                </Field>
              )}
            </div>
          </Card>

          <LeadTasksSection lead={lead} />
          {/* Registo de Atividade */}
          <Card>
            <h2 className="font-semibold border-b border-border pb-3 mb-4">Registar Atividade</h2>
            <form onSubmit={addActivity} className="space-y-3">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                {[
                  { id: "nota", label: "Nota" },
                  { id: "chamada", label: "Chamada" },
                  { id: "email", label: "Email" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActType(t.id)}
                    className={`rounded-md py-1 text-xs font-medium transition-colors ${
                      actType === t.id
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                className={`${inputCls} resize-none text-xs`}
                value={actNote}
                onChange={(e) => setActNote(e.target.value)}
                placeholder={
                  actType === "chamada"
                    ? "Resumo da chamada telefónica..."
                    : actType === "email"
                      ? "Resumo do email enviado/recebido..."
                      : "Escreve uma nota sobre esta lead..."
                }
              />

              <button type="submit" disabled={addingAct || !actNote.trim()} className={`${btn.primary} w-full text-xs`}>
                {addingAct ? "A registar..." : "Registar"}
              </button>
            </form>

            {/* Linha do Tempo */}
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                Histórico ({acts.length})
              </h3>

              {acts.length === 0 ? (
                <p className="text-xs text-muted-foreground py-2">Sem atividade registada.</p>
              ) : (
                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {acts.map((a) => (
                    <div key={a.id} className="text-xs border-l-2 border-primary/40 pl-3 py-1">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="font-medium capitalize">{a.type}</span>
                        <span>{fmtDate(a.created_at)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap">{a.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Modal Guardrail: Primeira Negativa não fecha CL */}
      {pendingLostStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-amber-500/50 bg-card p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="shrink-0 rounded-full bg-amber-500/20 p-2 text-amber-500">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-foreground">Primeira negativa não fecha CL</h3>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  O Manual v2 define que uma recusa inicial nunca fecha a oportunidade automaticamente.
                  <br />
                  <br />
                  Confirmas que a lead insistiu na recusa, pediu expressamente para parar o contacto ou confirmou estar
                  bem servida?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <button type="button" className={`${btn.ghost} text-xs`} onClick={() => setPendingLostStatus(false)}>
                Tentar novo ângulo
              </button>
              <button
                type="button"
                className="rounded-lg bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground transition-colors hover:bg-destructive/90"
                onClick={async () => {
                  setPendingLostStatus(false);
                  await applyStatus("nao_avancou");
                }}
              >
                Confirmar fecho perdido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
