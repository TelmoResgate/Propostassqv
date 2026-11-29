import { useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { logoError } from "@/lib/logo-upload";

export function LogoField({ value, onChange }: { value: string | null; onChange: (url: string | null) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    const error = logoError(file);
    if (error) { toast.error(error); return; }
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Inicie sessão para carregar o logótipo.");
      const ext = file.type === "image/svg+xml" ? "svg" : file.type === "image/jpeg" ? "jpg" : file.type === "image/webp" ? "webp" : "png";
      const path = `${auth.user.id}/${crypto.randomUUID()}.${ext}`;
      const result = await supabase.storage.from("logos").upload(path, file, { contentType: file.type, upsert: false });
      if (result.error) throw new Error("Não foi possível carregar o logótipo. Verifique se os ficheiros públicos estão permitidos.");
      onChange(supabase.storage.from("logos").getPublicUrl(path).data.publicUrl);
      toast.success("Logótipo carregado.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível carregar o logótipo."); }
    finally { setBusy(false); if (fileInput.current) fileInput.current.value = ""; }
  };
  return <div className="space-y-3">
    <label className="block text-sm font-medium">Logótipo do restaurante (URL)<Input className="mt-2" type="url" placeholder="https://" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} /></label>
    <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
    <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}><Upload />{busy ? "A carregar…" : "Carregar logótipo"}</Button>{value && <Button variant="ghost" size="sm" disabled={busy} onClick={() => onChange(null)}><X /> Remover logótipo</Button>}</div>
    {value && <img src={value} alt="Logótipo do restaurante" className="h-20 max-w-full object-contain" />}
  </div>;
}