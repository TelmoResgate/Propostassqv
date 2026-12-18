import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock, Shield, ShieldCheck, UserCheck, UserX, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { settingsQ, useMe } from "@/lib/queries";
import { btn, Card, Field, inputCls, PageHeader, TextInput } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — SQV Sales Studio" },
      { name: "description", content: "Configurações comerciais e gestão de equipa do SQV Sales Studio." },
      { property: "og:title", content: "Configurações — SQV Sales Studio" },
      { property: "og:description", content: "Configurações comerciais e gestão de equipa do SQV Sales Studio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Config,
});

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

function Config() {
  const qc = useQueryClient();
  const s = useQuery(settingsQ).data;
  const me = useMe().data;
  const [reg, setReg] = useState("");
  const [demo, setDemo] = useState("");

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
          const userRole = r?.find((x) => x.user_id === u.id)?.role as "admin" | "consultor" | undefined;
          return {
            ...u,
            role: userRole ?? null,
            isPending: !userRole,
            isAdmin: userRole === "admin",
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

  const approveUser = async (id: string, role: "consultor" | "admin") => {
    await supabase.from("user_roles").delete().eq("user_id", id);
    const { error } = await supabase.from("user_roles").insert({ user_id: id, role });
    if (error) {
      toast.error("Erro ao aprovar utilizador: " + error.message);
    } else {
      toast.success(`Utilizador aprovado como ${role === "admin" ? "Administrador" : "Consultor"}.`);
      qc.invalidateQueries({ queryKey: ["users"] });
      qc.invalidateQueries({ queryKey: ["me"] });
    }
  };

  const changeRole = async (id: string, role: "consultor" | "admin") => {
    if (id === me?.user.id && role !== "admin") {
      toast.error("Não podes despromover a tua própria conta de Administrador.");
      return;
    }
    await supabase.from("user_roles").delete().eq("user_id", id);
    const { error } = await supabase.from("user_roles").insert({ user_id: id, role });
    if (error) {
      toast.error("Erro ao alterar cargo: " + error.message);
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
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Configurações" />

      {/* Cartão de Pedidos Pendentes (Aparece se houver utilizadores à espera) */}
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

      {/* Cartão de Definições Comerciais */}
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

      {/* Cartão de Equipa Ativa */}
      {me?.isAdmin && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold">Equipa Comercial Ativa ({activeUsers.length})</h2>
              <p className="text-sm text-muted-foreground">
                Utilizadores com acesso autorizado às propostas e biblioteca.
              </p>
            </div>
            <Users className="h-5 w-5 text-muted-foreground" />
          </div>

          <div className="divide-y divide-border pt-2">
            {activeUsers.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Ainda não existem utilizadores ativos.</p>
            ) : (
              activeUsers.map((u) => (
                <div key={u.id} className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{u.full_name}</p>
                      {u.id === me.user.id && (
                        <Badge variant="secondary" className="text-[10px]">
                          Tu
                        </Badge>
                      )}
                      <Badge variant={u.isAdmin ? "default" : "outline"} className="text-[11px]">
                        {u.isAdmin ? "Administrador" : "Consultor"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      disabled={u.id === me.user.id}
                      className="rounded-lg border border-input bg-background px-3 py-1.5 text-sm"
                      value={u.isAdmin ? "admin" : "consultor"}
                      onChange={(e) => changeRole(u.id, e.target.value as "admin" | "consultor")}
                    >
                      <option value="consultor">Consultor</option>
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
    </div>
  );
}
