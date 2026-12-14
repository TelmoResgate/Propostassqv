import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

async function compressImageToWebp(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const maxDim = 1200;
  let width = bitmap.width;
  let height = bitmap.height;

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
      0.82
    );
  });
}

export function PhotoField({
  value,
  onChange,
}: {
  value: string | null | undefined;
  onChange: (url: string | null) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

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
      toast.success("Fotografia otimizada e carregada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar a fotografia.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  return (
    <div className="space-y-3">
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
        <img
          src={value}
          alt="Fotografia do restaurante"
          className="h-32 w-full max-w-sm rounded-2xl border object-cover"
        />
      )}
    </div>
  );
}
