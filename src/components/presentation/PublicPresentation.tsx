import { useEffect, useMemo, useRef, useState } from "react";
import { RecommendationBanner, Welcome, type LeadInfo } from "@/components/presentation/Welcome";
import { hiddenSlides, recommendPlan, discoveryCalc, discoveryDeck, moduleTopic, topicAnswer } from "@/lib/journey";
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { runBackground } from "@/lib/telemetry";
import { PresentationViewer } from "@/components/presentation/PresentationViewer";
import { DiscoveryGate } from "@/components/presentation/DiscoveryGate";
import { computeConfiguredBudget, normalizeCalc, type Calc } from "@/lib/sqv";
import type { DeckModule, DeckPlan, DeckExtra } from "@/components/presentation/Slide";

import { Clock, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reactivationUrl } from "@/lib/presentation-link";

export function PublicPresentation({ token }: { token: string }) {
  const q = useQuery({
    queryKey: ["public", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_public_presentation", { _token: token });
      if (error) throw error;
      return data as Record<string, unknown> | null;
    },
    refetchInterval: 1500,
  });
  const session = useMemo(() => crypto.randomUUID(), []);
  const track = (type: string, slide: string | null, data: Record<string, unknown> = {}) => {
    void runBackground(supabase.rpc("track_presentation_event", { _token: token, _session: session, _type: type, _slide: slide ?? "", _data: data as never }));
  };
  const loaded = !!q.data;
  useEffect(() => { if (loaded) track("open", null, { device: window.innerWidth < 768 ? "telemóvel" : "computador" }); }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const p = q.data;
  const [answers, setAnswers] = useState<Answers | null>(null);
  const [structure, setStructure] = useState<BusinessStructure | null>(null);
  const [welcomed, setWelcomed] = useState(false);
  const inited = useRef(false);
  useEffect(() => {
    if (!p || inited.current) return; inited.current = true;
    const storedStructure = (p["structure"] as BusinessStructure) ?? {};
    const storedCalc = normalizeCalc((p["calc"] as Partial<Calc>) ?? {});
    setAnswers((p["answers"] as Answers) ?? {});
    setStructure(storedStructure.nifs?.length ? storedStructure : { nifs: storedCalc.nifs.map((locations, i) => ({ name: `NIF ${i + 1}`, locations, virtualBrands: storedCalc.virtualBrands[i] ?? [] })) });
    if (sessionStorage.getItem(`sqv-welcome-${token}`)) setWelcomed(true);
  }, [p, token]);
  const persist = (a: Answers, s: BusinessStructure | null) => {
    setAnswers((x) => ({ ...(x ?? {}), ...a }));
    if (s) setStructure(s);
    void runBackground(supabase.rpc("save_public_discovery", { _token: token, _answers: a as never, _structure: (s ?? {}) as never }));
  };
  if (q.isLoading) return <div className="grid min-h-screen place-items-center text-muted-foreground">A carregar…</div>;
  if (q.isError) return <div className="grid min-h-screen place-items-center text-muted-foreground">Não foi possível carregar a apresentação. Tente novamente.</div>;
  if (!q.data) return <main className="grid min-h-screen place-items-center bg-background px-6 py-12">
    <div className="max-w-lg text-center">
      <Clock className="mx-auto h-12 w-12 text-muted-foreground" />
      <h1 className="mt-6 font-display text-3xl font-bold">Link expirado ou indisponível</h1>
      <p className="mt-4 text-muted-foreground">O acesso a esta reunião expirou ou o link já não está disponível. Para pedir a reativação, contacte TELMO RESGATE.</p>
      <p className="mt-4 text-lg font-semibold">916 491 770</p>
      <Button asChild className="mt-6"><a href={reactivationUrl(window.location.href)} target="_blank" rel="noreferrer"><MessageCircle /> Pedir reativação por WhatsApp</a></Button>
    </div>
  </main>;
  const mode = q.data["mode"] === "seguimento" ? "seguimento" : "cold";
  const st = structure ?? {}; const ans = answers ?? {};
  if (!welcomed && answers) return <Welcome mode={mode} restaurant={(q.data["restaurant"] as string) ?? null} logo={(q.data["logo_url"] as string) ?? null}
    info={(q.data["lead_info"] as LeadInfo) ?? {}} structure={st}
    onDone={(s, a) => { sessionStorage.setItem(`sqv-welcome-${token}`, "1"); setWelcomed(true); track("welcome", null, { mode, confirmed: !s }); if (s || Object.keys(a).length) persist(a, s); }} />;
  const modules = (q.data["module_content"] as DeckModule[]) ?? [];
  const plans = (q.data["plans"] as DeckPlan[]) ?? [];
  const rec = recommendPlan(ans, st);
  const plan = (q.data["plan"] as DeckPlan | null) ?? null;
  const calc = discoveryCalc(normalizeCalc((q.data["calc"] as Partial<Calc>) ?? {}), st, ans);
  const extras = (q.data["extras"] as DeckExtra[]) ?? [];
  const budget = plan ? computeConfiguredBudget(calc, plan, extras) : null;
  const hidden = hiddenSlides(ans, modules, st);
  const originalNifs = normalizeCalc((q.data["calc"] as Partial<Calc>) ?? {}).nifs.length;
  const setupTotal = typeof q.data["setup_total"] === "number" ? Math.round(q.data["setup_total"] / originalNifs * calc.nifs.length * 100) / 100 : null;
  const payload = { ...q.data, setup_total: setupTotal, structure: st, answers: ans,
    modules: discoveryDeck((q.data["modules"] as string[]) ?? [], modules),
    module_content: modules.filter((m) => !hidden.includes(m.id)),
    calc: { ...calc, monthly: budget?.monthlyTotal ?? calc.monthly },
    plan_reason: rec.kind === "S2" || rec.kind === "S3" ? `As suas respostas sugerem o ${rec.kind}; o orçamento abaixo mantém o plano escolhido com o comercial.` : q.data["plan_reason"],
  };
  return <PresentationViewer key={token} payload={payload} hidden={hidden}
    gate={(id) => {
      const m = modules.find((m) => m.id === id);
      const topic = m ? moduleTopic(m) : null;
      if (!topic || topicAnswer(topic, ans) != null) return null;
      return <DiscoveryGate key={`${id}-${JSON.stringify(st)}`} topic={topic} structure={st} onAnswer={(a, s) => { track("answer", id, a); persist(a, s); }} />;
    }}
    banner={(id) => id === "plano" ? <RecommendationBanner rec={rec} plans={plans} /> : null} onTrack={track} onJoin={() => { track("join", null); void runBackground(supabase.rpc("log_public_join_click", { _token: token })); }} />;
}
