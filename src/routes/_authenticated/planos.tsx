import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { extrasQ, plansQ, settingsQ, useMe, type Extra, type Plan, type Settings } from "@/lib/queries";
import { btn, Card, Field, inputCls, PageHeader, TextInput } from "@/components/kit";

export const Route = createFileRoute("/_authenticated/planos")({
  head: () => ({ meta: [{ title: "Planos e Preços — SQV Sales Studio" }, { name: "description", content: "Planos, preços e condições comerciais do SQV." }, { property: "og:title", content: "Planos e Preços — SQV Sales Studio" }, { property: "og:description", content: "Planos, preços e condições comerciais do SQV." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Planos,
});

const n = (v: string) => (v === "" ? null : Number(v.replace(",", ".")));

function Planos() {
  const plans = useQuery(plansQ).data ?? [];
  const extras = useQuery(extrasQ).data ?? [];
  const settings = useQuery(settingsQ).data;
  const isAdmin = !!useMe().data?.isAdmin;
  const qc = useQueryClient();
  const addExtra = async () => { await supabase.from("extras").insert({ id: `extra_${Date.now().toString(36)}`, name: "Novo serviço", sort: extras.length + 1 }); qc.invalidateQueries({ queryKey: ["extras"] }); };
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Planos e Preços" sub="Valores sem IVA. Só preços marcados como validados aparecem à lead." />
      <fieldset disabled={!isAdmin}>
        <div className="grid gap-4 lg:grid-cols-3">{plans.map((p) => <PlanEditor key={p.id} p={p} />)}</div>
        <div className="mb-4 mt-10 flex items-center justify-between"><h2 className="font-display text-xl font-bold">Serviços adicionais</h2>{isAdmin && <button className={btn.ghost} onClick={addExtra}><Plus className="h-4 w-4" /> Adicionar</button>}</div>
        <div className="grid gap-4 md:grid-cols-2">{extras.map((e) => <ExtraEditor key={e.id} e={e} />)}</div>
        {settings && <Commercial s={settings} />}
      </fieldset>
      {!isAdmin && <p className="mt-4 text-sm text-muted-foreground">Apenas administradores podem alterar valores.</p>}
    </div>
  );
}

function PlanEditor({ p }: { p: Plan }) {
  const qc = useQueryClient();
  const [f, setF] = useState(p);
  const set = <K extends keyof Plan>(k: K, v: Plan[K]) => setF({ ...f, [k]: v });
  const save = async () => { const { id, ...r } = f; const { error } = await supabase.from("plans").update(r).eq("id", id); if (error) { toast.error(error.message); return; } qc.invalidateQueries({ queryKey: ["plans"] }); toast.success(`Plano ${id} guardado.`); };
  return (
    <Card className="space-y-3">
      <p className="font-display text-2xl font-bold text-primary">{f.id}</p>
      <Field label="Nome"><TextInput value={f.name} onChange={(v) => set("name", v)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Adesão (€)"><TextInput type="number" value={f.setup_fee} onChange={(v) => set("setup_fee", n(v))} /></Field>
        <Field label="Mensalidade (€)"><TextInput type="number" value={f.monthly} onChange={(v) => set("monthly", n(v))} /></Field>
        <Field label="Trimestral (€)"><TextInput type="number" value={f.quarterly} onChange={(v) => set("quarterly", n(v))} /></Field>
        <Field label="Nota trimestral"><TextInput value={f.quarterly_note} onChange={(v) => set("quarterly_note", v)} /></Field>
      </div>
      <Field label="Funcionalidades (uma por linha)"><textarea rows={5} className={inputCls} value={f.features.join("\n")} onChange={(e) => set("features", e.target.value.split("\n"))} /></Field>
      <Field label="Condições comerciais"><textarea rows={2} className={inputCls} value={f.conditions ?? ""} onChange={(e) => set("conditions", e.target.value)} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.validated} onChange={(e) => set("validated", e.target.checked)} /> Preços validados</label>
      <button onClick={save} className={`${btn.primary} w-full`}>Guardar</button>
    </Card>
  );
}

function ExtraEditor({ e }: { e: Extra }) {
  const qc = useQueryClient();
  const [f, setF] = useState(e);
  const set = <K extends keyof Extra>(k: K, v: Extra[K]) => setF({ ...f, [k]: v });
  const save = async () => { const { id, ...r } = f; await supabase.from("extras").update(r).eq("id", id); qc.invalidateQueries({ queryKey: ["extras"] }); toast.success("Guardado."); };
  const del = async () => { if (!confirm("Eliminar?")) return; await supabase.from("extras").delete().eq("id", e.id); qc.invalidateQueries({ queryKey: ["extras"] }); };
  return (
    <Card className="grid grid-cols-2 gap-3">
      <Field label="Nome"><TextInput value={f.name} onChange={(v) => set("name", v)} /></Field>
      <div className="grid grid-cols-2 gap-2"><Field label="Preço (€)"><TextInput type="number" value={f.price} onChange={(v) => set("price", n(v))} /></Field><Field label="Unidade"><TextInput value={f.unit} onChange={(v) => set("unit", v)} /></Field></div>
      <Field label="Descrição" className="col-span-2"><TextInput value={f.description} onChange={(v) => set("description", v)} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.validated} onChange={(ev) => set("validated", ev.target.checked)} /> Validado</label>
      <div className="flex justify-end gap-2"><button onClick={del} className={btn.danger}><Trash2 className="h-4 w-4" /></button><button onClick={save} className={btn.primary}>Guardar</button></div>
    </Card>
  );
}

function Commercial({ s }: { s: Settings }) {
  const qc = useQueryClient();
  const [f, setF] = useState(s);
  useEffect(() => setF(s), [s]);
  const save = async () => { await supabase.from("app_settings").update({ vat_rate: f.vat_rate, max_discount: f.max_discount, commercial_conditions: f.commercial_conditions }).eq("id", 1); qc.invalidateQueries({ queryKey: ["settings"] }); toast.success("Condições guardadas."); };
  return (
    <Card className="mt-10 grid gap-4 md:grid-cols-3">
      <h2 className="font-display text-xl font-bold md:col-span-3">Condições comerciais</h2>
      <Field label="IVA (%)"><TextInput type="number" value={f.vat_rate} onChange={(v) => setF({ ...f, vat_rate: Number(v) })} /></Field>
      <Field label="Desconto máximo autorizado (%)"><TextInput type="number" value={f.max_discount} onChange={(v) => setF({ ...f, max_discount: Number(v) })} /></Field>
      <Field label="Condições gerais"><TextInput value={f.commercial_conditions} onChange={(v) => setF({ ...f, commercial_conditions: v })} /></Field>
      <div className="md:col-span-3"><button onClick={save} className={btn.primary}>Guardar</button></div>
    </Card>
  );
}
