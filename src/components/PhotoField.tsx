import { useRef, useState } from "react";
import { ImagePlus, Loader2, Target, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { generateOgImage, uploadOgImage } from "@/lib/og-image";

async function compressImageToWebp(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 1600;
  let width = bitmap.width;
  let height = bitmap.height;

  if (width < 1000) {
    toast.info("Aviso: imagem com menos de 1.000px de largura. Pode perder definição em ecrãs maiores.");
  }

  if (width > maxDim || height > maxDim) {
    if (width > height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível processar a imagem.");
  ctx.drawImage(bitmap, 0, 0, width, height);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Falha na conversão WebP."));
      },
      "image/webp",
      0.85,
    );
  });
}

export function PhotoField({
  value,
  focus,
  onChange,
  onFocusChange,
  ogImageUrl,
  onOgImageChange,
}: {
  value: string | null | undefined;
  focus?: { x: number; y: number } | null | undefined;
  onChange: (url: string | null) => void;
  onFocusChange?: (focus: { x: number; y: number } | null) => void;
  ogImageUrl?: string | null;
  onOgImageChange?: (url: string | null, sourceUrl?: string) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [ogBusy, setOgBusy] = useState(false);
  const [ogWarning, setOgWarning] = useState<string | null>(null);
  const makeOg = async (photoUrl: string) => {
    if (!onOgImageChange) return;
    setOgBusy(true);
    setOgWarning(null);
    try {
      const result = await generateOgImage(photoUrl);
      if (!result.ok) {
        setOgWarning(
          result.reason === "cors_blocked"
            ? "Não foi possível gerar a imagem de partilha (CORS). A proposta usa a foto/logo."
            : "Não foi possível gerar a imagem de partilha leve.",
        );
        return;
      }
      onOgImageChange(await uploadOgImage(result.blob), photoUrl);
    } catch {
      setOgWarning("Não foi possível guardar a imagem de partilha.");
    } finally {
      setOgBusy(false);
    }
  };

  const currentFocus = focus ?? { x: 50, y: 35 };

  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Escolha um ficheiro de imagem válido.");
      return;
    }
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Inicie sessão para carregar a foto.");

      const webpBlob = await compressImageToWebp(file);
      const path = `${auth.user.id}/covers/${crypto.randomUUID()}.webp`;

      const result = await supabase.storage.from("logos").upload(path, webpBlob, {
        contentType: "image/webp",
        upsert: false,
      });

      if (result.error) {
        throw new Error("Erro ao carregar a foto no servidor.");
      }

      const publicUrl = supabase.storage.from("logos").getPublicUrl(path).data.publicUrl;
      onChange(publicUrl);
      void makeOg(publicUrl);
      toast.success("Fotografia otimizada e carregada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar a fotografia.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (!onFocusChange) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    onFocusChange({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  };

  return (
    <div className="space-y-3">
      {onOgImageChange ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            disabled={!value || ogBusy}
            onClick={() => value && void makeOg(value)}
            className="rounded border px-2 py-1 disabled:opacity-50"
          >
            {ogBusy ? "A gerar imagem leve…" : "Gerar imagem leve de partilha"}
          </button>
          {ogImageUrl ? <span>Imagem leve pronta ✓</span> : null}
          {ogWarning ? <span className="text-amber-600">{ogWarning}</span> : null}
        </div>
      ) : null}
      <label className="block text-sm font-medium">
        Fotografia do espaço / restaurante (URL)
        <Input
          className="mt-2"
          type="url"
          placeholder="https://"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value.trim() || null)}
        />
      </label>
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/avif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" type="button" disabled={busy} onClick={() => fileInput.current?.click()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
          {busy ? "A otimizar WebP…" : "Carregar foto"}
        </Button>
        {value && (
          <Button variant="ghost" size="sm" type="button" disabled={busy} onClick={() => onChange(null)}>
            <X className="h-4 w-4" /> Remover foto
          </Button>
        )}
      </div>

      {value && (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-2xl border bg-muted/30">
            <img
              src={value}
              alt="Fotografia do restaurante"
              onClick={handleImageClick}
              title="Clique na foto para escolher o foco"
              style={{ objectPosition: `${currentFocus.x}% ${currentFocus.y}%` }}
              className="h-36 w-full cursor-crosshair object-cover transition-all"
            />
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary/70 p-1 shadow-md"
              style={{ left: `${currentFocus.x}%`, top: `${currentFocus.y}%` }}
            >
              <Target className="h-3 w-3 text-white" />
            </div>
          </div>

          {onFocusChange && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>Foco:</span>
              <button
                type="button"
                className={`rounded px-2 py-0.5 border ${currentFocus.y <= 30 ? "bg-primary text-primary-foreground font-semibold" : "bg-card hover:bg-muted"}`}
                onClick={() => onFocusChange({ x: 50, y: 25 })}
              >
                Topo (Toldo)
              </button>
              <button
                type="button"
                className={`rounded px-2 py-0.5 border ${currentFocus.y > 30 && currentFocus.y < 70 ? "bg-primary text-primary-foreground font-semibold" : "bg-card hover:bg-muted"}`}
                onClick={() => onFocusChange({ x: 50, y: 50 })}
              >
                Centro
              </button>
              <button
                type="button"
                className={`rounded px-2 py-0.5 border ${currentFocus.y >= 70 ? "bg-primary text-primary-foreground font-semibold" : "bg-card hover:bg-muted"}`}
                onClick={() => onFocusChange({ x: 50, y: 75 })}
              >
                Base
              </button>
              <span className="ml-auto text-[11px] text-muted-foreground">ou clique na foto</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
