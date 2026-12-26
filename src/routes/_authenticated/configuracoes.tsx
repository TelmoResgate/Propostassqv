import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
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
import { adminSetUserPassword } from "@/lib/admin-users.functions";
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
    </Card>
  );
}

// ==========================================
// 2. Cartão de Palavra-passe
// ==========================================
function SecurityCard() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("A palavra-passe deve ter pelo menos 6 carateres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("As palavras-passe não coincidem.");
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);

    if (error) {
      toast.error("Erro ao atualizar palavra-passe: " + error.message);
    } else {
      toast.success("Palavra-passe guardada com sucesso! Já podes entrar com email e palavra-passe.");
      setNewPassword("");
      setConfirmPassword("");
    }
  };

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold">Acesso & Palavra-passe</h2>
        <p className="text-sm text-muted-foreground">
          Define ou altera a tua palavra-passe para poderes entrar tanto com Google como com email e senha.
        </p>
      </div>

      <form onSubmit={handleUpdatePassword} className="space-y-4 max-w-md">
        <Field label="Nova palavra-passe">
          <input
            type="password"
            minLength={6}
            className={inputCls}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Mínimo 6 carateres"
            required
          />
        </Field>

        <Field label="Confirmar nova palavra-passe">
          <input
            type="password"
            minLength={6}
            className={inputCls}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repete a palavra-passe"
            required
          />
        </Field>

        <button type="submit" disabled={loading} className={btn.primary}>
          {loading ? "A guardar..." : "Guardar palavra-passe"}
        </button>
      </form>
    </Card>
  );
}

