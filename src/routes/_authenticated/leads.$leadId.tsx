import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { activitiesQ, extrasQ, leadMeetingsQ, logActivity, plansQ } from "@/lib/queries";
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
  head: () => ({ meta: [{ title: "Lead — SQV Sales Studio" }, { name: "description", content: "Diagnóstico e histórico comercial de uma lead SQV." }, { property: "og:title", content: "Lead — SQV Sales Studio" }, { property: "og:description", content: "Diagnóstico e histórico comercial de uma lead SQV." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: LeadPage,
});

function LeadPage() {
  const { leadId } = Route.useParams();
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
  if (!lead) return <p className="text-muted-foreground">A carregar…</p>;

  const setStatus = async (s: string) => { update("status", s); await logActivity(leadId, "estado", `Estado alterado para ${statusLabel(s)}`); qc.invalidateQueries({ queryKey: ["activities", leadId] }); };
  const changePlan = async (id: string) => {
    if (id === (lead.recommended_plan ?? "")) return;
    update("recommended_plan", id || null);
    const patch = proposal && id ? planChangePatch(proposal, id, plans, extras) : null;
    if (proposal && patch) {
      const { error } = await supabase.from("meetings").update(patch).eq("id", proposal.id);
      if (error) { toast.error("Não foi possível atualizar o plano da apresentação."); return; }
      // The consultant's plan replaces a plan the lead had picked on the link.
      const { data: fresh } = await supabase.from("leads").select("discovery_answers").eq("id", leadId).single();
      const answers = (fresh?.discovery_answers ?? {}) as Answers;
      if (answers[PLAN_KEY]) update("discovery_answers", { ...answers, [PLAN_KEY]: "" });
      qc.removeQueries({ queryKey: ["meeting", proposal.id] });
      for (const key of [["lead-meetings", leadId], ["meetings"]]) void qc.invalidateQueries({ queryKey: key });
    }
    await logActivity(leadId, "plano_alterado", id ? `Plano alterado para ${id} pelo comercial${patch ? " · mesmo link da proposta" : ""}` : "Plano recomendado retirado pelo comercial", proposal?.id);
    qc.invalidateQueries({ queryKey: ["activities", leadId] });
    if (patch) toast.success(`Plano ${id} aplicado à proposta. O link mantém-se.`);
  };
  const addNote = async () => { if (!note.trim()) return; await logActivity(leadId, "nota", note); setNote(""); qc.invalidateQueries({ queryKey: ["activities", leadId] }); };
  const del = async () => {
    if (!confirm("Eliminar esta lead e todas as reuniões associadas?")) return;
    await supabase.from("leads").delete().eq("id", leadId);
    qc.invalidateQueries({ queryKey: ["leads"] }); toast.success("Lead eliminada."); navigate({ to: "/leads" });
  };
  const presented = Array.from(new Set(meetings.flatMap((m) => m.modules)));

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div><Link to="/leads" className="text-sm text-muted-foreground">← Leads</Link>
          <h1 className="font-display text-3xl font-bold">{lead.restaurant || "Sem nome"}</h1>
          <p className="text-xs text-muted-foreground">{saving === "saving" ? "A guardar…" : "Alterações guardadas automaticamente"}</p></div>
        <div className="flex gap-2">
          <Link to="/preparar/$leadId" params={{ leadId }} search={{ step: 0 }} className={btn.ghost}><Pencil className="h-4 w-4" /> Diagnóstico</Link>
          {proposal
            ? <Link to="/reuniao/$meetingId" params={{ meetingId: proposal.id }} className={btn.primary}><Play className="h-4 w-4" /> Abrir apresentação</Link>
            : <Link to="/preparar/$leadId" params={{ leadId }} search={{ step: 4 }} className={btn.primary}><Play className="h-4 w-4" /> Preparar apresentação</Link>}
          <button onClick={del} className={btn.danger}><Trash2 className="h-4 w-4" /> Eliminar</button>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {proposal && <ProposalLink leadId={leadId} restaurant={lead.restaurant} meeting={proposal} status={lead.status} phone={lead.phone} onSent={(s) => { if (s !== lead.status) update("status", s); }} />}
          <LeadRadar leadId={leadId} />
          <Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Estado comercial"><select className={inputCls} value={lead.status} onChange={(e) => setStatus(e.target.value)}>{LEAD_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
              <Field label="Plano recomendado"><select aria-label="Plano recomendado" className={inputCls} value={lead.recommended_plan ?? ""} onChange={(e) => void changePlan(e.target.value)}>
                <option value="">— Sem plano —</option>
                {lead.recommended_plan && !plans.some((p) => p.id === lead.recommended_plan) && <option value={lead.recommended_plan}>{lead.recommended_plan}</option>}
                {plans.map((p) => <option key={p.id} value={p.id} disabled={!p.validated || p.monthly == null}>{p.id} — {p.name}{!p.validated || p.monthly == null ? " (preços por validar)" : ""}</option>)}
              </select></Field>
              <LogoField value={lead.logo_url} onChange={(v) => update("logo_url", v)} />
              <Field label="Contacto"><TextInput value={lead.contact_name} onChange={(v) => update("contact_name", v)} /></Field>
              <Field label="Cargo"><TextInput value={lead.contact_role} onChange={(v) => update("contact_role", v)} /></Field>
              <Field label="Email"><TextInput value={lead.email} onChange={(v) => update("email", v)} /></Field>
              <Field label="Telefone"><TextInput value={lead.phone} onChange={(v) => update("phone", v)} /></Field>
              <Field label="Próxima ação"><TextInput value={lead.next_action} onChange={(v) => update("next_action", v)} /></Field>
              <Field label="Data da próxima ação"><TextInput type="date" value={lead.next_action_date} onChange={(v) => update("next_action_date", v || null)} /></Field>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Field label="Notas internas"><textarea rows={4} className={inputCls} value={lead.notes ?? ""} onChange={(e) => update("notes", e.target.value)} /></Field>
              <Field label="Objeções"><textarea rows={4} className={inputCls} value={lead.objections ?? ""} onChange={(e) => update("objections", e.target.value)} /></Field>
            </div>
          </Card>
          <Card>
            <h2 className="font-display font-bold">Diagnóstico</h2>
            <div className="mt-3 flex flex-wrap gap-2">{lead.needs.map((n) => <span key={n} className="rounded-full bg-primary/15 px-3 py-1 text-xs text-primary">{needLabel(n)}</span>)}</div>
            <p className="mt-3 text-sm text-muted-foreground">Serviços: {lead.services.join(", ") || "—"} · Canais: {lead.channels.join(", ") || "—"}</p>
            {lead.biggest_pain && <p className="mt-2 text-sm">Dificuldade: {lead.biggest_pain}</p>}
            {lead.main_goal && <p className="mt-1 text-sm">Objetivo: {lead.main_goal}</p>}
            <p className="mt-3 text-sm text-muted-foreground">Módulos apresentados: {presented.join(", ") || "—"}</p>
          </Card>
          <Card>
            <h2 className="mb-3 font-display font-bold">Apresentações ({meetings.length})</h2>
            {meetings.map((m) => (
              <Link key={m.id} to="/reuniao/$meetingId" params={{ meetingId: m.id }} className="flex justify-between border-t border-border py-2.5 text-sm hover:text-primary">
                <span>{fmtDate(m.created_at)} · {m.selected_plan ?? "—"}{m.id === proposal?.id && <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">Proposta em vigor</span>}</span><span className="text-muted-foreground">{m.status === "concluida" ? "Concluída" : "Abrir →"}</span>
              </Link>
            ))}
          </Card>
        </div>
        <Card>
          <h2 className="font-display font-bold">Histórico de atividades</h2>
          <div className="mt-3 flex gap-2"><input className={inputCls} placeholder="Adicionar nota…" value={note} onChange={(e) => setNote(e.target.value)} /><button onClick={addNote} className={btn.primary}>Adicionar</button></div>
          <ol className="mt-5 space-y-4 border-l border-border pl-4">
            {acts.map((a) => <li key={a.id}><p className="text-sm">{a.description}</p><p className="text-xs text-muted-foreground">{fmtDate(a.created_at)}</p></li>)}
          </ol>
        </Card>
      </div>
    </div>
  );
}
