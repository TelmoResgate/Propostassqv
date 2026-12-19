import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { toast } from "sonner";
import { Check, Copy, Edit2, MessageSquareQuote, Search, ShieldAlert, Sparkles, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/lib/queries";
import { PageHeader, Card, inputCls, btn } from "@/components/kit";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/objecoes")({
  head: () => ({
    meta: [
      { title: "Manual de Objeções — SQV Sales Studio" },
      { name: "description", content: "Biblioteca central de objeções comerciais e argumentos SQV." },
      { property: "og:title", content: "Manual de Objeções — SQV Sales Studio" },
      { property: "og:description", content: "Biblioteca central de objeções comerciais e argumentos SQV." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ObjecoesPage,
});

export type Objection = {
  id: string;
  order_num: number;
  title: string;
  profile: "Financeira" | "Operacional" | "Tecnológica" | "Comportamental" | "Confiança";
  short_response: string;
  discovery_question: string;
  internal_notes: string;
  is_active: boolean;
  version: number;
  updated_at: string;
};

const PROFILES = ["Todos", "Financeira", "Operacional", "Tecnológica", "Comportamental", "Confiança"] as const;

function ObjecoesPage() {
  const { data: me } = useMe();
  const isAdmin = me?.isAdmin;
  const qc = useQueryClient();

  const [q, setQ] = useState("");
  const [profileFilter, setProfileFilter] = useState<string>("Todos");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Objection | null>(null);

  // 1. Obter Objeções
  const { data: objections = [], isLoading } = useQuery({
    queryKey: ["objections"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("objections")
        .select("*")
        .order("order_num", { ascending: true });
      if (error) throw error;
      return data as Objection[];
    },
  });

  // 2. Obter Regras do Manual
  const { data: rules } = useQuery({
    queryKey: ["objection_rules"],
    queryFn: async () => {
      const { data } = await supabase.from("objection_rules").select("*").eq("id", "manual_v2").maybeSingle();
      return data?.content as {
        regras_fundamentais: string[];
        avisos_criticos: string[];
        regras_perfis: Record<string, string>;
      } | null;
    },
  });

  // Mutação para guardar edição (Admin)
  const saveMutation = useMutation({
    mutationFn: async (item: Objection) => {
      const { error } = await supabase
        .from("objections")
        .update({
          title: item.title,
          profile: item.profile,
          short_response: item.short_response,
          discovery_question: item.discovery_question,
          internal_notes: item.internal_notes,
          is_active: item.is_active,
          version: (item.version || 1) + 1,
          updated_at: new Date().toISOString(),
          updated_by: me?.user.id ?? null,
        })
        .eq("id", item.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Objeção atualizada para toda a equipa.");
      qc.invalidateQueries({ queryKey: ["objections"] });
      setEditing(null);
    },
    onError: () => {
      toast.error("Erro ao guardar alteração. Confirma se tens perfil de administrador.");
    },
  });

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success("Resposta copiada para a área de transferência!");
    setTimeout(() => setCopiedId(null), 2500);
  };

  const list = useMemo(() => {
    return objections.filter((o) => {
      if (!isAdmin && !o.is_active) return false;
      if (profileFilter !== "Todos" && o.profile !== profileFilter) return false;
      if (q) {
        const text = [o.title, o.short_response, o.discovery_question, o.internal_notes, o.profile].join(" ").toLowerCase();
        if (!text.includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [objections, profileFilter, q, isAdmin]);

  return (
    <div className="mx-auto max-w-6xl pb-16">
      <PageHeader
        title="Manual de Objeções Comerciais"
        sub="Respostas de combate, perguntas de isolamento e regras de método SQV"
      />

      {/* Secção Fixa: Regras Fundamentais e Avisos do Manual v2 */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Card className="border-primary/20 bg-primary/5 p-4">
          <div className="flex items-center gap-2 font-semibold text-primary mb-2 text-sm">
            <Sparkles className="h-4 w-4" /> Regras Fundamentais (Método SQV)
          </div>
          <ul className="space-y-1.5 text-xs text-muted-foreground list-disc pl-4">
            {rules?.regras_fundamentais?.map((r, i) => (
              <li key={i}>{r}</li>
            )) ?? (
              <>
                <li>Classificar sempre o perfil da objeção antes de responder.</li>
                <li>Isolar a objeção real: garantir que resolvendo este ponto avançamos.</li>
                <li>Números só quando ajudam: recorrer ao simulador para demonstrar poupança.</li>
                <li>Nunca repetir argumentos já registados anteriormente nesta lead.</li>
              </>
            )}
          </ul>
        </Card>

        <Card className="border-amber-500/20 bg-amber-500/5 p-4">
          <div className="flex items-center gap-2 font-semibold text-amber-600 dark:text-amber-400 mb-2 text-sm">
            <ShieldAlert className="h-4 w-4" /> Avisos Críticos de Conduta
          </div>
          <ul className="space-y-1.5 text-xs text-muted-foreground list-disc pl-4">
            {rules?.avisos_criticos?.map((a, i) => (
              <li key={i}>{a}</li>
            )) ?? (
              <>
                <li>Nunca revelar o que a lead viu ou mexeu na proposta pública.</li>
                <li>Nunca usar «vocês» — referir sempre «o restaurante» ou «a casa».</li>
                <li>Preços apenas quando expressamente pedidos.</li>
                <li>Primeira negativa nunca fecha CL (Perdida) automaticamente.</li>
              </>
            )}
          </ul>
        </Card>
      </div>

      {/* Filtros e Pesquisa */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 basis-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            className={`${inputCls} pl-9`}
            placeholder="Pesquisar frase do cliente, argumento ou notas..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PROFILES.map((p) => (
            <Button
              key={p}
              type="button"
              size="sm"
              variant={profileFilter === p ? "default" : "outline"}
              className="h-8 text-xs"
              onClick={() => setProfileFilter(p)}
            >
              {p}
            </Button>
          ))}
        </div>
      </div>

      {/* Lista de Objeções */}
      {isLoading ? (
        <p className="text-sm text-muted-foreground py-12 text-center">A carregar manual de objeções...</p>
      ) : list.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground text-sm">
          Nenhuma objeção encontrada com o critério de pesquisa.
        </Card>
      ) : (
        <div className="space-y-4">
          {list.map((o) => (
            <Card key={o.id} className="p-5 transition-colors hover:border-primary/40">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-bold text-foreground">
                    #{o.order_num}
                  </span>
                  <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                    {o.profile}
                  </span>
                  {!o.is_active && (
                    <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                      Inativa
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-8 text-xs gap-1.5"
                    onClick={() => handleCopy(o.short_response, o.id)}
                  >
                    {copiedId === o.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" /> Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copiar resposta
                      </>
                    )}
                  </Button>

                  {isAdmin && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs text-muted-foreground"
                      onClick={() => setEditing(o)}
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              <h3 className="text-base font-semibold text-foreground mb-3 flex items-center gap-2">
                <MessageSquareQuote className="h-4 w-4 text-primary shrink-0" />
                {o.title}
              </h3>

              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-lg bg-muted/40 p-3">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                    Resposta curta pronta a colar:
                  </p>
                  <p className="text-foreground leading-relaxed">{o.short_response || "Ainda sem resposta definida."}</p>
                </div>

                <div className="rounded-lg bg-muted/40 p-3">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                    Pergunta de descoberta / isolamento:
                  </p>
                  <p className="text-foreground leading-relaxed">
                    {o.discovery_question || "Sem pergunta de descoberta."}
                  </p>
                </div>
              </div>

              {o.internal_notes && (
                <div className="mt-3 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground/80">Nota de método:</span> {o.internal_notes}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Modal / Diálogo de Edição para Admin */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-base">Editar Objeção #{editing.order_num}</h3>
              <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Frase da Objeção (Título)</label>
                <input
                  className={inputCls}
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Perfil</label>
                <select
                  className={inputCls}
                  value={editing.profile}
                  onChange={(e) => setEditing({ ...editing, profile: e.target.value as Objection["profile"] })}
                >
                  {PROFILES.filter((p) => p !== "Todos").map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Resposta Curta Pronta a Colar</label>
                <textarea
                  className={`${inputCls} h-24 resize-none`}
                  value={editing.short_response}
                  onChange={(e) => setEditing({ ...editing, short_response: e.target.value })}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Pergunta de Descoberta / Isolamento</label>
                <textarea
                  className={`${inputCls} h-20 resize-none`}
                  value={editing.discovery_question}
                  onChange={(e) => setEditing({ ...editing, discovery_question: e.target.value })}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Notas Internas de Método (O que não dizer)</label>
                <textarea
                  className={`${inputCls} h-20 resize-none`}
                  value={editing.internal_notes}
                  onChange={(e) => setEditing({ ...editing, internal_notes: e.target.value })}
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="active_chk"
                  checked={editing.is_active}
                  onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                  className="rounded border-border text-primary"
                />
                <label htmlFor="active_chk" className="text-xs font-medium text-foreground cursor-pointer">
                  Objeção ativa para a equipa
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-border">
                <Button variant="ghost" onClick={() => setEditing(null)}>
                  Cancelar
                </Button>
                <Button onClick={() => saveMutation.mutate(editing)} disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? "A guardar..." : "Guardar Alterações"}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
