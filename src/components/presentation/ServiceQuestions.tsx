import { Button } from "@/components/ui/button";
import type { Answers } from "@/lib/discovery";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { leadQ } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";

export type ServiceTopic = "reservas" | "mesa";
const fieldClass = "mt-2 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-foreground";
const PROVIDERS = ["TheFork", "Dish", "DigIn", "Umai", "CoverManager"];

export function ServiceQuestions({ topic, answers, onChange, consultant = false }: {
  topic: ServiceTopic; answers: Answers; onChange?: ((patch: Answers) => void) | undefined; consultant?: boolean;
}) {
  const key = (field: string) => `${topic}.${field}`;
  const active = answers[key("servico_ativo")];
  const provider = String(answers[key("servico_atual")] ?? "");
  const selection = String(answers[key("prestador_opcao")] ?? (PROVIDERS.includes(provider) ? provider : provider ? "Outro" : ""));
  const set = (field: string, value: string | number) => onChange?.({ [key(field)]: value });
  return <section className="mt-6 space-y-4 border-t border-border pt-5" aria-label={topic === "reservas" ? "Serviço atual de Reservas" : "Serviço atual de QR Code"}>
    <p className="font-semibold">{topic === "reservas" ? "Já usa algum serviço digital para reservas?" : "Já usa algum serviço de QR Code / menu digital?"}</p>
    <div className="flex gap-2" role="group" aria-label="Já utiliza um serviço?">{[["nao", "Não"], ["sim", "Sim"]].map(([value, label]) => <Button key={value} variant={active === value ? "default" : "outline"} size="sm" aria-pressed={active === value} disabled={!onChange} onClick={() => value && set("servico_ativo", value)}>{label}</Button>)}</div>
    {active === "sim" && <div className="grid gap-4 sm:grid-cols-2">
      <div>{topic === "reservas" ? <>
        <label className="block text-sm">Qual serviço de reservas?<select aria-label="Serviço de reservas" className={fieldClass} value={selection} disabled={!onChange} onChange={(e) => onChange?.({ [key("prestador_opcao")]: e.target.value, [key("servico_atual")]: e.target.value === "Outro" ? "" : e.target.value })}><option value="">Selecionar</option>{[...PROVIDERS, "Outro"].map((p) => <option key={p}>{p}</option>)}</select></label>
        {selection === "Outro" && <label className="mt-3 block text-sm">Outro serviço<input aria-label="Outro serviço de reservas" className={fieldClass} value={provider} readOnly={!onChange} maxLength={150} onChange={(e) => set("servico_atual", e.target.value)} /></label>}
      </> : <label className="block text-sm">Qual serviço de QR Code?<input aria-label="Serviço de QR Code" className={fieldClass} value={provider} readOnly={!onChange} maxLength={150} onChange={(e) => set("servico_atual", e.target.value)} /></label>}</div>
      <label className="block text-sm">Quanto paga por mês? (€)<input aria-label={`Custo atual de ${topic === "reservas" ? "Reservas" : "QR Code"}`} className={fieldClass} type="number" min={0} step="0.01" value={answers[key("custo_atual")] ?? ""} readOnly={!onChange} onChange={(e) => set("custo_atual", e.target.value === "" ? "" : Math.max(0, Number(e.target.value) || 0))} /></label>
    </div>}
    {consultant && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={answers[key("mostrar_comparacao")] !== "nao"} onChange={(e) => set("mostrar_comparacao", e.target.checked ? "sim" : "nao")} />Mostrar comparação de {topic === "reservas" ? "Reservas" : "QR Code"} na proposta</label>}
  </section>;
}

export function ConsultantServiceQuestions({ leadId, topic }: { leadId: string; topic: ServiceTopic | "both" | null }) {
  const qc = useQueryClient();
  const { data: lead } = useQuery(leadQ(leadId));
  const [patch, setPatch] = useState<Answers>({});
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const pending = useRef<Answers>({});
  const revision = useRef(0);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    if (!Object.keys(patch).length) return;
    const version = revision.current;
    const timer = setTimeout(() => {
      const snapshot = { ...pending.current };
      queue.current = queue.current.then(async () => {
        const { data: fresh, error: readError } = await supabase.from("leads").select("discovery_answers").eq("id", leadId).single();
        if (readError || !fresh) throw readError ?? new Error("Respostas indisponíveis");
        const answers = { ...(fresh.discovery_answers as Answers), ...snapshot };
        const { error } = await supabase.from("leads").update({ discovery_answers: answers, discovery_updated_at: new Date().toISOString() }).eq("id", leadId);
        if (error) throw error;
        if (revision.current === version) { pending.current = {}; setPatch({}); setSaving("saved"); }
        await qc.invalidateQueries({ queryKey: ["lead", leadId] });
      }).catch(() => { if (revision.current === version) setSaving("error"); });
    }, 600);
    return () => clearTimeout(timer);
  }, [patch, leadId, qc]);
  const update = (changes: Answers) => { pending.current = { ...pending.current, ...changes }; revision.current += 1; setPatch({ ...pending.current }); setSaving("saving"); };
  if (!lead || !topic) return null;
  return <>{(topic === "both" ? ["reservas", "mesa"] as const : [topic]).map((t) => <ServiceQuestions key={t} topic={t} answers={{ ...(lead.discovery_answers as Answers), ...patch }} consultant onChange={update} />)}<p className="mt-2 text-xs text-muted-foreground" aria-live="polite">{saving === "saving" ? "A guardar…" : saving === "saved" ? "✓ Guardado automaticamente" : saving === "error" ? "Não foi possível guardar." : ""}</p>{saving === "error" && <Button variant="outline" size="sm" onClick={() => update({})}>Tentar novamente</Button>}</>;
}