import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AlertCircle, Bot, MessageSquare, Pencil, Play, Send, Trash2, User } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { activitiesQ, extrasQ, leadMeetingsQ, logActivity, plansQ } from "@/lib/queries";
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
  validateSearch: (search: Record<string, unknown>): { c?: string } => typeof search["c"] === "string" ? { c: search["c"] } : {},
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
  const [note, setNote] = useState("");
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  // Consulta das conversas do Clone AI desta lead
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

  const activeConv = conversations.find((conversation) => conversation.id === c) ?? conversations.find(hasPendingQuestion) ?? conversations[0] ?? null;

  // Consulta das mensagens da conversa ativa
  const { data: messages = [], refetch: refetchMessages } = useQuery({
    queryKey: ["clone-messages", activeConv?.id],
    queryFn: async () => {
      if (!activeConv?.id) return [];
      const { data, error } = await supabase
        .from("proposal_messages")
        .select("id, role, content, created_at")
        .eq("conversation_id", activeConv.id)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!activeConv?.id,
    refetchInterval: 3000,
  });

  if (!lead) return <p className="text-muted-foreground">A carregar…</p>;

  // Alternar entre assumir manualmente ou deixar o Clone no automático
  const toggleManualTakeover = async () => {
    if (!activeConv) return;
    const nextManual = !activeConv.manual;
    const { error } = await supabase
      .from("proposal_conversations")
      .update({ manual: nextManual })
      .eq("id", activeConv.id);
    if (error) {
      toast.error("Erro ao alterar controlo da conversa.");
      return;
    }
    toast.success(nextManual ? "Assumiu a conversa. O Clone está em pausa." : "Clone AI reativado.");
    void refetchConversations();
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

  const setStatus = async (s: string) => {
    update("status", s);
    await logActivity(leadId, "estado", `Estado alterado para ${statusLabel(s)}`);
    qc.invalidateQueries({ queryKey: ["activities", leadId] });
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
      const answers = (fresh?.discovery_answers ?? {}) as Answers;
      if (answers[PLAN_KEY]) update("discovery_answers", { ...answers, [PLAN_KEY]: "" });
      qc.removeQueries({ queryKey: ["meeting", proposal.id] });
      for (const key of [["lead-meetings", leadId], ["meetings"]]) void qc.invalidateQueries({ queryKey: key });
    }
    await logActivity(
      leadId,
      "plano_alterado",
      id
        ? `Plano alterado para ${id} pelo comercial${patch ? " · mesmo link da proposta" : ""}`
        : "Plano recomendado retirado pelo comercial",
      proposal?.id,
    );
    qc.invalidateQueries({ queryKey: ["activities", leadId] });
    if (patch) toast.success(`Plano ${id} aplicado à proposta. O link mantém-se.`);
  };

  const addNote = async () => {
    if (!note.trim()) return;
    await logActivity(leadId, "nota", note);
    setNote("");
    qc.invalidateQueries({ queryKey: ["activities", leadId] });
  };

  const del = async () => {
    if (!confirm("Eliminar esta lead e todas as reuniões associadas?")) return;
    await supabase.from("leads").delete().eq("id", leadId);
    qc.invalidateQueries({ queryKey: ["leads"] });
    toast.success("Lead eliminada.");
    navigate({ to: "/leads" });
  };

  const presented = Array.from(new Set(meetings.flatMap((m) => m.modules)));

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to="/leads" className="text-sm text-muted-foreground">
            ← Leads
          </Link>
          <h1 className="font-display text-3xl font-bold">{lead.restaurant || "Sem nome"}</h1>
          <p className="text-xs text-muted-foreground">
            {saving === "saving" ? "A guardar…" : "Alterações guardadas automaticamente"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/preparar/$leadId" params={{ leadId }} search={{ step: 0 }} className={btn.ghost}>
            <Pencil className="h-4 w-4" /> Diagnóstico
          </Link>
          {proposal ? (
            <Link to="/reuniao/$meetingId" params={{ meetingId: proposal.id }} className={btn.primary}>
              <Play className="h-4 w-4" /> Abrir apresentação
            </Link>
          ) : (
            <Link to="/preparar/$leadId" params={{ leadId }} search={{ step: 4 }} className={btn.primary}>
              <Play className="h-4 w-4" /> Preparar apresentação
            </Link>
          )}
          <button onClick={del} className={btn.danger}>
            <Trash2 className="h-4 w-4" /> Eliminar
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {proposal && (
            <ProposalLink
              leadId={leadId}
              restaurant={lead.restaurant}
              meeting={proposal}
              status={lead.status}
              phone={lead.phone}
              onSent={(s) => {
                if (s !== lead.status) update("status", s);
              }}
            />
          )}

          {/* PAINEL DO CLONE AI: Conversa, Alertas e Assunção Manual */}
          <section id="clone-chat" className="scroll-mt-6">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-primary" />
                <h2 className="font-display font-bold">Conversa com o Clone AI</h2>
                {activeConv?.manual && (
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-500">
                    Em direto (Assumido por ti)
                  </span>
                )}
                {!activeConv?.manual && activeConv && (
                  <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary">
                    Clone Automático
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

            {conversations.length > 1 && <div className="mt-3">
              <label htmlFor="clone-conversation" className="text-sm text-muted-foreground">Conversa</label>
              <select id="clone-conversation" value={activeConv?.id ?? ""} className={inputCls}
                onChange={(event) => { setReplyText(""); void navigate({ to: "/leads/$leadId", params: { leadId }, search: { c: event.target.value }, hash: "clone-chat" }); }}>
                {conversations.map((conversation) => <option key={conversation.id} value={conversation.id}>
                  {hasPendingQuestion(conversation) ? "Pendente · " : ""}{fmtDate(conversation.updated_at)} · {conversation.id.slice(0, 8)}
                </option>)}
              </select>
            </div>}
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
                    O Clone respondeu que ias verificar. Podes responder diretamente abaixo.
                  </p>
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
                      <div className="mb-1 flex items-center gap-1 text-[10px] opacity-75 font-semibold">
                        {isUser ? (
                          <>
                            <User className="h-3 w-3" /> {lead.contact_name || lead.restaurant || "Lead"}
                          </>
                        ) : isTelmo ? (
                          <>
                            <User className="h-3 w-3 text-amber-500" /> Tu (Telmo Resgate)
                          </>
                        ) : (
                          <>
                            <Bot className="h-3 w-3 text-primary" /> Telmo (Clone AI)
                          </>
                        )}
                        <span className="ml-auto font-normal opacity-60">
                          {new Date(m.created_at).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    </div>
                  );
                })
              )}
            </div>

            {/* Campo de Envio de Resposta Manual */}
            {activeConv && (
              <div className="mt-3 flex gap-2">
                <input
                  className={inputCls}
                  placeholder={
                    activeConv.manual
                      ? "Escreve a tua resposta direta à lead…"
                      : "Escreve aqui para assumir e responder à lead…"
                  }
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendManualReply();
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={!replyText.trim() || sendingReply}
                  onClick={() => void sendManualReply()}
                  className={btn.primary}
                >
                  <Send className="h-4 w-4" /> {sendingReply ? "…" : "Responder"}
                </button>
              </div>
            )}
          </Card>
          </section>

          <LeadRadar leadId={leadId} />

          <Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Estado comercial">
                <select className={inputCls} value={lead.status} onChange={(e) => setStatus(e.target.value)}>
                  {LEAD_STATUSES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Plano recomendado">
                <select
                  aria-label="Plano recomendado"
                  className={inputCls}
                  value={lead.recommended_plan ?? ""}
                  onChange={(e) => void changePlan(e.target.value)}
                >
                  <option value="">— Sem plano —</option>
                  {lead.recommended_plan && !plans.some((p) => p.id === lead.recommended_plan) && (
                    <option value={lead.recommended_plan}>{lead.recommended_plan}</option>
                  )}
                  {plans.map((p) => (
                    <option key={p.id} value={p.id} disabled={!p.validated || p.monthly == null}>
                      {p.id} — {p.name}
                      {!p.validated || p.monthly == null ? " (preços por validar)" : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <LogoField value={lead.logo_url} onChange={(v) => update("logo_url", v)} />
              <Field label="Contacto">
                <TextInput value={lead.contact_name} onChange={(v) => update("contact_name", v)} />
              </Field>
              <Field label="Cargo">
                <TextInput value={lead.contact_role} onChange={(v) => update("contact_role", v)} />
              </Field>
              <Field label="Email">
                <TextInput value={lead.email} onChange={(v) => update("email", v)} />
              </Field>
              <Field label="Telefone">
                <TextInput value={lead.phone} onChange={(v) => update("phone", v)} />
              </Field>
              <Field label="Próxima ação">
                <TextInput value={lead.next_action} onChange={(v) => update("next_action", v)} />
              </Field>
              <Field label="Data da próxima ação">
                <TextInput
                  type="date"
                  value={lead.next_action_date}
                  onChange={(v) => update("next_action_date", v || null)}
                />
              </Field>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Field label="Notas internas">
                <textarea
                  rows={4}
                  className={inputCls}
                  value={lead.notes ?? ""}
                  onChange={(e) => update("notes", e.target.value)}
                />
              </Field>
              <Field label="Objeções">
                <textarea
                  rows={4}
                  className={inputCls}
                  value={lead.objections ?? ""}
                  onChange={(e) => update("objections", e.target.value)}
                />
              </Field>
            </div>
          </Card>

          <Card>
            <h2 className="font-display font-bold">Diagnóstico</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {lead.needs.map((n) => (
                <span key={n} className="rounded-full bg-primary/15 px-3 py-1 text-xs text-primary">
                  {needLabel(n)}
                </span>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              Serviços: {lead.services.join(", ") || "—"} · Canais: {lead.channels.join(", ") || "—"}
            </p>
            {lead.biggest_pain && <p className="mt-2 text-sm">Dificuldade: {lead.biggest_pain}</p>}
            {lead.main_goal && <p className="mt-1 text-sm">Objetivo: {lead.main_goal}</p>}
            <p className="mt-3 text-sm text-muted-foreground">Módulos apresentados: {presented.join(", ") || "—"}</p>
          </Card>

          <Card>
            <h2 className="mb-3 font-display font-bold">Apresentações ({meetings.length})</h2>
            {meetings.map((m) => (
              <Link
                key={m.id}
                to="/reuniao/$meetingId"
                params={{ meetingId: m.id }}
                className="flex justify-between border-t border-border py-2.5 text-sm hover:text-primary"
              >
                <span>
                  {fmtDate(m.created_at)} · {m.selected_plan ?? "—"}
                  {m.id === proposal?.id && (
                    <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">
                      Proposta em vigor
                    </span>
                  )}
                </span>
                <span className="text-muted-foreground">{m.status === "concluida" ? "Concluída" : "Abrir →"}</span>
              </Link>
            ))}
          </Card>
        </div>

        <Card>
          <h2 className="font-display font-bold">Histórico de atividades</h2>
          <div className="mt-3 flex gap-2">
            <input
              className={inputCls}
              placeholder="Adicionar nota…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <button onClick={addNote} className={btn.primary}>
              Adicionar
            </button>
          </div>
          <ol className="mt-5 space-y-4 border-l border-border pl-4">
            {acts.map((a) => (
              <li key={a.id}>
                <p className="text-sm">{a.description}</p>
                <p className="text-xs text-muted-foreground">{fmtDate(a.created_at)}</p>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
