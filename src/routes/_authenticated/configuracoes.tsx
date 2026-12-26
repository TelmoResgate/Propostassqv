import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Cake,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Link as LinkIcon,
  Mail,
  Pencil,
  Phone,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { settingsQ, useMe } from "@/lib/queries";
import { btn, Card, Field, inputCls, PageHeader, TextInput } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — SQV Sales Studio" },
      { name: "description", content: "Configurações comerciais, perfil e gestão de equipa do SQV Sales Studio." },
      { property: "og:title", content: "Configurações — SQV Sales Studio" },
      {
        property: "og:description",
        content: "Configurações comerciais, perfil e gestão de equipa do SQV Sales Studio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Config,
});

type AppRole = "admin" | "team_leader" | "consultor";

const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Administrador",
  team_leader: "Team Leader",
  consultor: "Consultor",
};

function getInitials(name?: string | null): string {
  if (!name?.trim()) return "SQ";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return (parts[0]?.[0] ?? "S").toUpperCase();
  return ((parts[0]?.[0] ?? "") + (parts[parts.length - 1]?.[0] ?? "")).toUpperCase();
}

function formatDatePt(dateStr?: string | null): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Atribui um cargo sem deixar o utilizador sem acesso se algo falhar:
 * insere primeiro o novo cargo e só depois remove os restantes.
 * Devolve a mensagem de erro, ou null se correu bem.
 */
async function setRole(userId: string, role: AppRole): Promise<string | null> {
  // `as never`: os tipos gerados podem ainda não conhecer "team_leader".
  const { error: insertError } = await supabase.from("user_roles").insert({ user_id: userId, role: role as never });
  if (insertError) return insertError.message;
  const { error: deleteError } = await supabase
    .from("user_roles")
    .delete()
    .eq("user_id", userId)
    .neq("role", role as never);
  return deleteError ? deleteError.message : null;
}

// ==========================================
// 1. O Meu Perfil (Dados do utilizador logado)
// ==========================================
function MyProfileCard() {
  const qc = useQueryClient();
  const me = useMe().data;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [calendarUrl, setCalendarUrl] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");

  const [showUrlInput, setShowUrlInput] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (me?.profile) {
      const p = me.profile as any;
      setFullName(p.full_name || "");
      setPhone(p.phone || "");
      setBirthDate(p.birth_date || "");
      setCalendarUrl(p.calendar_url || "");
      setAvatarUrl(p.avatar_url || "");
    }
  }, [me]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !me?.user.id) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Por favor seleciona um ficheiro de imagem válido.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("A fotografia não pode ter mais de 5 MB.");
      return;
    }

    setUploading(true);
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${me.user.id}/${Date.now()}.${ext}`;

    const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });

    if (error) {
      toast.error("Erro ao carregar fotografia: " + error.message);
      setUploading(false);
      return;
    }

    const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(path);
    setAvatarUrl(urlData.publicUrl);
    setUploading(false);
    toast.success("Fotografia carregada com sucesso.");
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me?.user.id) return;

    setSaving(true);
    const { error } = await (supabase.from("profiles") as any)
      .update({
        full_name: fullName.trim() || null,
        phone: phone.trim() || null,
        birth_date: birthDate || null,
        calendar_url: calendarUrl.trim() || null,
        avatar_url: avatarUrl.trim() || null,
      })
      .eq("id", me.user.id);

    setSaving(false);

    if (error) {
      toast.error("Erro ao guardar perfil: " + error.message);
    } else {
      toast.success("Perfil atualizado com sucesso!");
      void qc.invalidateQueries({ queryKey: ["me"] });
      void qc.invalidateQueries({ queryKey: ["users"] });
      void qc.invalidateQueries({ queryKey: ["consultants_active"] });
    }
  };

  return (
    <Card className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4">
        <div>
          <h2 className="font-display text-lg font-bold">O Meu Perfil</h2>
          <p className="text-sm text-muted-foreground">
            A tua ficha pessoal no SQV. A tua fotografia e dados aparecem na equipa e nas tuas propostas.
          </p>
        </div>
        <Badge variant={me?.isAdmin ? "default" : me?.isTeamLeader ? "secondary" : "outline"} className="w-fit text-xs">
          {me?.isAdmin ? "Administrador" : me?.isTeamLeader ? "Team Leader" : "Consultor Comercial"}
        </Badge>
      </div>

      <form onSubmit={handleSaveProfile} className="space-y-5">
        {/* Bloco de Fotografia */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar className="h-20 w-20 rounded-2xl border-2 border-border shadow-md">
            <AvatarImage src={avatarUrl} alt={fullName} className="object-cover" />
            <AvatarFallback className="rounded-2xl text-lg font-bold bg-primary/10 text-primary">
              {getInitials(fullName)}
            </AvatarFallback>
          </Avatar>

          <div className="space-y-2">
            <p className="text-sm font-medium">Fotografia de rosto</p>
            <div className="flex flex-wrap items-center gap-2">
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5 text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? "A carregar…" : "Carregar ficheiro"}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowUrlInput(!showUrlInput)}
                className="gap-1.5 text-xs"
              >
                <LinkIcon className="h-3.5 w-3.5" />
                Link direto
              </Button>

              {avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAvatarUrl("")}
                  className="gap-1 text-xs text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </Button>
              )}
            </div>

            {showUrlInput && (
              <div className="pt-1">
                <input
                  type="url"
                  placeholder="https://exemplo.com/minha-foto.jpg"
                  className={`${inputCls} text-xs h-8 max-w-md`}
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nome completo">
            <input
              type="text"
              className={inputCls}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="O teu nome"
              required
            />
          </Field>

          <Field label="Email de acesso (conta Google / Login)">
            <input
              type="email"
              disabled
              className={`${inputCls} opacity-70 cursor-not-allowed bg-muted/40`}
              value={me?.user.email || ""}
            />
          </Field>

          <Field label="Telefone / WhatsApp direto">
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="tel"
                className={`${inputCls} pl-9`}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ex: 912 345 678"
              />
            </div>
          </Field>

          <Field label="Data de nascimento">
            <div className="relative">
              <input
                type="date"
                className={inputCls}
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
              />
            </div>
          </Field>

          <div className="sm:col-span-2">
            <Field label="Link pessoal da agenda (Google Meet / Calendly)">
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="url"
                  className={`${inputCls} pl-9`}
                  value={calendarUrl}
                  onChange={(e) => setCalendarUrl(e.target.value)}
                  placeholder="https://meet.google.com/... ou https://calendly.com/..."
                />
              </div>
            </Field>
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button type="submit" disabled={saving} className={btn.primary}>
            {saving ? "A guardar perfil…" : "Guardar perfil"}
          </button>
        </div>
      </form>