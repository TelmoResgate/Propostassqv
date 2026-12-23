import { ChevronDown, ChevronUp, Plus, Trash2, Upload, X } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { modulesQ, settingsQ, useMe, type Media, type ModuleRow } from "@/lib/queries";
import { isHttpsUrl, parseVideoUrl, resolveVideoSource, uploadModuleMedia } from "@/lib/media-url";
import { NEEDS, normalizeCalc } from "@/lib/sqv";
import { btn, Card, Chips, Field, inputCls, PageHeader, TextInput, toggle } from "@/components/kit";
import { ModuleSlide, type DeckData, type DeckModule, type StatItem } from "@/components/presentation/Slide";

// Tipos locais: os tipos gerados do Supabase ainda não têm estas colunas (não editar types.ts à mão).
type ModuleWithMedia = ModuleRow & {
  preview_url?: string | null;
  video_url?: string | null;
  video_path?: string | null;
};

type SettingsWithReviewVideo = {
  review_video_url?: string | null;
  review_video_path?: string | null;
};

export const Route = createFileRoute("/_authenticated/biblioteca")({
  head: () => ({
    meta: [
      { title: "Biblioteca de Funcionalidades — SQV Sales Studio" },
      { name: "description", content: "Biblioteca de funcionalidades para apresentações comerciais SQV." },
      { property: "og:title", content: "Biblioteca de Funcionalidades — SQV Sales Studio" },
      { property: "og:description", content: "Biblioteca de funcionalidades para apresentações comerciais SQV." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Biblioteca,
});

function Biblioteca() {
  const mods = useQuery(modulesQ).data ?? [];
  const isAdmin = useMe().data?.isAdmin;
  const qc = useQueryClient();
  const [sel, setSel] = useState<ModuleRow | null>(null);
  const create = async () => {
    const id = `modulo_${Date.now().toString(36)}`;
    const { data } = await supabase
      .from("modules")
      .insert({ id, title: "Novo módulo", sort: mods.length + 1 })
      .select()
      .single();
    qc.invalidateQueries({ queryKey: ["modules"] });
    if (data) setSel(data);
  };
  const reorder = async (index: number, dir: "up" | "down", e: React.MouseEvent) => {
    e.stopPropagation();
    const targetIdx = dir === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= mods.length) return;
    const current = mods[index];
    const target = mods[targetIdx];
    if (!current || !target) return;

    const currentSort = current.sort ?? index + 1;
    const targetSort = target.sort ?? targetIdx + 1;
    const newCurrentSort = currentSort === targetSort ? (dir === "up" ? targetSort - 1 : targetSort + 1) : targetSort;
    const newTargetSort = currentSort;

    await Promise.all([
      supabase.from("modules").update({ sort: newCurrentSort }).eq("id", current.id),
      supabase.from("modules").update({ sort: newTargetSort }).eq("id", target.id),
    ]);
    qc.invalidateQueries({ queryKey: ["modules"] });
  };
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Biblioteca de Funcionalidades"
        sub="Módulos independentes usados nas apresentações."
        actions={
          isAdmin && (
            <button className={btn.primary} onClick={create}>
              <Plus className="h-4 w-4" /> Novo módulo
            </button>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-2">
          {mods.map((m, idx) => (
            <div
              key={m.id}
              role="button"
              tabIndex={0}
              onClick={() => setSel(m)}
              onKeyDown={(e) => e.key === "Enter" && setSel(m)}
              className={`group flex items-center justify-between rounded-xl border p-4 text-left cursor-pointer transition-colors ${
                sel?.id === m.id ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/40"
              }`}
            >
              <div className="min-w-0 flex-1 pr-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                    #{idx + 1}
                  </span>
                  <p className="text-xs uppercase tracking-wider text-primary truncate">{m.kicker}</p>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <p className="font-medium truncate">{m.title}</p>
                  {m.is_required && (
                    <span className="shrink-0 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                      Obrigatório
                    </span>
                  )}
                </div>
                {!m.active && <p className="text-xs text-muted-foreground">Inativo</p>}
              </div>

              {isAdmin && (
                <div className="flex flex-col gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={(e) => reorder(idx, "up", e)}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-20 disabled:hover:bg-transparent"
                    title="Subir slide"
                    aria-label={`Subir slide ${m.title}`}
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === mods.length - 1}
                    onClick={(e) => reorder(idx, "down", e)}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-20 disabled:hover:bg-transparent"
                    title="Descer slide"
                    aria-label={`Descer slide ${m.title}`}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {sel ? (
          <Editor key={sel.id} m={sel} canEdit={!!isAdmin} onDone={() => setSel(null)} />
        ) : (
          <Card>
            <p className="text-muted-foreground">Selecione um módulo para ver ou editar.</p>
          </Card>
        )}
      </div>

      <div className="mt-8">
        <ReviewVideoCard canEdit={!!isAdmin} />
      </div>
    </div>
  );
}

function Editor({ m, canEdit, onDone }: { m: ModuleRow; canEdit: boolean; onDone: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<ModuleWithMedia>(m as ModuleWithMedia);
  const [media, setMedia] = useState<Media[]>((m.media as Media[]) ?? []);
  const [links, setLinks] = useState<Media[]>((m.links as Media[]) ?? []);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [previewWithLeadData, setPreviewWithLeadData] = useState(false);
  const set = <K extends keyof ModuleWithMedia>(k: K, v: ModuleWithMedia[K]) => setF({ ...f, [k]: v });
  const layout = (f.layout as DeckModule["layout"]) || "lista";
  const stats: StatItem[] = Array.isArray(f.stats) ? (f.stats as unknown as StatItem[]) : [];
  const setStats = (next: StatItem[]) => set("stats", next as unknown as ModuleRow["stats"]);
  const updateStat = (index: number, patch: Partial<StatItem>) =>
    setStats(stats.map((stat, i) => (i === index ? { ...stat, ...patch } : stat)));
  const previewModule: DeckModule = {
    id: f.id,
    kicker: f.kicker,
    title: f.title,
    description: f.description,
    benefits: f.benefits,
    media,
    links,
    layout,
    highlight: f.highlight,
    stats,
    dor: f.dor,
    solucao: f.solucao,
    show_without_vat: f.show_without_vat,
    show_media: f.show_media,
    preview_url: f.preview_url ?? null,
    video_url: f.video_url ?? null,
    video_path: f.video_path ?? null,
  };
  const sampleData: DeckData = {
    restaurant: "Restaurante Exemplo",
    needs: f.needs,
    modules: [],
    calc: previewWithLeadData ? normalizeCalc({ lossCommission: 33 }) : normalizeCalc({}),
    numbersOrigin: previewWithLeadData ? "lead" : "mercado",
    plan: null,
    planReason: null,
    extras: [],
    registerUrl: "#",
    demoUrl: null,
  };
  const save = async () => {
    const previewUrl = f.preview_url?.trim() || null;
    const videoUrl = f.video_url?.trim() || null;
    if (previewUrl && !isHttpsUrl(previewUrl)) {
      toast.error("A imagem de pré-visualização tem de usar https://.");
      return;
    }
    if (videoUrl && !parseVideoUrl(videoUrl)) {
      toast.error("Use um link https:// de YouTube, Vimeo, Loom ou ficheiro .mp4/.webm.");
      return;
    }
    const { id, ...rest } = f;
    const { error } = await supabase
      .from("modules")
      .update({
        ...rest,
        preview_url: previewUrl,
        video_url: videoUrl,
        video_path: f.video_path ?? null,
        media,
        links,
      } as never)
      .eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["modules"] });
    toast.success("Módulo guardado.");
  };
  const del = async () => {
    if (!confirm("Eliminar módulo?")) return;
    await supabase.from("modules").delete().eq("id", m.id);
    qc.invalidateQueries({ queryKey: ["modules"] });
    onDone();
  };
  return (
    <Card>
      <fieldset disabled={!canEdit} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Título">
            <TextInput value={f.title} onChange={(v) => set("title", v)} />
          </Field>
          <Field label="Etiqueta">
            <TextInput value={f.kicker} onChange={(v) => set("kicker", v)} />
          </Field>
        </div>
        {f.title.length > 80 && (
          <p className="text-xs text-amber-600">Título longo: confirme a leitura no telemóvel.</p>
        )}
        <Field label="Descrição">
          <textarea
            rows={2}
            className={inputCls}
            value={f.description ?? ""}
            onChange={(e) => set("description", e.target.value)}
          />
        </Field>
        <Field label="Layout">
          <select className={inputCls} value={layout} onChange={(e) => set("layout", e.target.value)}>
            <option value="lista">Lista</option>
            <option value="jornada">Jornada</option>
            <option value="numero">Número em destaque</option>
            <option value="dor_solucao">Dor vs. Solução</option>
          </select>
        </Field>
        <Field label="Frase de destaque (opcional)">
          <textarea
            rows={2}
            className={inputCls}
            value={f.highlight ?? ""}
            onChange={(e) => set("highlight", e.target.value)}
          />
        </Field>
        {(f.highlight?.length ?? 0) > 180 && (
          <p className="text-xs text-amber-600">Destaque longo: prefira uma frase curta.</p>
        )}
        {(layout === "lista" || layout === "jornada") && (
          <Field
            label={
              layout === "jornada"
                ? "Passos (um por linha; use « | » para separar título e descrição)"
                : "Benefícios (um por linha; use « | » para destacar o início)"
            }
          >
            <textarea
              rows={6}
              className={inputCls}
              value={f.benefits.join("\n")}
              onChange={(e) => set("benefits", e.target.value.split("\n"))}
            />
          </Field>
        )}
        {layout === "jornada" && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.show_media ?? false}
              onChange={(e) => set("show_media", e.target.checked)}
            />
            Apresentar multimédia neste layout
          </label>
        )}
        {layout === "dor_solucao" && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Hoje (um ponto por linha)">
              <textarea
                rows={7}
                className={inputCls}
                value={(f.dor ?? []).join("\n")}
                onChange={(e) => set("dor", e.target.value.split("\n"))}
              />
            </Field>
            <Field label="Com a SQV (um ponto por linha)">
              <textarea
                rows={7}
                className={inputCls}
                value={(f.solucao ?? []).join("\n")}
                onChange={(e) => set("solucao", e.target.value.split("\n"))}
              />
            </Field>
          </div>
        )}
        {layout === "dor_solucao" && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.show_media ?? false}
              onChange={(e) => set("show_media", e.target.checked)}
            />
            Apresentar multimédia neste layout
          </label>
        )}
        {layout === "numero" && (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <p className="text-sm font-semibold">Cartões de números</p>
            {stats.map((stat, index) => (
              <div key={`stat-editor-${index}`} className="space-y-2 rounded-xl bg-muted/20 p-3">
                <div className="grid gap-2 md:grid-cols-[140px_1fr_140px_auto]">
                  <TextInput value={stat.value} placeholder="30%" onChange={(v) => updateStat(index, { value: v })} />
                  <TextInput
                    value={stat.label}
                    placeholder="Legenda"
                    onChange={(v) => updateStat(index, { label: v })}
                  />
                  <select
                    className={inputCls}
                    value={stat.tone ?? (index === 0 ? "problema" : "solucao")}
                    onChange={(e) => updateStat(index, { tone: e.target.value as "problema" | "solucao" | "neutro" })}
                  >
                    <option value="problema">Problema (Vermelho)</option>
                    <option value="solucao">Solução (Verde)</option>
                    <option value="neutro">Neutro</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setStats(stats.filter((_, i) => i !== index))}
                    className="px-2 text-muted-foreground hover:text-destructive"
                    aria-label={`Remover cartão ${index + 1}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <TextInput
                  value={stat.source}
                  placeholder="Fonte e data de consulta"
                  onChange={(v) => updateStat(index, { source: v })}
                />
                {stat.source && !/consultad[oa]\s+em\s+.+\d{4}/i.test(stat.source) && (
                  <p className="text-xs text-amber-600">
                    Indique a data de consulta da fonte (por exemplo, «consultado em dezembro de 2026»).
                  </p>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() => setStats([...stats, { value: "", label: "", source: "" }])}
              className={btn.ghost}
            >
              <Plus className="h-4 w-4" /> Adicionar cartão
            </button>
            <div className="flex flex-wrap items-center gap-6 pt-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={f.show_without_vat ?? false}
                  onChange={(e) => set("show_without_vat", e.target.checked)}
                />{" "}
                Mostrar nota «Valores sem IVA»
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={f.show_media ?? false}
                  onChange={(e) => set("show_media", e.target.checked)}
                />{" "}
                Apresentar multimédia neste layout
              </label>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-6 pt-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={f.is_required ?? false}
              onChange={(e) => set("is_required", e.target.checked)}
            />{" "}
            Módulo obrigatório na proposta (sempre exibido, não aparece no checklist da lead)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.show_without_vat ?? false}
              onChange={(e) => set("show_without_vat", e.target.checked)}
            />{" "}
            Mostrar nota «Valores sem IVA»
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={f.show_media ?? false}
              onChange={(e) => set("show_media", e.target.checked)}
            />{" "}
            Apresentar multimédia neste layout
          </label>
        </div>

        {/* Configuração para o ecrã de checklist da proposta (fora do <label>, para não alterar show_media ao clicar) */}
        {!f.is_required && (
          <div className="space-y-4 rounded-xl border border-border bg-card/60 p-4">
            <div>
              <p className="text-sm font-semibold">Checklist de Abertura da Lead</p>
              <p className="text-xs text-muted-foreground">
                Como este módulo surge no ecrã de personalização inicial quando a lead escolhe o que quer ver.
              </p>
            </div>

            <Field label="Título focado no ganho / dor (opcional — usa o título do módulo se vazio)">
              <TextInput
                value={f.checklist_title ?? ""}
                placeholder="Ex.: Reservas diretas sem TheFork e sem comissões"
                onChange={(v) => set("checklist_title", v.trim() ? v : null)}
              />
            </Field>

            <Field label="Tempo estimado de leitura (segundos, por defeito 40s)">
              <TextInput
                type="number"
                value={String(f.estimated_seconds ?? 40)}
                placeholder="40"
                onChange={(v) => set("estimated_seconds", parseInt(v, 10) || 40)}
              />
            </Field>

            {/* Pré-visualização ao vivo */}
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                Pré-visualização do cartão da lead
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-3">
                <span className="text-sm font-medium">{f.checklist_title?.trim() || f.title}</span>
                <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                  ~{f.estimated_seconds ?? 40}s
                </span>
              </div>
            </div>
          </div>
        )}

        <Field label="Necessidades que resolve (para recomendação)">
          <Chips options={[...NEEDS]} selected={f.needs} onToggle={(v) => set("needs", toggle(f.needs, v))} />
        </Field>
        <Field label="Planos compatíveis">
          <Chips
            options={["S1", "S2", "S3"].map((x) => ({ id: x, label: x }))}
            selected={f.compatible_plans}
            onToggle={(v) => set("compatible_plans", toggle(f.compatible_plans, v))}
          />
        </Field>

        <ModuleMediaFields
          moduleId={f.id}
          previewUrl={f.preview_url ?? null}
          videoUrl={f.video_url ?? null}
          videoPath={f.video_path ?? null}
          onPreviewChange={(url) => setF((prev) => ({ ...prev, preview_url: url }))}
          onVideoChange={(url, path) => setF((prev) => ({ ...prev, video_url: url, video_path: path }))}
        />

        <MediaList
          title="Imagens e vídeos (URL de captura de ecrã, YouTube, Vimeo ou MP4)"
          items={media}
          setItems={setMedia}
          types={["image", "video"]}
        />
        <MediaList title="Ligações externas" items={links} setItems={setLinks} types={["link"]} />
        <div className="flex items-center gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> Ativo
          </label>
          <label className="flex items-center gap-2 text-sm">
            Ordem{" "}
            <input
              type="number"
              className={`${inputCls} w-20`}
              value={f.sort}
              onChange={(e) => set("sort", Number(e.target.value))}
            />
          </label>
        </div>
      </fieldset>
      <div className="mt-8 border-t border-border pt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3 className="font-display text-lg font-bold">Pré-visualização do Slide</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewWithLeadData((value) => !value)}
              className={`rounded-lg border px-3 py-1 text-xs font-medium ${previewWithLeadData ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
            >
              {previewWithLeadData ? "Com dados do lead (33%)" : "Sem dados do lead"}
            </button>
            <div className="flex rounded-lg border border-border p-1">
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                className={`rounded px-2 py-0.5 text-xs font-medium ${previewDevice === "desktop" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                className={`rounded px-2 py-0.5 text-xs font-medium ${previewDevice === "mobile" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                Telemóvel
              </button>
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-center rounded-2xl border border-border bg-muted/20 p-4">
          <div
            className={`@container w-full rounded-2xl border border-border bg-card p-6 shadow-sm ${previewDevice === "mobile" ? "max-w-[390px]" : "max-w-full"}`}
          >
            <ModuleSlide m={previewModule} name="Restaurante Exemplo" demoUrl={null} data={sampleData} />
          </div>
        </div>
      </div>
      {canEdit ? (
        <div className="mt-6 flex justify-between">
          <button onClick={del} className={btn.danger}>
            <Trash2 className="h-4 w-4" /> Eliminar
          </button>
          <button onClick={save} className={btn.primary}>
            Guardar
          </button>
        </div>
      ) : (
        <p className="mt-4 text-xs text-muted-foreground">Apenas administradores podem editar.</p>
      )}
    </Card>
  );
}

function MediaList({
  title,
  items,
  setItems,
  types,
}: {
  title: string;
  items: Media[];
  setItems: (m: Media[]) => void;
  types: Media["type"][];
}) {
  const upd = (i: number, p: Partial<Media>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <Field label={title}>
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="flex gap-2">
            {types.length > 1 && (
              <select
                className={`${inputCls} w-28`}
                value={it.type}
                onChange={(e) => upd(i, { type: e.target.value as Media["type"] })}
              >
                {types.map((t) => (
                  <option key={t} value={t}>
                    {t === "image" ? "Imagem" : "Vídeo"}
                  </option>
                ))}
              </select>
            )}
            <input
              className={inputCls}
              placeholder="https://"
              value={it.url}
              onChange={(e) => upd(i, { url: e.target.value })}
            />
            <input
              className={`${inputCls} w-48`}
              placeholder="Legenda"
              value={it.caption ?? ""}
              onChange={(e) => upd(i, { caption: e.target.value })}
            />
            <button
              type="button"
              onClick={() => setItems(items.filter((_, j) => j !== i))}
              className="px-2 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setItems([...items, { type: types[0] ?? "link", url: "" }])}
          className={btn.ghost}
        >
          <Plus className="h-4 w-4" /> Adicionar
        </button>
      </div>
    </Field>
  );
}

function ModuleMediaFields({
  moduleId,
  previewUrl,
  videoUrl,
  videoPath,
  onPreviewChange,
  onVideoChange,
}: {
  moduleId: string;
  previewUrl: string | null;
  videoUrl: string | null;
  videoPath: string | null;
  onPreviewChange: (url: string | null) => void;
  onVideoChange: (url: string | null, path: string | null) => void;
}) {
  const [uploadingPreview, setUploadingPreview] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const previewInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const parsedVideo = resolveVideoSource(videoUrl, videoPath);

  const handlePreviewFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingPreview(true);
    try {
      const { publicUrl } = await uploadModuleMedia(file, `previews/${moduleId}`, "image");
      if (publicUrl) onPreviewChange(publicUrl);
      toast.success("Imagem carregada. Clique em Guardar para gravar no módulo.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao carregar imagem.");
    } finally {
      setUploadingPreview(false);
    }
  };

  const handleVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingVideo(true);
    try {
      const { path } = await uploadModuleMedia(file, `videos/${moduleId}`, "video");
      onVideoChange(null, path);
      toast.success("Vídeo carregado. Clique em Guardar para gravar no módulo.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao carregar vídeo.");
    } finally {
      setUploadingVideo(false);
    }
  };

  return (
    <div className="space-y-5 rounded-xl border border-border bg-card/60 p-4">
      <div>
        <p className="text-sm font-semibold">Pré-visualização e Vídeo do Módulo</p>
        <p className="text-xs text-muted-foreground">
          Opcional. Aceita apenas https://, embeds de YouTube/Vimeo/Loom ou ficheiros até 50 MB.
        </p>
      </div>

      {/* Imagem de pré-visualização */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-foreground">Imagem de pré-visualização (PNG, JPEG ou WebP)</p>
        <div className="flex flex-wrap gap-2">
          <input
            className={`${inputCls} min-w-[220px] flex-1`}
            placeholder="https://... (ou carregue ficheiro)"
            value={previewUrl ?? ""}
            onChange={(e) => onPreviewChange(e.target.value || null)}
          />
          <input
            ref={previewInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handlePreviewFile}
          />
          <button
            type="button"
            disabled={uploadingPreview}
            onClick={() => previewInputRef.current?.click()}
            className={btn.ghost}
          >
            <Upload className="h-4 w-4" />
            {uploadingPreview ? "A carregar..." : previewUrl ? "Substituir" : "Carregar imagem"}
          </button>
          {previewUrl && (
            <button type="button" onClick={() => onPreviewChange(null)} className={btn.danger}>
              <X className="h-4 w-4" /> Remover
            </button>
          )}
        </div>
        {previewUrl && isHttpsUrl(previewUrl) && (
          <img
            src={previewUrl}
            alt="Pré-visualização do módulo"
            className="h-32 w-auto rounded-lg border border-border object-cover"
          />
        )}
        {previewUrl && !isHttpsUrl(previewUrl) && (
          <p className="text-xs text-destructive">URL inválido: use apenas https://.</p>
        )}
      </div>

      {/* Vídeo do módulo */}
      <div className="space-y-2 border-t border-border/60 pt-4">
        <p className="text-xs font-medium text-foreground">
          Vídeo do módulo (YouTube, Vimeo, Loom, link .mp4/.webm ou ficheiro até 50 MB)
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            className={`${inputCls} min-w-[220px] flex-1`}
            placeholder="https://youtube.com/... | https://vimeo.com/... | https://loom.com/... | .mp4"
            value={videoUrl ?? ""}
            onChange={(e) => onVideoChange(e.target.value || null, null)}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm"
            className="hidden"
            onChange={handleVideoFile}
          />
          <button
            type="button"
            disabled={uploadingVideo}
            onClick={() => videoInputRef.current?.click()}
            className={btn.ghost}
          >
            <Upload className="h-4 w-4" />
            {uploadingVideo ? "A carregar..." : videoUrl || videoPath ? "Substituir" : "Carregar vídeo"}
          </button>
          {(videoUrl || videoPath) && (
            <button type="button" onClick={() => onVideoChange(null, null)} className={btn.danger}>
              <X className="h-4 w-4" /> Remover
            </button>
          )}
        </div>

        {videoPath && <p className="text-xs text-muted-foreground">Ficheiro carregado: {videoPath}</p>}

        {parsedVideo?.kind === "embed" && (
          <div className="aspect-video max-w-md overflow-hidden rounded-lg border border-border bg-black">
            <iframe
              src={parsedVideo.src}
              title="Pré-visualização do vídeo"
              className="h-full w-full"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}
        {parsedVideo?.kind === "file" && (
          <video
            src={parsedVideo.src}
            controls
            playsInline
            preload="metadata"
            className="max-h-56 w-full max-w-md rounded-lg border border-border bg-black"
          />
        )}
        {videoUrl && !videoPath && !parsedVideo && (
          <p className="text-xs text-destructive">
            Link não reconhecido. Use apenas https:// de YouTube, Vimeo, Loom ou .mp4/.webm.
          </p>
        )}
      </div>
    </div>
  );
}

function ReviewVideoCard({ canEdit }: { canEdit: boolean }) {
  const qc = useQueryClient();
  const settings = useQuery(settingsQ).data as unknown as SettingsWithReviewVideo | undefined;
  const [urlDraft, setUrlDraft] = useState<string | null>(null);
  const [pathDraft, setPathDraft] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const videoUrl = dirty ? urlDraft : (settings?.review_video_url ?? null);
  const videoPath = dirty ? pathDraft : (settings?.review_video_path ?? null);
  const parsed = resolveVideoSource(videoUrl, videoPath);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const { path } = await uploadModuleMedia(file, "review", "video");
      setUrlDraft(null);
      setPathDraft(path);
      setDirty(true);
      toast.success("Vídeo carregado. Clique em Guardar vídeo geral.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao carregar vídeo.");
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    const cleanUrl = videoUrl?.trim() || null;
    if (cleanUrl && !parseVideoUrl(cleanUrl)) {
      toast.error("Use um link https:// de YouTube, Vimeo, Loom ou .mp4/.webm.");
      return;
    }
    const { error } = await supabase
      .from("app_settings")
      .update({ review_video_url: cleanUrl, review_video_path: videoPath ?? null } as never)
      .eq("id", 1);
    if (error) {
      toast.error(error.message);
      return;
    }
    setDirty(false);
    qc.invalidateQueries({ queryKey: settingsQ.queryKey });
    toast.success("Vídeo geral da revisão final guardado.");
  };

  return (
    <Card>
      <fieldset disabled={!canEdit} className="space-y-3">
        <div>
          <h3 className="font-display text-lg font-bold">Vídeo geral da revisão final</h3>
          <p className="text-xs text-muted-foreground">
            Opcional. Aparece no separador «Ficou por ver», antes do orçamento (YouTube, Vimeo, Loom, .mp4/.webm ou
            upload até 50 MB).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            className={`${inputCls} min-w-[240px] flex-1`}
            placeholder="https://youtube.com/... | https://vimeo.com/... | https://loom.com/... | .mp4"
            value={videoUrl ?? ""}
            onChange={(e) => {
              setUrlDraft(e.target.value || null);
              setPathDraft(null);
              setDirty(true);
            }}
          />
          <input ref={inputRef} type="file" accept="video/mp4,video/webm" className="hidden" onChange={handleFile} />
          <button type="button" disabled={uploading} onClick={() => inputRef.current?.click()} className={btn.ghost}>
            <Upload className="h-4 w-4" />
            {uploading ? "A carregar..." : videoUrl || videoPath ? "Substituir" : "Carregar vídeo"}
          </button>
          {(videoUrl || videoPath) && (
            <button
              type="button"
              onClick={() => {
                setUrlDraft(null);
                setPathDraft(null);
                setDirty(true);
              }}
              className={btn.danger}
            >
              <X className="h-4 w-4" /> Remover
            </button>
          )}
        </div>

        {videoPath && <p className="text-xs text-muted-foreground">Ficheiro carregado: {videoPath}</p>}

        {parsed?.kind === "embed" && (
          <div className="aspect-video max-w-md overflow-hidden rounded-lg border border-border bg-black">
            <iframe
              src={parsed.src}
              title="Vídeo geral da revisão final"
              className="h-full w-full"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        )}
        {parsed?.kind === "file" && (
          <video
            src={parsed.src}
            controls
            playsInline
            preload="metadata"
            className="max-h-56 w-full max-w-md rounded-lg border border-border bg-black"
          />
        )}
        {videoUrl && !videoPath && !parsed && (
          <p className="text-xs text-destructive">
            Link não reconhecido. Use apenas https:// de YouTube, Vimeo, Loom ou .mp4/.webm.
          </p>
        )}

        {canEdit && (
          <div className="flex justify-end pt-2">
            <button type="button" onClick={save} className={btn.primary}>
              Guardar vídeo geral
            </button>
          </div>
        )}
      </fieldset>
    </Card>
  );
}
