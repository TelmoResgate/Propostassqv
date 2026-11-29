import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { settingsQ, useMe } from "@/lib/queries";
import { btn, Card, Field, PageHeader, TextInput } from "@/components/kit";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — SQV Sales Studio" }, { name: "description", content: "Configurações comerciais e utilizadores do SQV Sales Studio." }, { property: "og:title", content: "Configurações — SQV Sales Studio" }, { property: "og:description", content: "Configurações comerciais e utilizadores do SQV Sales Studio." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Config,
});

function Config() {
  const qc = useQueryClient();
  const s = useQuery(settingsQ).data;
  const me = useMe().data;
  const [reg, setReg] = useState(""); const [demo, setDemo] = useState("");
  useEffect(() => { if (s) { setReg(s.register_url); setDemo(s.demo_url ?? ""); } }, [s]);
  const users = useQuery({
    queryKey: ["users"], enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data: p } = await supabase.from("profiles").select("*");
      const { data: r } = await supabase.from("user_roles").select("*");
      return (p ?? []).map((u) => ({ ...u, admin: !!r?.some((x) => x.user_id === u.id && x.role === "admin") }));
    },
  }).data ?? [];
  const save = async () => { await supabase.from("app_settings").update({ register_url: reg, demo_url: demo || null }).eq("id", 1); qc.invalidateQueries({ queryKey: ["settings"] }); toast.success("Configurações guardadas."); };
  const setAdmin = async (id: string, admin: boolean) => {
    if (admin) await supabase.from("user_roles").insert({ user_id: id, role: "admin" });
    else await supabase.from("user_roles").delete().eq("user_id", id).eq("role", "admin");
    qc.invalidateQueries({ queryKey: ["users"] });
  };
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Configurações" />
      <Card className="space-y-4">
        <fieldset disabled={!me?.isAdmin} className="space-y-4">
          <Field label="Link de adesão (botão “Iniciar adesão ao SQV”)"><TextInput value={reg} onChange={setReg} /></Field>
          <Field label="Link da demonstração real do SQV"><TextInput value={demo} onChange={setDemo} placeholder="https://" /></Field>
        </fieldset>
        {me?.isAdmin ? <button onClick={save} className={btn.primary}>Guardar</button> : <p className="text-xs text-muted-foreground">Apenas administradores podem alterar.</p>}
      </Card>
      {me?.isAdmin && (
        <Card>
          <h2 className="mb-1 font-display text-lg font-bold">Utilizadores</h2>
          <p className="mb-4 text-sm text-muted-foreground">Novos utilizadores entram como Consultor. O primeiro utilizador é Administrador.</p>
          {users.map((u) => (
            <div key={u.id} className="flex items-center justify-between border-t border-border py-3">
              <div><p className="font-medium">{u.full_name}</p><p className="text-xs text-muted-foreground">{u.email}</p></div>
              <select disabled={u.id === me.user.id} className="rounded-lg border border-input bg-background px-3 py-1.5 text-sm" value={u.admin ? "admin" : "consultor"} onChange={(e) => setAdmin(u.id, e.target.value === "admin")}>
                <option value="consultor">Consultor</option><option value="admin">Administrador</option>
              </select>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
