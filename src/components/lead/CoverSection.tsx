import { useState } from "react";
import { Eye, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PhotoField } from "@/components/PhotoField";
import { Cover } from "@/components/presentation/Welcome";
import { deriveSeenTags, type LeadResearch } from "@/lib/research";

export function CoverSection({
  restaurant,
  logo,
  leadInfo,
  research,
  onChange,
}: {
  restaurant: string | null;
  logo: string | null;
  leadInfo: {
    services?: string[];
    channels?: string[];
    num_locations?: number | null;
    location?: string | null;
    website?: string | null;
  };
  research: LeadResearch;
  onChange: (patch: Partial<LeadResearch>) => void;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [newTag, setNewTag] = useState("");

  const addTag = () => {
    const val = newTag.trim().slice(0, 40);
    if (!val) return;
    const current = research.seen ?? [];
    if (current.length < 4 && !current.includes(val)) {
      onChange({ seen: [...current, val] });
    }
    setNewTag("");
  };

  const removeTag = (index: number) => {
    const current = research.seen ?? [];
    onChange({ seen: current.filter((_, i) => i !== index) });
  };

  const fillFromLead = () => {
    const suggested = deriveSeenTags(leadInfo);
    onChange({ seen: suggested });
  };

  const likedCount = (research.liked ?? "").length;
  const oppCount = (research.opportunity ?? "").length;

  return (
    <div className="mt-8 rounded-2xl border border-border bg-card/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h3 className="font-display text-lg font-bold">Capa & Diagnóstico Visual</h3>
          <p className="text-xs text-muted-foreground">
            Personaliza o ecrã inicial da proposta com a pesquisa e foto do restaurante.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => setPreviewOpen(true)}>
          <Eye className="mr-2 h-4 w-4" /> Pré-visualizar Capa
        </Button>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <PhotoField
          value={research.photo_url}
          focus={research.photo_focus}
          onChange={(url) => onChange({ photo_url: url })}
          onFocusChange={(focus) => onChange({ photo_focus: focus })}
          ogImageUrl={research.og_image_url ?? null}
          onOgImageChange={(url, sourceUrl) =>
            onChange({ og_image_url: url, ...(sourceUrl ? { photo_url: sourceUrl } : {}) })
          }
        />

        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between text-sm font-medium">
              <span>O que gostámos (máx. 320 carateres)</span>
              <span
                className={`text-xs ${likedCount > 300 ? "text-amber-500 font-semibold" : "text-muted-foreground"}`}
              >
                {likedCount}/320
              </span>
            </div>
            <Textarea
              className="mt-1.5 resize-none text-sm"
              rows={3}
              maxLength={320}
              placeholder="Ex.: Conceito acolhedor com clientes fiéis e pratos de elevada qualidade visual. Têm uma ementa forte e excelente presença fotográfica."
              value={research.liked ?? ""}
              onChange={(e) => onChange({ liked: e.target.value.slice(0, 320) })}
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm font-medium">
              <span>Onde vemos oportunidade (máx. 320 carateres)</span>
              <span className={`text-xs ${oppCount > 300 ? "text-amber-500 font-semibold" : "text-muted-foreground"}`}>
                {oppCount}/320
              </span>
            </div>
            <Textarea
              className="mt-1.5 resize-none text-sm"
              rows={3}
              maxLength={320}
              placeholder="Ex.: Transferir pedidos habituais para o canal próprio e poupar comissões mensais das plataformas, fidelizando o cliente à marca SQV."
              value={research.opportunity ?? ""}
              onChange={(e) => onChange({ opportunity: e.target.value.slice(0, 320) })}
            />
          </div>
        </div>
      </div>

      {/* Etiquetas O Que Vimos */}
      <div className="mt-5 border-t border-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">O que vimos no mercado ({research.seen?.length ?? 0}/4 etiquetas)</p>
          {(!research.seen || research.seen.length === 0) && (
            <Button type="button" variant="ghost" size="sm" className="text-xs text-primary" onClick={fillFromLead}>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Sugerir a partir da Lead
            </Button>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {(research.seen ?? []).map((tag, idx) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/80 px-3 py-1 text-xs font-medium"
            >
              {tag}
              <button
                type="button"
                onClick={() => removeTag(idx)}
                className="rounded-full p-0.5 hover:bg-background/80"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          {(research.seen?.length ?? 0) < 4 && (
            <div className="flex items-center gap-1.5">
              <Input
                className="h-8 w-44 text-xs"
                placeholder="Nova etiqueta (máx. 40)"
                maxLength={40}
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTag();
                  }
                }}
              />
              <Button type="button" size="sm" variant="outline" className="h-8 px-2" onClick={addTag}>
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Pré-visualização da Capa */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto p-0 sm:rounded-3xl">
          <DialogHeader className="sr-only">
            <DialogTitle>Pré-visualização da Capa</DialogTitle>
          </DialogHeader>
          <div className="p-2 sm:p-4">
            <Cover
              restaurant={restaurant}
              logo={logo}
              mode="cold"
              research={research}
              onStart={() => setPreviewOpen(false)}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