// ==========================================
// 3. Ficha Detalhada do Comercial (Modal)
// ==========================================
function MemberDetailModal({
  user,
  open,
  onClose,
  onUpdated,
}: {
  user: any | null;
  open: boolean;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [calendarUrl, setCalendarUrl] = useState("");
  const [saving, setSaving] = useState(false);

  // Definir a palavra-passe de outro utilizador (função de servidor, só Admin)
  const setUserPassword = useServerFn(adminSetUserPassword);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setPhone(user.phone || "");
      setBirthDate(user.birth_date || "");
      setCalendarUrl(user.calendar_url || "");
    }
    // Ao abrir outro utilizador ou ao fechar o modal, a palavra-passe escrita não fica em memória.
    setNewPassword("");
    setConfirmPassword("");
  }, [user]);

  if (!user) return null;

  const handleSaveAdmin = async () => {
    setSaving(true);
    const { error } = await (supabase.from("profiles") as any)
      .update({
        phone: phone.trim() || null,
        birth_date: birthDate || null,
        calendar_url: calendarUrl.trim() || null,
      })
      .eq("id", user.id);

    setSaving(false);
    if (error) {
      toast.error("Erro ao atualizar ficha: " + error.message);
    } else {
      toast.success("Ficha do comercial atualizada.");
      onUpdated();
      onClose();
    }
  };

  const handleSetPassword = async () => {
    if (newPassword.length < 6) {
      toast.error("A palavra-passe deve ter pelo menos 6 carateres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("As palavras-passe não coincidem.");
      return;
    }

    setSavingPassword(true);
    try {
      await setUserPassword({ data: { userId: user.id, password: newPassword } });
      toast.success("Palavra-passe atualizada com sucesso.");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao definir palavra-passe.";
      toast.error(msg);
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <Avatar className="h-14 w-14 rounded-xl border border-border">
              <AvatarImage src={user.avatar_url || ""} alt={user.full_name || ""} className="object-cover" />
              <AvatarFallback className="rounded-xl font-bold bg-primary/10 text-primary">
                {getInitials(user.full_name)}
              </AvatarFallback>
            </Avatar>
            <div>
              <DialogTitle className="text-base font-bold">{user.full_name || "Comercial"}</DialogTitle>
              <DialogDescription className="text-xs">{user.email}</DialogDescription>
              <Badge variant={user.isAdmin ? "default" : "outline"} className="mt-1 text-[10px]">
                {ROLE_LABEL[(user.role ?? "consultor") as AppRole]}
              </Badge>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 py-2 text-sm">
          <Field label="Telefone / WhatsApp">
            <input
              type="tel"
              className={inputCls}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ex: 912 345 678"
            />
          </Field>

          <Field label="Data de nascimento">
            <input type="date" className={inputCls} value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
          </Field>

          <Field label="Link da agenda / Meet">
            <input
              type="url"
              className={inputCls}
              value={calendarUrl}
              onChange={(e) => setCalendarUrl(e.target.value)}
              placeholder="https://..."
            />
          </Field>

          <div className="border-t border-border pt-3 mt-3 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Definir palavra-passe (Admin)
            </p>
            <Field label="Nova palavra-passe">
              <input
                type="password"
                minLength={6}
                className={inputCls}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 6 carateres"
                autoComplete="new-password"
              />
            </Field>
            <Field label="Confirmar palavra-passe">
              <input
                type="password"
                minLength={6}
                className={inputCls}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repete a nova palavra-passe"
                autoComplete="new-password"
              />
            </Field>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingPassword || !newPassword || !confirmPassword}
              onClick={handleSetPassword}
            >
              {savingPassword ? "A atualizar…" : "Definir palavra-passe"}
            </Button>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Fechar
          </Button>
          <Button size="sm" disabled={saving} onClick={handleSaveAdmin}>
            {saving ? "A guardar…" : "Guardar dados"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ==========================================
// 4. Ecrã Principal de Configurações
// ==========================================
function Config() {
  const qc = useQueryClient();
  const s = useQuery(settingsQ).data;
  const me = useMe().data;
  const [reg, setReg] = useState("");
  const [demo, setDemo] = useState("");

  const [inspectUser, setInspectUser] = useState<any | null>(null);

  useEffect(() => {
    if (s) {
      setReg(s.register_url);
      setDemo(s.demo_url ?? "");
    }
  }, [s]);

  const users =
    useQuery({
      queryKey: ["users"],
      enabled: !!me?.isAdmin,
      queryFn: async () => {
        const { data: p } = await supabase.from("profiles").select("*").order("created_at", { ascending: false });
        const { data: r } = await supabase.from("user_roles").select("*");
        return (p ?? []).map((u) => {
          const userRole = r?.find((x) => x.user_id === u.id)?.role as AppRole | undefined;
          return {
            ...u,
            role: userRole ?? null,
            isPending: !userRole,
            isAdmin: userRole === "admin",
            isTeamLeader: userRole === "team_leader",
            isConsultant: userRole === "consultor",
          };
        });
      },
    }).data ?? [];

  const pendingUsers = users.filter((u) => u.isPending);
  const activeUsers = users.filter((u) => !u.isPending);

  const save = async () => {
    await supabase
      .from("app_settings")
      .update({ register_url: reg, demo_url: demo || null })
      .eq("id", 1);
    qc.invalidateQueries({ queryKey: ["settings"] });
    toast.success("Configurações guardadas.");
  };

  const approveUser = async (id: string, role: AppRole) => {
    const error = await setRole(id, role);
    if (error) {
      toast.error("Erro ao aprovar utilizador: " + error);
    } else {
      toast.success(`Utilizador aprovado como ${ROLE_LABEL[role]}.`);
      qc.invalidateQueries({ queryKey: ["users"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    }
  };

  const changeRole = async (id: string, role: AppRole) => {
    if (id === me?.user.id && role !== "admin") {
      toast.error("Não podes despromover a tua própria conta de Administrador.");
      return;
    }
    const error = await setRole(id, role);
    if (error) {
      toast.error("Erro ao alterar cargo: " + error);
    } else {
      toast.success("Cargo atualizado.");
      qc.invalidateQueries({ queryKey: ["users"] });
    }
  };

  const revokeAccess = async (id: string) => {
    if (id === me?.user.id) {
      toast.error("Não podes revogar o teu próprio acesso de Administrador.");
      return;
    }
    const { error } = await supabase.from("user_roles").delete().eq("user_id", id);
    if (error) {
      toast.error("Erro ao revogar acesso: " + error.message);
    } else {
      toast.success("Acesso revogado. Utilizador colocado novamente em estado pendente.");
      qc.invalidateQueries({ queryKey: ["users"] });
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <PageHeader title="Configurações" />

      {/* 1. Ficha do Próprio Utilizador */}
      <MyProfileCard />

      {/* 2. Segurança e Palavra-passe */}
      <SecurityCard />

      {/* 3. Cartão de Pedidos Pendentes (Apenas Admin) */}
      {me?.isAdmin && pendingUsers.length > 0 && (
        <Card className="border-amber-500/30 bg-amber-500/5 space-y-4">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
            <Clock className="h-5 w-5 animate-pulse" />
            <h2 className="font-display text-lg font-bold">Pedidos Pendentes de Aprovação ({pendingUsers.length})</h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Estes utilizadores registaram-se com conta Google ou email e estão a aguardar a tua validação para poderem
            aceder ao SQV Sales Studio.
          </p>

          <div className="space-y-3 pt-2">
            {pendingUsers.map((u) => (
              <div
                key={u.id}
                className="flex flex-col gap-3 rounded-xl border border-amber-500/20 bg-background/80 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-foreground">{u.full_name || "Utilizador sem nome"}</p>
                    <Badge variant="outline" className="border-amber-500/40 text-amber-600 dark:text-amber-400">
                      Pendente
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{u.email}</p>
                  <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                    Pedido em: {new Date(u.created_at).toLocaleDateString("pt-PT")}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => approveUser(u.id, "consultor")}
                  >
                    <UserCheck className="h-4 w-4" /> Aprovar como Consultor
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={() => approveUser(u.id, "admin")}>
                    <Shield className="h-4 w-4" /> Admin
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 4. Cartão de Definições Comerciais */}
      <Card className="space-y-4">
        <h2 className="font-display text-lg font-bold">Links da Plataforma</h2>
        <fieldset disabled={!me?.isAdmin} className="space-y-4">
          <Field label="Link de adesão (botão “Iniciar adesão ao SQV”)">
            <TextInput value={reg} onChange={setReg} />
          </Field>
          <Field label="Link da demonstração real do SQV">
            <TextInput value={demo} onChange={setDemo} placeholder="https://" />
          </Field>
        </fieldset>
        {me?.isAdmin ? (
          <button onClick={save} className={btn.primary}>
            Guardar
          </button>
        ) : (
          <p className="text-xs text-muted-foreground">Apenas administradores podem alterar.</p>
        )}
      </Card>

      {/* 5. Cartão de Equipa Ativa com Fotografias e Fichas */}
      {me?.isAdmin && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold">Equipa Comercial Ativa ({activeUsers.length})</h2>
              <p className="text-sm text-muted-foreground">
                Comerciais autorizados. Clica em qualquer consultor para ver a respetiva ficha.
              </p>
            </div>
            <Users className="h-5 w-5 text-muted-foreground" />
          </div>

          <div className="divide-y divide-border pt-2">
            {activeUsers.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Ainda não existem utilizadores ativos.</p>
            ) : (
              activeUsers.map((u: any) => (
                <div key={u.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-11 w-11 rounded-xl border border-border shadow-sm">
                      <AvatarImage src={u.avatar_url || ""} alt={u.full_name || ""} className="object-cover" />
                      <AvatarFallback className="rounded-xl font-bold text-xs bg-primary/10 text-primary">
                        {getInitials(u.full_name)}
                      </AvatarFallback>
                    </Avatar>

                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm text-foreground">{u.full_name || "Sem nome"}</p>
                        {u.id === me.user.id && (
                          <Badge variant="secondary" className="text-[10px]">
                            Tu
                          </Badge>
                        )}
                        <Badge variant={u.isAdmin ? "default" : "outline"} className="text-[10px]">
                          {ROLE_LABEL[(u.role ?? "consultor") as AppRole]}
                        </Badge>
                      </div>

                      <p className="text-xs text-muted-foreground">{u.email}</p>

                      {/* Dados adicionais da ficha */}
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-muted-foreground/80">
                        {u.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3" /> {u.phone}
                          </span>
                        )}
                        {u.birth_date && (
                          <span className="inline-flex items-center gap-1">
                            <Cake className="h-3 w-3 text-amber-500" /> {formatDatePt(u.birth_date)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => setInspectUser(u)}>
                      <User className="h-3.5 w-3.5" /> Ver ficha
                    </Button>

                    <select
                      disabled={u.id === me.user.id}
                      className="rounded-lg border border-input bg-background px-2.5 py-1 text-xs h-8"
                      value={u.role ?? "consultor"}
                      onChange={(e) => changeRole(u.id, e.target.value as AppRole)}
                    >
                      <option value="consultor">Consultor</option>
                      <option value="team_leader">Team Leader</option>
                      <option value="admin">Administrador</option>
                    </select>

                    {u.id !== me.user.id && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive h-8 px-2"
                        title="Revogar acesso"
                        onClick={() => revokeAccess(u.id)}
                      >
                        <UserX className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* Modal com a Ficha Comercial Detalhada */}
      <MemberDetailModal
        user={inspectUser}
        open={Boolean(inspectUser)}
        onClose={() => setInspectUser(null)}
        onUpdated={() => {
          qc.invalidateQueries({ queryKey: ["users"] });
          qc.invalidateQueries({ queryKey: ["me"] });
        }}
      />
    </div>
  );
}
