import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/kit";
import { SPECIAL_SLIDES, isSpecial } from "@/lib/sqv";
import { BarChart3, Clock, Eye, SkipForward, Video, ArrowUpDown } from "lucide-react";

interface SlideMetric {
  id: string;
  name: string;
  isSpecialSlide: boolean;
  uniqueLeads: number;
  totalViews: number;
  totalSeconds: number;
  avgSeconds: number;
  skips: number;
  skipRate: number;
  videos: number;
  reachRate: number;
}

/** Eventos acima disto são sessões esquecidas em segundo plano: descartam-se, não entram nas médias. */
const MAX_SLIDE_SECONDS = 600;
/** Abaixo deste nº de leads os números ainda são ruído. */
const MIN_SAMPLE = 10;

const dur = (s: number) => {
  const total = Math.round(s);
  return total >= 60 ? `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, "0")}s` : `${total}s`;
};

const secondsOf = (data: unknown): number => {
  const raw = Number((data as Record<string, unknown> | null)?.["seconds"]);
  return Number.isFinite(raw) ? raw : 0;
};

export function SlideAnalytics() {
  const [sortField, setSortField] = useState<"avgSeconds" | "reachRate" | "skips" | "totalSeconds">("avgSeconds");

  // 1. Obter os títulos amigáveis dos módulos
  const { data: titles = {} } = useQuery({
    queryKey: ["module-titles"],
    queryFn: async () =>
      Object.fromEntries(
        ((await supabase.from("modules").select("id,title")).data ?? []).map((m) => [m.id, m.title]),
      ) as Record<string, string>,
  });

  // 2. Obter os eventos de telemetria de todas as apresentações
  const { data: events = [], isLoading } = useQuery({
    queryKey: ["global-presentation-events"],
    queryFn: async () => {
      const { data } = await supabase
        .from("presentation_events")
        .select("lead_id,session_id,type,slide,data,created_at")
        .order("created_at", { ascending: false })
        .limit(5000);
      return data ?? [];
    },
  });

  const name = (s: string) => (isSpecial(s) ? SPECIAL_SLIDES[s] : (titles[s] ?? s));

  // 3. Agregar métricas por slide
  const totalOpenedLeads = new Set(events.filter((e) => e.lead_id).map((e) => e.lead_id)).size || 1;

  const metricsMap = new Map<
    string,
    {
      leads: Set<string>;
      views: number;
      totalSec: number;
      skips: number;
      videos: number;
    }
  >();

  for (const e of events) {
    if (!e.slide || e.slide === "") continue;

    if (!metricsMap.has(e.slide)) {
      metricsMap.set(e.slide, {
        leads: new Set(),
        views: 0,
        totalSec: 0,
        skips: 0,
        videos: 0,
      });
    }
    const item = metricsMap.get(e.slide)!;

    if (e.lead_id) item.leads.add(e.lead_id);

    if (e.type === "slide") {
      item.views += 1;
      const sec = secondsOf(e.data);
      // Só o tempo "slide" soma segundos; o evento "skip" repete-os e não conta aqui.
      if (sec > 0 && sec <= MAX_SLIDE_SECONDS) item.totalSec += sec;
    } else if (e.type === "skip") {
      item.skips += 1;
    } else if (e.type === "video") {
      item.videos += 1;
    }
  }

  const list: SlideMetric[] = Array.from(metricsMap.entries()).map(([slideId, data]) => {
    const leadsCount = data.leads.size;
    const avg = leadsCount > 0 ? data.totalSec / leadsCount : 0;
    const reach = (leadsCount / totalOpenedLeads) * 100;
    const skipRate = leadsCount > 0 ? (data.skips / leadsCount) * 100 : 0;

    return {
      id: slideId,
      name: name(slideId),
      isSpecialSlide: isSpecial(slideId),
      uniqueLeads: leadsCount,
      totalViews: data.views,
      totalSeconds: data.totalSec,
      avgSeconds: avg,
      skips: data.skips,
      skipRate,
      videos: data.videos,
      reachRate: Math.min(reach, 100),
    };
  });

  // Ordenação
  const sorted = [...list].sort((a, b) => b[sortField] - a[sortField]);
  const maxAvgSec = Math.max(...sorted.map((s) => s.avgSeconds), 1);

  if (isLoading) {
    return (
      <Card className="mt-8 p-6 text-center text-sm text-muted-foreground">
        A carregar estatísticas globais dos slides...
      </Card>
    );
  }

  const sortButton = (field: typeof sortField, label: string) => (
    <button
      type="button"
      onClick={() => setSortField(field)}
      aria-pressed={sortField === field}
      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
        sortField === field ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"
      }`}
    >
      {label}
    </button>
  );

  return (
    <Card className="mt-8 p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            <h2 className="font-display text-xl font-bold">Estatísticas Globais Slide a Slide</h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Desempenho agregado com base em {totalOpenedLeads} leads que abriram as propostas.
            {totalOpenedLeads < MIN_SAMPLE && " Amostra ainda pequena: não tires conclusões fortes."}
          </p>
        </div>

        {/* Filtros de Ordenação */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground flex items-center gap-1 mr-1">
            <ArrowUpDown className="h-3.5 w-3.5" /> Ordenar:
          </span>
          {sortButton("avgSeconds", "Tempo Médio")}
          {sortButton("reachRate", "Mais Vistos (% Alcance)")}
          {sortButton("skips", "Mais Saltados")}
          {sortButton("totalSeconds", "Tempo Total")}
        </div>
      </div>

      {sorted.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">Ainda não há eventos de navegação registados.</p>
      )}

      <div className="mt-4 divide-y divide-border">
        {sorted.map((item, index) => {
          const pctWidth = Math.min((item.avgSeconds / maxAvgSec) * 100, 100);
          const isHighSkip = item.skips > 0 && item.skipRate >= 15;
          const isDecision = ["plano", "calculadora", "lucro", "numeros", "estrategia"].includes(item.id);

          return (
            <div key={item.id} className="py-3.5 first:pt-2 last:pb-0">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-bold text-muted-foreground w-6 shrink-0">#{index + 1}</span>
                  <span className="font-semibold text-sm truncate text-foreground" title={item.name}>
                    {item.name}
                  </span>
                  {isDecision && (
                    <span className="shrink-0 rounded-full bg-primary/10 border border-primary/20 px-2 py-0.5 text-[10px] font-semibold text-primary">
                      Decisão
                    </span>
                  )}
                  {isHighSkip && (
                    <span className="shrink-0 rounded-full bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-500 flex items-center gap-1">
                      <SkipForward className="h-2.5 w-2.5" /> Fuga
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs shrink-0 pl-8 sm:pl-0 mt-1 sm:mt-0">
                  <span
                    className="flex items-center gap-1 text-foreground font-semibold"
                    title="Tempo médio que cada lead passou neste slide"
                  >
                    <Clock className="h-3.5 w-3.5 text-primary" />
                    {dur(item.avgSeconds)} <span className="text-muted-foreground font-normal">médio</span>
                  </span>

                  <span
                    className="flex items-center gap-1 text-muted-foreground"
                    title="Total de leads únicas que viram este slide"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {item.uniqueLeads} leads ({Math.round(item.reachRate)}%)
                  </span>

                  {item.skips > 0 && (
                    <span
                      className="flex items-center gap-1 text-amber-500 font-medium"
                      title="Quantas vezes carregaram em 'Saltar este tema'"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      {item.skips} {item.skips === 1 ? "salto" : "saltos"} ({Math.round(item.skipRate)}%)
                    </span>
                  )}

                  {item.videos > 0 && (
                    <span
                      className="flex items-center gap-1 text-emerald-500 font-medium"
                      title="Vídeos reproduzidos neste slide"
                    >
                      <Video className="h-3.5 w-3.5" />
                      {item.videos} vídeos
                    </span>
                  )}
                </div>
              </div>

              {/* Barra de Retenção Visual */}
              <div className="mt-2 pl-8">
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isDecision ? "bg-primary" : isHighSkip ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${pctWidth}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
