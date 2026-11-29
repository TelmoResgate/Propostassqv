import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/kit";
import { summarize, type PresentationEvent } from "@/lib/telemetry";
import { SPECIAL_SLIDES, isSpecial } from "@/lib/sqv";

const HEAT = {
  quente: { label: "Muito quente · pronta a fechar", cls: "bg-destructive/15 text-destructive" },
  interessada: { label: "Interessada", cls: "bg-warning/20 text-foreground" },
  fria: { label: "Fria · sem envolvimento", cls: "bg-muted text-muted-foreground" },
} as const;
const dur = (s: number) => s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s` : `${s}s`;
const when = (iso: string) => new Date(iso).toLocaleString("pt-PT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function LeadRadar({ leadId, meetingId, deckSize = 0 }: { leadId?: string; meetingId?: string; deckSize?: number }) {
  const { data: events = [] } = useQuery({
    queryKey: ["presentation-events", leadId, meetingId],
    refetchInterval: 15000,
    queryFn: async () => {
      let q = supabase.from("presentation_events").select("session_id,type,slide,data,created_at").order("created_at", { ascending: false }).limit(1000);
      q = meetingId ? q.eq("meeting_id", meetingId) : q.eq("lead_id", leadId!);
      return ((await q).data ?? []) as PresentationEvent[];
    },
  });
  const { data: titles = {} } = useQuery({ queryKey: ["module-titles"], queryFn: async () => Object.fromEntries(((await supabase.from("modules").select("id,title")).data ?? []).map((m) => [m.id, m.title])) as Record<string, string> });
  const name = (s: string) => isSpecial(s) ? SPECIAL_SLIDES[s] : titles[s] ?? s;
  const s = summarize(events, deckSize);
  const heat = events.length ? HEAT[s.heat] : HEAT.fria;
  const line = (e: PresentationEvent) => {
    switch (e.type) {
      case "open": return `Abriu a apresentação (${String(e.data?.["device"] ?? "")})`;
      case "slide": return `Viu "${name(e.slide ?? "")}" durante ${dur(Number(e.data?.["seconds"]) || 0)}`;
      case "video": return `Viu um vídeo em "${name(e.slide ?? "")}"`;
      case "link": return `Clicou no link ${String(e.data?.["host"] ?? "")}`;
      case "join": return "Clicou em ADERIR";
      default: return e.type;
    }
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display font-bold">Comportamento na apresentação</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${heat.cls}`}>{events.length ? heat.label : "Ainda não abriu o link"}</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[["Aberturas", s.opens], ["Slides vistos", deckSize ? `${s.seen}/${deckSize}` : s.seen], ["Tempo total", dur(s.totalSeconds)], ["Vídeos", s.videos], ["Aderir", s.joins]].map(([l, v]) => (
          <div key={l as string} className="rounded-2xl border border-border p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="font-display text-xl font-bold">{v}</p></div>
        ))}
      </div>
      {s.lastAt && <p className="mt-2 text-xs text-muted-foreground">Última atividade: {when(new Date(s.lastAt).toISOString())}</p>}
      {s.top.length > 0 && <div className="mt-4"><p className="text-sm font-semibold">Páginas mais consultadas</p>
        <ul className="mt-2 space-y-1 text-sm">{s.top.slice(0, 6).map(([slide, sec]) => (
          <li key={slide} className="flex justify-between gap-2"><span>{name(slide)}</span><span className="text-muted-foreground">{dur(sec)} · {s.slideViews[slide]}×</span></li>))}</ul></div>}
      {Object.keys(s.links).length > 0 && <p className="mt-3 text-sm">Links clicados: {Object.entries(s.links).map(([h, n]) => `${h} (${n}×)`).join(", ")}</p>}
      {events.length > 0 && <div className="mt-4"><p className="text-sm font-semibold">Atividade recente</p>
        <ul className="mt-2 max-h-64 space-y-1 overflow-auto text-sm">{events.filter((e) => e.type !== "slide" || Number(e.data?.["seconds"]) >= 2).slice(0, 40).map((e, i) => (
          <li key={i} className="flex gap-3"><span className="shrink-0 text-xs text-muted-foreground">{when(e.created_at)}</span><span className={e.type === "join" ? "font-semibold text-primary" : ""}>{line(e)}</span></li>))}</ul></div>}
    </Card>
  );
}
