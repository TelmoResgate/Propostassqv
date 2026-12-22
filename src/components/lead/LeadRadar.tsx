import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/kit";
import { summarize, type PresentationEvent } from "@/lib/telemetry";
import { SPECIAL_SLIDES, isSpecial } from "@/lib/sqv";
import { Sparkles, Flame, SkipForward, Clock, Eye, Video, ExternalLink, CheckCircle2 } from "lucide-react";

const HEAT = {
  quente: { label: "Muito quente · pronta a fechar", cls: "bg-destructive/15 text-destructive border-destructive/30" },
  interessada: { label: "Interessada", cls: "bg-warning/20 text-foreground border-warning/30" },
  fria: { label: "Fria · pouco envolvimento", cls: "bg-muted text-muted-foreground border-border" },
} as const;

const dur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s` : `${s}s`);
const when = (iso: string) =>
  new Date(iso).toLocaleString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

function timeAgo(date: Date) {
  const diffMins = Math.round((Date.now() - date.getTime()) / 60000);
  if (diffMins < 1) return "agora mesmo";
  if (diffMins < 60) return `há ${diffMins} min`;
  const hours = Math.floor(diffMins / 60);
  return `há ${hours}h`;
}

export function LeadRadar({
  leadId,
  meetingId,
  deckSize = 0,
}: {
  leadId?: string;
  meetingId?: string;
  deckSize?: number;
}) {
  const { data: events = [] } = useQuery({
    queryKey: ["presentation-events", leadId, meetingId],
    refetchInterval: 15000,
    queryFn: async () => {
      let q = supabase
        .from("presentation_events")
        .select("session_id,type,slide,data,created_at")
        .order("created_at", { ascending: false })
        .limit(1000);
      q = meetingId ? q.eq("meeting_id", meetingId) : q.eq("lead_id", leadId!);
      return ((await q).data ?? []) as PresentationEvent[];
    },
  });

  const { data: titles = {} } = useQuery({
    queryKey: ["module-titles"],
    queryFn: async () =>
      Object.fromEntries(
        ((await supabase.from("modules").select("id,title")).data ?? []).map((m) => [m.id, m.title]),
      ) as Record<string, string>,
  });

  const name = (s: string) => (isSpecial(s) ? SPECIAL_SLIDES[s] : (titles[s] ?? s));
  const s = summarize(events, deckSize);
  const heat = events.length ? HEAT[s.heat] : HEAT.fria;

  // Identificação de módulos saltados (e quanto tempo olhou antes de saltar)
  const skippedMap = events
    .filter((e) => e.type === "skip" && e.slide)
    .reduce<Record<string, number>>((acc, e) => {
      acc[e.slide!] = Number(e.data?.["seconds"]) || 0;
      return acc;
    }, {});

  // Selo de reabertura recente (< 2 horas)
  const lastDate = s.lastAt ? new Date(s.lastAt) : null;
  const isRecent = lastDate ? Date.now() - lastDate.getTime() < 2 * 3600 * 1000 : false;

  // Gancho de chamada determinístico (sem IA) com limiar de 20s
  const qualifiedSlides = s.top.filter(([slide, sec]) => sec >= 20 && slide !== "fim");
  const callHook = (() => {
    if (qualifiedSlides.length === 0) return null;
    const [first, second] = qualifiedSlides;
    const skippedKeys = Object.keys(skippedMap);

    let tip = `A lead focou-se em "${name(first[0])}" (${dur(first[1])})`;
    if (second) {
      tip += ` e em "${name(second[0])}" (${dur(second[1])})`;
    }
    tip += `. Começa o contacto abordando ${second ? "estas duas áreas" : "esta necessidade"}.`;

    if (skippedKeys.length > 0) {
      const skipLabels = skippedKeys.map((k) => `"${name(k)}"`).join(", ");
      tip += ` Nota: saltou ${skipLabels} — evita focar a conversa aí.`;
    }
    return tip;
  })();

  const maxSec = s.top[0]?.[1] || 1;

  const line = (e: PresentationEvent) => {
    switch (e.type) {
      case "open":
        return `Abriu a proposta (${String(e.data?.["device"] ?? "dispositivo")})`;
      case "slide":
        return `Leu "${name(e.slide ?? "")}" durante ${dur(Number(e.data?.["seconds"]) || 0)}`;
      case "skip":
        return `Saltou "${name(e.slide ?? "")}" após ${dur(Number(e.data?.["seconds"]) || 0)}`;
      case "video":
        return `Viu um vídeo em "${name(e.slide ?? "")}"`;
      case "link":
        return `Clicou no link ${String(e.data?.["host"] ?? "")}`;
      case "join":
        return "Clicou em ADERIR / ACEITAR PROPOSTA";
      case "reactivate":
        return "Reativou a proposta por mais 7 dias";
      default:
        return e.type;
    }
  };

  return (
    <Card>
      {/* Cabeçalho do Raio-X */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <Eye className="h-5 w-5 text-primary" />
          <h2 className="font-display text-lg font-bold">Raio-X da Proposta</h2>
        </div>
        <div className="flex items-center gap-2">
          {isRecent && lastDate && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 animate-pulse">
              <Flame className="h-3.5 w-3.5" />
              Esteve a ver {timeAgo(lastDate)}
            </span>
          )}
          <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${heat.cls}`}>
            {events.length ? heat.label : "Ainda não abriu o link"}
          </span>
        </div>
      </div>

      {/* Dica do Gancho de Chamada (Sem IA, apenas com sinal real) */}
      {callHook && (
        <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3.5">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">Gancho de Chamada</p>
              <p className="mt-0.5 text-sm leading-relaxed text-foreground font-medium">{callHook}</p>
            </div>
          </div>
        </div>
      )}

      {/* Métricas rápidas */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Aberturas", s.opens, Eye],
          ["Slides vistos", deckSize ? `${s.seen}/${deckSize}` : s.seen, CheckCircle2],
          ["Tempo total", dur(s.totalSeconds), Clock],
          ["Vídeos", s.videos, Video],
          ["Cliques Aderir", s.joins, ExternalLink],
        ].map(([l, v, Icon]) => {
          const ItemIcon = Icon as typeof Eye;
          return (
            <div key={l as string} className="rounded-xl border border-border bg-card/40 p-3">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <ItemIcon className="h-3.5 w-3.5" />
                <span>{l as string}</span>
              </div>
              <p className="mt-1 font-display text-xl font-bold">{v as string}</p>
            </div>
          );
        })}
      </div>

      {/* Mapa Visual de Atenção por Módulo */}
      {s.top.length > 0 && (
        <div className="mt-5">
          <p className="text-sm font-semibold">Onde a lead passou tempo</p>
          <div className="mt-2.5 space-y-2">
            {s.top.slice(0, 7).map(([slide, sec]) => {
              const wasSkipped = slide in skippedMap;
              const pct = Math.max(8, Math.round((sec / maxSec) * 100));
              return (
                <div key={slide} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">{name(slide)}</span>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      {wasSkipped && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                          <SkipForward className="h-3 w-3" /> saltou
                        </span>
                      )}
                      <span>
                        {dur(sec)} · {s.slideViews[slide]}×
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full transition-all ${
                        wasSkipped ? "bg-amber-500/60" : sec >= 20 ? "bg-primary" : "bg-primary/40"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Histórico recente de eventos */}
      {events.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <p className="text-sm font-semibold">Últimas interações</p>
          <ul className="mt-2 max-h-52 space-y-1.5 overflow-auto text-xs">
            {events
              .filter((e) => e.type !== "slide" || Number(e.data?.["seconds"]) >= 2)
              .slice(0, 30)
              .map((e, i) => (
                <li key={i} className="flex items-center gap-2.5">
                  <span className="shrink-0 text-muted-foreground font-mono">{when(e.created_at)}</span>
                  <span
                    className={
                      e.type === "join"
                        ? "font-bold text-primary"
                        : e.type === "skip"
                          ? "font-medium text-amber-600 dark:text-amber-400"
                          : e.type === "open"
                            ? "font-medium text-foreground"
                            : "text-muted-foreground"
                    }
                  >
                    {line(e)}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
