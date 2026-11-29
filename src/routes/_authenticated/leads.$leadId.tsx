import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pencil, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { activitiesQ, logActivity } from "@/lib/queries";
import { useLeadDraft } from "@/lib/useLeadDraft";
import { LEAD_STATUSES, needLabel, statusLabel } from "@/lib/sqv";
import { LeadRadar } from "@/components/lead/LeadRadar";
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
  const meetings = useQuery({ queryKey: ["lead-meetings", leadId], queryFn: async () => (await supabase.from("meetings").select("*").eq("lead_id", leadId).order("created_at", { ascending: false })).data ?? [] }).data ?? [];
  const [note, setNote] = useState("");
  if (!lead) return <p className="text-muted-foreground">A carregar…</p>;

  const setStatus = async (s: string) => { update("status", s); await logActivity(leadId, "estado", `Estado alterado para ${statusLabel(s)}`); qc.invalidateQueries({ queryKey: ["activities", leadId] }); };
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
          <Link to="/preparar/$leadId" params={{ leadId }} search={{ step: 4 }} className={btn.primary}><Play className="h-4 w-4" /> Nova reunião</Link>
          <button onClick={del} className={btn.danger}><Trash2 className="h-4 w-4" /> Eliminar</button>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <LeadRadar leadId={leadId} />
          <Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Estado comercial"><select className={inputCls} value={lead.status} onChange={(e) => setStatus(e.target.value)}>{LEAD_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
              <Field label="Plano recomendado"><TextInput value={lead.recommended_plan} onChange={(v) => update("recommended_plan", v)} /></Field>
              <Field label="Logótipo do restaurante (URL)"><TextInput type="url" placeholder="https://" value={lead.logo_url} onChange={(v) => update("logo_url", v || null)} /></Field>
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
            <h2 className="mb-3 font-display font-bold">Reuniões ({meetings.length})</h2>
            {meetings.map((m) => (
              <Link key={m.id} to="/reuniao/$meetingId" params={{ meetingId: m.id }} className="flex justify-between border-t border-border py-2.5 text-sm hover:text-primary">
                <span>{fmtDate(m.created_at)} · {m.selected_plan ?? "—"}</span><span className="text-muted-foreground">{m.status === "concluida" ? "Concluída" : "Retomar →"}</span>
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
