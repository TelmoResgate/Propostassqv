import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Eye, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { extrasQ, plansQ, settingsQ, useMe, type Extra, type Plan, type Settings } from "@/lib/queries";
import { Field, inputCls, PageHeader, TextInput } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { publicConditions } from "@/lib/sqv";
import { ExtraCatalog, PlanComparison } from "@/components/pricing/PlanComparison";

export const Route = createFileRoute("/_authenticated/planos")({
  head: () => ({
    meta: [
      { title: "Planos e Preços — SQV Sales Studio" },
      { name: "description", content: "Comparativo dos planos SQV, serviços adicionais e condições comerciais." },
      { property: "og:title", content: "Planos e Preços — SQV Sales Studio" },
      {
        property: "og:description",
        content: "Comparativo dos planos SQV, serviços adicionais e condições comerciais.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Planos,
});

const n = (v: string) => (v === "" ? null : Number(v.replace(",", ".")));
type Editing = { kind: "plan"; value: Plan } | { kind: "extra"; value: Extra } | { kind: "settings"; value: Settings };

function Planos() {
  const planQuery = useQuery(plansQ);
  const extraQuery = useQuery(extrasQ);
  const settingsQuery = useQuery(settingsQ);
  const plans = planQuery.data ?? [];
  const extras = extraQuery.data ?? [];
  const settings = settingsQuery.data;
  const isAdmin = !!useMe().data?.isAdmin;
  const qc = useQueryClient();
  const [editMode, setEditMode] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [highlight, setHighlight] = useState("");
  const [adding, setAdding] = useState(false);
  const canEdit = isAdmin && editMode;
  const addExtra = async () => {
    setAdding(true);
    const { data, error } = await supabase
      .from("extras")
      .insert({ id: `extra_${crypto.randomUUID()}`, name: "Novo serviço", sort: extras.length + 1 })
      .select()
      .single();
    setAdding(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await qc.invalidateQueries({ queryKey: ["extras"] });
    if (data) setEditing({ kind: "extra", value: data });
  };
  return (
    <div data-pricing-page className="mx-auto max-w-7xl pb-10">
      <PageHeader
        title="Planos e Preços"
        sub="O investimento no canal próprio do restaurante."
        actions={
          isAdmin && (
            <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1">
              <Button
                size="sm"
                variant={!editMode ? "default" : "ghost"}
                aria-pressed={!editMode}
                onClick={() => setEditMode(false)}
              >
                <Eye /> Pré-visualização
              </Button>
              <Button
                size="sm"
                variant={editMode ? "default" : "ghost"}
                aria-pressed={editMode}
                onClick={() => setEditMode(true)}
              >
                <Pencil /> Editar catálogo
              </Button>
            </div>
          )
        }
      />
      {planQuery.isError || extraQuery.isError || settingsQuery.isError ? (
        <p role="alert" className="mb-6 text-destructive">
          Não foi possível carregar todos os preços.{" "}
          <Button
            variant="link"
            onClick={() => {
              void planQuery.refetch();
              void extraQuery.refetch();
              void settingsQuery.refetch();
            }}
          >
            Tentar novamente
          </Button>
        </p>
      ) : null}
      {planQuery.isLoading ? (
        <p className="py-12 text-muted-foreground">A carregar planos…</p>
      ) : (
        <>
          {!canEdit && isAdmin && (
            <label className="mb-5 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              Plano em destaque
              <select
                aria-label="Plano em destaque"
                className="max-w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground"
                value={highlight}
                onChange={(e) => setHighlight(e.target.value)}
              >
                <option value="">Sem destaque</option>
                {plans
                  .filter((p) => p.validated)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} · {p.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <PlanComparison
            plans={canEdit ? plans : plans.filter((p) => p.validated)}
            recommendedId={highlight || null}
            conditions={settings?.commercial_conditions ?? null}
            action={
              canEdit
                ? (p) => (
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={
                          plans.find((x) => x.id === p.id)?.validated
                            ? "text-xs text-primary"
                            : "text-xs text-muted-foreground"
                        }
                      >
                        {plans.find((x) => x.id === p.id)?.validated ? "Validado" : "Não publicado"}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const row = plans.find((x) => x.id === p.id);
                          if (row) setEditing({ kind: "plan", value: row });
                        }}
                      >
                        <Pencil /> Editar {p.id}
                      </Button>
                    </div>
                  )
                : null
            }
          />
        </>
      )}
      <section className="mt-10 border-t border-border pt-8">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold">Serviços adicionais</h2>
          {canEdit && (
            <Button variant="outline" disabled={adding} onClick={() => void addExtra()}>
              <Plus /> Adicionar serviço
            </Button>
          )}
        </div>
        <ExtraCatalog
          extras={canEdit ? extras : extras.filter((e) => e.validated)}
          action={
            canEdit
              ? (e) => (
                  <Button
                    variant="ghost"
                    size="icon"
                    title={`Editar ${e.name}`}
                    aria-label={`Editar ${e.name}`}
                    onClick={() => {
                      const row = extras.find((x) => x.id === e.id);
                      if (row) setEditing({ kind: "extra", value: row });
                    }}
                  >
                    <Pencil />
                  </Button>
                )
              : null
          }
        />
      </section>
      {settings && (
        <section className="mt-10 border-t border-border pt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold">Condições comerciais</h2>
            {canEdit && (
              <Button variant="outline" size="sm" onClick={() => setEditing({ kind: "settings", value: settings })}>
                <Pencil /> Editar condições
              </Button>
            )}
          </div>
          <dl className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">IVA</dt>
              <dd className="mt-1 font-display text-2xl font-semibold">{settings.vat_rate}%</dd>
            </div>
            {canEdit && (
              <div>
                <dt className="text-sm text-muted-foreground">Desconto máximo autorizado</dt>
                <dd className="mt-1 font-display text-2xl font-semibold">{settings.max_discount}%</dd>
              </div>
            )}
          </dl>
          <p className="mt-5 max-w-4xl text-sm leading-relaxed text-muted-foreground">
            {canEdit ? settings.commercial_conditions : publicConditions(settings.commercial_conditions)}
          </p>
        </section>
      )}
      <Dialog
        open={editing != null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editing?.kind === "plan"
                ? `Editar plano ${editing.value.id}`
                : editing?.kind === "extra"
                  ? "Editar serviço adicional"
                  : "Editar condições comerciais"}
            </DialogTitle>
            <DialogDescription>Valores sem IVA.</DialogDescription>
          </DialogHeader>
          {editing?.kind === "plan" && (
            <PlanEditor key={editing.value.id} p={editing.value} onDone={() => setEditing(null)} />
          )}
          {editing?.kind === "extra" && (
            <ExtraEditor key={editing.value.id} e={editing.value} onDone={() => setEditing(null)} />
          )}
          {editing?.kind === "settings" && <Commercial s={editing.value} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PlanEditor({ p, onDone }: { p: Plan; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState(p);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Plan>(k: K, v: Plan[K]) => setF({ ...f, [k]: v });
  const save = async () => {
    setSaving(true);
    const { id, ...r } = f;
    const { error } = await supabase.from("plans").update(r).eq("id", id);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await qc.invalidateQueries({ queryKey: ["plans"] });
    toast.success(`Plano ${id} guardado.`);
    onDone();
  };
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Field label="Nome">
        <TextInput required value={f.name} onChange={(v) => set("name", v)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Adesão (€)">
          <TextInput type="number" step="0.01" min="0" value={f.setup_fee} onChange={(v) => set("setup_fee", n(v))} />
        </Field>
        <Field label="Mensalidade (€)">
          <TextInput type="number" step="0.01" min="0" value={f.monthly} onChange={(v) => set("monthly", n(v))} />
        </Field>
        <Field label="Trimestral (€)">
          <TextInput type="number" step="0.01" min="0" value={f.quarterly} onChange={(v) => set("quarterly", n(v))} />
        </Field>
        <Field label="Nota trimestral">
          <TextInput value={f.quarterly_note} onChange={(v) => set("quarterly_note", v)} />
        </Field>
      </div>
      <Field label="Funcionalidades (uma por linha)">
        <textarea
          rows={7}
          className={inputCls}
          value={f.features.join("\n")}
          onChange={(e) => set("features", e.target.value.split("\n"))}
        />
      </Field>
      <Field label="Condições comerciais">
        <textarea
          rows={3}
          className={inputCls}
          value={f.conditions ?? ""}
          onChange={(e) => set("conditions", e.target.value)}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={f.validated} onChange={(e) => set("validated", e.target.checked)} /> Preços
        validados
      </label>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          <Save />
          {saving ? "A guardar…" : "Guardar plano"}
        </Button>
      </div>
    </form>
  );
}

function ExtraEditor({ e, onDone }: { e: Extra; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState(e);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Extra>(k: K, v: Extra[K]) => setF({ ...f, [k]: v });

  const save = async () => {
    setBusy(true);
    const { id, ...r } = f;
    const { error } = await supabase.from("extras").update(r).eq("id", id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await qc.invalidateQueries({ queryKey: ["extras"] });
    toast.success("Serviço guardado.");
    onDone();
  };

  const del = async () => {
    if (!confirm(`Eliminar ${e.name}?`)) return;
    setBusy(true);
    const { error } = await supabase.from("extras").delete().eq("id", e.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await qc.invalidateQueries({ queryKey: ["extras"] });
    toast.success("Serviço eliminado.");
    onDone();
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Field label="Nome">
        <TextInput required value={f.name} onChange={(v) => set("name", v)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Preço (€)">
          <TextInput type="number" step="0.01" min="0" value={f.price} onChange={(v) => set("price", n(v))} />
        </Field>
        <Field label="Unidade">
          <TextInput value={f.unit} onChange={(v) => set("unit", v)} />
        </Field>
      </div>
      <Field label="Tipo de cobrança">
        <select
          className={inputCls}
          value={(f as Record<string, any>)["billing_type"] ?? "por_nif"}
          onChange={(event) => set("billing_type" as any, event.target.value)}
        >
          <option value="por_nif">Por NIF (mensal) — ex: QR Code Mesa, Reservas, Entregas SQV</option>
          <option value="loja_ou_marca">Por Loja Física adicional ou Marca Virtual (mensal) — ex: SQV Multi</option>
          <option value="loja_fisica">Por Localização Física adicional (mensal) — ex: QR Code Multi</option>
          <option value="pagamento_unico">Pagamento Único / Adesão (por quantidade) — ex: Sessão Fotográfica</option>
        </select>
      </Field>
      <Field label="Descrição">
        <textarea
          rows={3}
          className={inputCls}
          value={f.description ?? ""}
          onChange={(event) => set("description", event.target.value)}
        />
      </Field>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={(f as Record<string, any>)["is_promo"] ?? false}
            onChange={(e) => set("is_promo" as keyof Extra, e.target.checked as any)}
            className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
          />
          <span>Campanha: Incluir como oferta no 1.º ano</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.validated} onChange={(event) => set("validated", event.target.checked)} />{" "}
          Validado
        </label>
      </div>
      <div className="flex flex-wrap justify-between gap-2 pt-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={() => void del()} className="text-destructive">
          <Trash2 /> Eliminar
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onDone}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            <Save /> Guardar serviço
          </Button>
        </div>
      </div>
    </form>
  );
}

function Commercial({ s, onDone }: { s: Settings; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState(s);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("app_settings")
      .update({ vat_rate: f.vat_rate, max_discount: f.max_discount, commercial_conditions: f.commercial_conditions })
      .eq("id", 1);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await qc.invalidateQueries({ queryKey: ["settings"] });
    toast.success("Condições guardadas.");
    onDone();
  };
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="IVA (%)">
          <TextInput
            type="number"
            step="0.01"
            value={f.vat_rate}
            onChange={(v) => setF({ ...f, vat_rate: Number(v) })}
          />
        </Field>
        <Field label="Desconto máximo autorizado (%)">
          <TextInput
            type="number"
            step="0.01"
            value={f.max_discount}
            onChange={(v) => setF({ ...f, max_discount: Number(v) })}
          />
        </Field>
      </div>
      <Field label="Condições gerais">
        <textarea
          rows={5}
          className={inputCls}
          value={f.commercial_conditions ?? ""}
          onChange={(e) => setF({ ...f, commercial_conditions: e.target.value })}
        />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={saving}>
          <Save /> Guardar condições
        </Button>
      </div>
    </form>
  );
}
