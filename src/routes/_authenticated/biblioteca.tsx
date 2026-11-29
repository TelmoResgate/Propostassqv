import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { modulesQ, useMe, type Media, type ModuleRow } from "@/lib/queries";
import { NEEDS } from "@/lib/sqv";
import { btn, Card, Chips, Field, inputCls, PageHeader, TextInput, toggle } from "@/components/kit";

export const Route = createFileRoute("/_authenticated/biblioteca")({
  head: () => ({ meta: [{ title: "Biblioteca de Funcionalidades — SQV Sales Studio" }, { name: "description", content: "Biblioteca de funcionalidades para apresentações comerciais SQV." }, { property: "og:title", content: "Biblioteca de Funcionalidades — SQV Sales Studio" }, { property: "og:description", content: "Biblioteca de funcionalidades para apresentações comerciais SQV." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Biblioteca,
});

function Biblioteca() {
  const mods = useQuery(modulesQ).data ?? [];
  const isAdmin = useMe().data?.isAdmin;
  const qc = useQueryClient();
  const [sel, setSel] = useState<ModuleRow | null>(null);
  const create = async () => {
    const id = `modulo_${Date.now().toString(36)}`;
    const { data } = await supabase.from("modules").insert({ id, title: "Novo módulo", sort: mods.length + 1 }).select().single();
    qc.invalidateQueries({ queryKey: ["modules"] }); if (data) setSel(data);
  };
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Biblioteca de Funcionalidades" sub="Módulos independentes usados nas apresentações." actions={isAdmin && <button className={btn.primary} onClick={create}><Plus className="h-4 w-4" /> Novo módulo</button>} />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-2">
          {mods.map((m) => (
            <button key={m.id} onClick={() => setSel(m)} className={`w-full rounded-xl border p-4 text-left ${sel?.id === m.id ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/40"}`}>
              <p className="text-xs uppercase tracking-wider text-primary">{m.kicker}</p><p className="font-medium">{m.title}</p>
              {!m.active && <p className="text-xs text-muted-foreground">Inativo</p>}
            </button>
          ))}
        </div>
        {sel ? <Editor key={sel.id} m={sel} canEdit={!!isAdmin} onDone={() => setSel(null)} /> : <Card><p className="text-muted-foreground">Selecione um módulo para ver ou editar.</p></Card>}
      </div>
    </div>
  );
}

function Editor({ m, canEdit, onDone }: { m: ModuleRow; canEdit: boolean; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState(m);
  const [media, setMedia] = useState<Media[]>((m.media as Media[]) ?? []);
  const [links, setLinks] = useState<Media[]>((m.links as Media[]) ?? []);
  const set = <K extends keyof ModuleRow>(k: K, v: ModuleRow[K]) => setF({ ...f, [k]: v });
  const save = async () => {
    const { id, ...rest } = f;
    const { error } = await supabase.from("modules").update({ ...rest, media, links }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["modules"] }); toast.success("Módulo guardado.");
  };
  const del = async () => { if (!confirm("Eliminar módulo?")) return; await supabase.from("modules").delete().eq("id", m.id); qc.invalidateQueries({ queryKey: ["modules"] }); onDone(); };
  return (
    <Card>
      <fieldset disabled={!canEdit} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Título"><TextInput value={f.title} onChange={(v) => set("title", v)} /></Field>
          <Field label="Etiqueta"><TextInput value={f.kicker} onChange={(v) => set("kicker", v)} /></Field>
        </div>
        <Field label="Descrição"><textarea rows={2} className={inputCls} value={f.description ?? ""} onChange={(e) => set("description", e.target.value)} /></Field>
        <Field label="Benefícios (um por linha)"><textarea rows={6} className={inputCls} value={f.benefits.join("\n")} onChange={(e) => set("benefits", e.target.value.split("\n"))} /></Field>
        <Field label="Necessidades que resolve (para recomendação)"><Chips options={[...NEEDS]} selected={f.needs} onToggle={(v) => set("needs", toggle(f.needs, v))} /></Field>
        <Field label="Planos compatíveis"><Chips options={["S1", "S2", "S3"].map((x) => ({ id: x, label: x }))} selected={f.compatible_plans} onToggle={(v) => set("compatible_plans", toggle(f.compatible_plans, v))} /></Field>
        <MediaList title="Imagens e vídeos (URL de captura de ecrã, YouTube, Vimeo ou MP4)" items={media} setItems={setMedia} types={["image", "video"]} />
        <MediaList title="Ligações externas" items={links} setItems={setLinks} types={["link"]} />
        <div className="flex items-center gap-6">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> Ativo</label>
          <label className="flex items-center gap-2 text-sm">Ordem <input type="number" className={`${inputCls} w-20`} value={f.sort} onChange={(e) => set("sort", Number(e.target.value))} /></label>
        </div>
      </fieldset>
      {canEdit ? (
        <div className="mt-6 flex justify-between"><button onClick={del} className={btn.danger}><Trash2 className="h-4 w-4" /> Eliminar</button><button onClick={save} className={btn.primary}>Guardar</button></div>
      ) : <p className="mt-4 text-xs text-muted-foreground">Apenas administradores podem editar.</p>}
    </Card>
  );
}

function MediaList({ title, items, setItems, types }: { title: string; items: Media[]; setItems: (m: Media[]) => void; types: Media["type"][] }) {
  const upd = (i: number, p: Partial<Media>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <Field label={title}>
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="flex gap-2">
            {types.length > 1 && <select className={`${inputCls} w-28`} value={it.type} onChange={(e) => upd(i, { type: e.target.value as Media["type"] })}>{types.map((t) => <option key={t} value={t}>{t === "image" ? "Imagem" : "Vídeo"}</option>)}</select>}
            <input className={inputCls} placeholder="https://" value={it.url} onChange={(e) => upd(i, { url: e.target.value })} />
            <input className={`${inputCls} w-48`} placeholder="Legenda" value={it.caption ?? ""} onChange={(e) => upd(i, { caption: e.target.value })} />
            <button type="button" onClick={() => setItems(items.filter((_, j) => j !== i))} className="px-2 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        <button type="button" onClick={() => setItems([...items, { type: types[0] ?? "link", url: "" }])} className={btn.ghost}><Plus className="h-4 w-4" /> Adicionar</button>
      </div>
    </Field>
  );
}
