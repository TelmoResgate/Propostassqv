import { Button } from "@/components/ui/button";
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { leadQ } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import { completeServiceAnswers, moduleInterest, moduleInterestPatch, physicalLocations, serviceAnswer, serviceAnswerPatch, serviceLocations } from "@/lib/journey";
import { serviceCostBasis } from "@/lib/sqv";

export type ServiceTopic = "reservas" | "mesa";
const fieldClass = "mt-2 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-foreground";
const PROVIDERS = ["TheFork", "Dish", "DigIn", "Umai", "CoverManager"];

/** One service block: on/off, current provider and amount, and the physical restaurants it applies to. */
export function ServiceQuestions({ topic, answers, structure = {}, onChange, consultant = false }: {
  topic: ServiceTopic; answers: Answers; structure?: BusinessStructure; onChange?: ((patch: Answers) => void) | undefined; consultant?: boolean;
}) {
  const key = (field: string) => `${topic}.${field}`;
  const name = topic === "reservas" ? "Reservas" : "QR Code";
  const active = serviceAnswer(topic, answers);
  const interest = moduleInterest(topic, answers);
  const interestQuestion = topic === "reservas" ? "Quer ver os benefícios de ter um sistema de reservas?" : "Quer ver o que ganha ao usar menus em QR Code nas mesas do seu restaurante?";
  const locations = physicalLocations(structure);
  const picked = serviceLocations(topic, answers, structure);
  const provider = String(answers[key("servico_atual")] ?? "");
  const selection = String(answers[key("prestador_opcao")] ?? (PROVIDERS.includes(provider) ? provider : provider ? "Outro" : ""));
  const basis = serviceCostBasis(topic, answers);
  // Every edit confirms the service as active, so older answers keep one consistent on/off state.
  const set = (changes: Answers) => onChange?.({ ...(active ? { [key("servico_ativo")]: active } : {}), ...changes });
  const setProvider = (option: string, service: string) => {
    const next = { ...answers, [key("servico_atual")]: service };
    delete next[key("base_valor")];
    // Only the consultant stores a basis; for the lead it always follows the chosen provider.
    set({ [key("prestador_opcao")]: option, [key("servico_atual")]: service, ...(consultant ? { [key("base_valor")]: serviceCostBasis(topic, next) } : {}) });
  };
  const legend = basis === "total_negocio"
    ? (topic === "reservas" && provider === "TheFork" ? "Indique o total que paga ao TheFork por mês (comissões incluídas), em todos os restaurantes." : "Indique o total que paga por mês, em todos os restaurantes.")
    : "Indique o que paga por restaurante, por mês.";
  return <section className="space-y-4 border-t border-border pt-5" aria-label={`Serviço atual de ${name}`}>
    <p className="font-semibold">{topic === "reservas" ? "Já usa algum serviço digital para reservas?" : "Já usa algum serviço de QR Code / menu digital?"}</p>
    <div className="flex gap-2" role="group" aria-label={`Já utiliza um serviço de ${name}?`}>{(["nao", "sim"] as const).map((value) => <Button key={value} variant={active === value ? "default" : "outline"} size="sm" aria-pressed={active === value} disabled={!onChange} onClick={() => onChange?.(serviceAnswerPatch(topic, value, answers, structure))}>{value === "sim" ? "Sim" : "Não"}</Button>)}</div>
    {active === "nao" && <div className="space-y-3 border-l-2 border-border pl-4">
      <p className="text-sm font-medium">{interestQuestion}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={interestQuestion}>{(["nao", "sim"] as const).map((value) => <Button key={value} variant={interest === value ? "default" : "outline"} size="sm" aria-pressed={interest === value} disabled={!onChange} onClick={() => onChange?.(moduleInterestPatch(topic, value))}>{value === "sim" ? "Sim, quero ver" : "Não"}</Button>)}</div>
    </div>}
    {active === "sim" && <div className="grid gap-4 sm:grid-cols-2">
      <div>{topic === "reservas" ? <>
        <label className="block text-sm">Qual serviço de reservas?<select aria-label="Serviço de reservas" className={fieldClass} value={selection} disabled={!onChange} onChange={(e) => setProvider(e.target.value, e.target.value === "Outro" ? "" : e.target.value)}><option value="">Selecionar</option>{[...PROVIDERS, "Outro"].map((p) => <option key={p}>{p}</option>)}</select></label>
        {selection === "Outro" && <label className="mt-3 block text-sm">Outro serviço<input aria-label="Outro serviço de reservas" className={fieldClass} value={provider} readOnly={!onChange} maxLength={150} onChange={(e) => set({ [key("servico_atual")]: e.target.value })} /></label>}
      </> : <label className="block text-sm">Qual serviço de QR Code?<input aria-label="Serviço de QR Code" className={fieldClass} value={provider} readOnly={!onChange} maxLength={150} onChange={(e) => set({ [key("servico_atual")]: e.target.value })} /></label>}</div>
      <div>
        <label className="block text-sm">Quanto paga por mês? (€)<input aria-label={`Custo atual de ${name}`} className={fieldClass} type="number" min={0} step="0.01" value={answers[key("custo_atual")] ?? ""} readOnly={!onChange} onChange={(e) => set({ [key("custo_atual")]: e.target.value === "" ? "" : Math.max(0, Number(e.target.value) || 0) })} /></label>
        <p className="mt-1 text-xs text-muted-foreground">{legend}</p>
      </div>
      {locations.length > 1 && <fieldset className="sm:col-span-2">
        <legend className="text-sm">{topic === "reservas" ? "Em que restaurantes quer ativar as reservas?" : "Em que restaurantes quer ativar o QR Code nas mesas?"} <span className="text-muted-foreground">({picked.length} de {locations.length})</span></legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">{locations.map((l) => <label key={l.id} className="flex min-w-0 items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
          <input type="checkbox" checked={picked.includes(l.id)} disabled={!onChange || (picked.length === 1 && picked.includes(l.id))} onChange={() => onChange?.(serviceAnswerPatch(topic, "sim", answers, structure, picked.includes(l.id) ? picked.filter((id) => id !== l.id) : [...picked, l.id]))} />
          <span className="min-w-0 break-words">{l.label}</span>
        </label>)}</div>
      </fieldset>}
      {consultant && <label className="block text-sm">Como interpretar o valor indicado<select aria-label={`Base do valor de ${name}`} className={fieldClass} value={basis} onChange={(e) => set({ [key("base_valor")]: e.target.value })}><option value="por_restaurante_fisico">Por restaurante físico</option><option value="total_negocio">Total do negócio</option></select></label>}
    </div>}
    {consultant && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={answers[key("mostrar_comparacao")] !== "nao"} onChange={(e) => onChange?.({ [key("mostrar_comparacao")]: e.target.checked ? "sim" : "nao" })} />Mostrar comparação de {name} na proposta</label>}
  </section>;
}

/** The single "current services" screen shared by the public link and the consultant. */
export function CurrentServices({ answers, structure = {}, onChange, onContinue, consultant = false }: {
  answers: Answers; structure?: BusinessStructure; onChange?: ((patch: Answers) => void) | undefined; onContinue?: (() => void) | undefined; consultant?: boolean;
}) {
  const next = () => {
    const missing = completeServiceAnswers(answers, structure);
    if (onChange && Object.keys(missing).length) onChange(missing);
    onContinue?.();
  };
  return <section className="mx-auto w-full max-w-2xl space-y-6" aria-label="Serviços atuais">
    <div><h2 className="font-display text-2xl font-bold sm:text-3xl">Que serviços digitais usa hoje?</h2>
      <p className="mt-2 text-sm text-muted-foreground">Só mostramos o que faz sentido para o seu negócio. Pode alterar estas respostas mais tarde.</p></div>
    {(["reservas", "mesa"] as const).map((topic) => <ServiceQuestions key={topic} topic={topic} answers={answers} structure={structure} onChange={onChange} consultant={consultant} />)}
    {onContinue && <Button onClick={next}>Continuar</Button>}
  </section>;
}

export function ConsultantServiceQuestions({ leadId, topic, structure }: { leadId: string; topic: ServiceTopic | "both" | "screen" | null; structure?: BusinessStructure }) {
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
  const answers = { ...(lead.discovery_answers as Answers), ...patch };
  const business = structure ?? (lead.business_structure as BusinessStructure) ?? {};
  return <>{topic === "screen" ? <CurrentServices answers={answers} structure={business} consultant onChange={update} />
    : <div className="mt-6 space-y-4">{(topic === "both" ? ["reservas", "mesa"] as const : [topic]).map((t) => <ServiceQuestions key={t} topic={t} answers={answers} structure={business} consultant onChange={update} />)}</div>}
    <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">{saving === "saving" ? "A guardar…" : saving === "saved" ? "✓ Guardado automaticamente" : saving === "error" ? "Não foi possível guardar." : ""}</p>{saving === "error" && <Button variant="outline" size="sm" onClick={() => update({})}>Tentar novamente</Button>}</>;
}
