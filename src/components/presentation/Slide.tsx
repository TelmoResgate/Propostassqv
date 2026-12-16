import { Fragment, useId, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  PlayCircle,
  Sparkles,
  TrendingDown,
  XCircle,
  CheckCircle2,
} from "lucide-react";
import { compositionLabel, eur, physicalLabel, normalizeCalc, type Calc, type BusinessStructure } from "@/lib/sqv";
import type { Answers } from "@/lib/journey";
import { CurrentServices } from "./ServiceQuestions";
import { LeadNumbersScreen } from "./LeadNumbers";
import { ServiceComparison } from "./ServiceComparison";
import { BudgetActions } from "./BudgetActions";
import { Button } from "@/components/ui/button";
import type { Media } from "@/lib/queries";
import { ExtraCatalog, PlanComparison, type PricingPlan } from "@/components/pricing/PlanComparison";

export type StatItem = {
  value: string;
  label: string;
  source?: string | null;
};

export type DeckModule = {
  id: string;
  kicker: string | null;
  title: string;
  description: string | null;
  benefits: string[];
  media: unknown;
  links: unknown;
  layout?: "lista" | "jornada" | "numero" | "dor_solucao" | null;
  highlight?: string | null;
  stats?: StatItem[] | null;
  dor?: string | null;
  solucao?: string | null;
  show_without_vat?: boolean | null;
};

// ... (manter restantes tipos DeckPlan, DeckExtra, DeckData inalterados)

/** Capitaliza a primeira letra caso resulte em "o seu restaurante..." e omite itens com tags em falta */
export function interpolateText(raw: string | null | undefined, restaurantName: string): string | null {
  if (!raw) return null;
  if (raw.includes("[restaurante]")) {
    if (!restaurantName || !restaurantName.trim()) return null;
    raw = raw.replace(/\[restaurante\]/g, restaurantName.trim());
  }
  // Se começar por "o seu restaurante", colocar "O" em maiúscula
  if (/^o seu restaurante\b/i.test(raw)) {
    raw = raw.charAt(0).toUpperCase() + raw.slice(1);
  }
  return raw;
}

export function ModuleSlide({
  m,
  name,
  demoUrl,
  data,
  children,
}: {
  m?: DeckModule | undefined;
  name: string;
  demoUrl: string | null;
  data?: DeckData | undefined;
  children?: React.ReactNode;
}) {
  if (!m) return <p className="text-muted-foreground">Módulo indisponível.</p>;

  const layout = m.layout || "lista";
  const media = asMedia(m.media);
  const links = asMedia(m.links);
  const visual = media.find((x) => x.type !== "link");

  const title = interpolateText(m.title, name) || m.title;
  const description = interpolateText(m.description, name);
  const highlight = interpolateText(m.highlight, name);

  // 1. LAYOUT LISTA (PRESERVAÇÃO INTEGRAL DO MARKUP ORIGINAL)
  if (layout === "lista") {
    return (
      <div className="flex h-full flex-col gap-8">
        <div className="grid flex-1 items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <Kicker>{m.kicker}</Kicker>
            <h2 className="mt-3 font-display text-4xl font-bold leading-tight tracking-tight md:text-5xl">{title}</h2>
            {description && <p className="mt-4 max-w-xl text-lg text-muted-foreground">{description}</p>}

            {highlight && (
              <div className="mt-5 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm font-medium text-foreground">
                <span className="mr-2 inline-block rounded-md bg-primary/20 px-2 py-0.5 text-xs font-semibold text-primary">
                  Destaque
                </span>
                {highlight}
              </div>
            )}

            <ul className="mt-8 space-y-3">
              {m.benefits
                .map((b) => interpolateText(b, name))
                .filter((b): b is string => !!b)
                .map((b) => {
                  const parts = b.split(" | ");
                  return (
                    <li key={b} className="flex gap-3 text-lg">
                      <Check className="mt-1 h-5 w-5 shrink-0 text-primary" />
                      <span>
                        {parts.length > 1 ? (
                          <>
                            <strong className="font-semibold text-foreground">{parts[0]}</strong> —{" "}
                            {parts.slice(1).join(" | ")}
                          </>
                        ) : (
                          b
                        )}
                      </span>
                    </li>
                  );
                })}
            </ul>

            <div className="mt-8 flex flex-wrap gap-3">
              {links.map((l) => (
                <a
                  key={l.url}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium hover:border-primary"
                >
                  {l.caption || "Abrir ligação"} <ArrowUpRight className="h-4 w-4" />
                </a>
              ))}
              {demoUrl && (
                <a
                  href={demoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-primary/15 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/25"
                >
                  <PlayCircle className="h-4 w-4" /> Ver demonstração real
                </a>
              )}
            </div>
          </div>

          <div className="relative">
            {visual ? (
              <MediaView m={visual} />
            ) : (
              <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-border bg-[image:var(--gradient-panel)] p-8">
                <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />
                <Sparkles className="h-8 w-8 text-primary" />
                <p className="mt-6 font-display text-3xl font-bold leading-tight">{title}</p>
                <p className="mt-3 text-muted-foreground">Pensado para {name}.</p>
                <div className="absolute bottom-8 left-8 right-8 grid grid-cols-3 gap-3">
                  {m.benefits.slice(0, 3).map((b) => (
                    <div key={b} className="h-2 rounded-full bg-primary/40" />
                  ))}
                </div>
              </div>
            )}
            {media.filter((x) => x !== visual && x.type === "image").length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-3">
                {media
                  .filter((x) => x !== visual && x.type === "image")
                  .slice(0, 3)
                  .map((x) => (
                    <img
                      key={x.url}
                      src={x.url}
                      alt={x.caption ?? ""}
                      className="aspect-video w-full rounded-xl border border-border object-cover"
                    />
                  ))}
              </div>
            )}
          </div>
        </div>
        {children}
      </div>
    );
  }

  // 2. LAYOUT JORNADA
  if (layout === "jornada") {
    const steps = m.benefits.map((b) => interpolateText(b, name)).filter((b): b is string => !!b);

    return (
      <div className="flex h-full flex-col justify-between gap-6">
        <div>
          <Kicker>{m.kicker}</Kicker>
          <h2 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight md:text-5xl">{title}</h2>
          {description && <p className="mt-3 max-w-2xl text-base text-muted-foreground md:text-lg">{description}</p>}
        </div>

        <div className="grid flex-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, idx) => {
            const parts = step.split(" | ");
            return (
              <div
                key={step}
                className="group relative flex flex-col justify-between rounded-2xl border border-border/80 bg-card/60 p-5 shadow-sm transition hover:border-primary/50 hover:bg-card"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 font-mono text-sm font-bold text-primary">
                      {idx + 1}
                    </span>
                    {idx < steps.length - 1 && (
                      <ChevronRight className="hidden h-4 w-4 text-muted-foreground/50 lg:block" />
                    )}
                  </div>
                  <div className="mt-4">
                    {parts.length > 1 ? (
                      <>
                        <p className="font-semibold text-foreground">{parts[0]}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{parts.slice(1).join(" | ")}</p>
                      </>
                    ) : (
                      <p className="text-sm font-medium leading-relaxed text-foreground">{step}</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {highlight && (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-center text-sm font-medium text-foreground">
            {highlight}
          </div>
        )}
        {children}
      </div>
    );
  }

  // 3. LAYOUT NÚMERO HERO
  if (layout === "numero") {
    // Determinar se o lead tem comissão própria
    const hasLeadCommission =
      data?.numbersOrigin === "lead" && typeof data?.calc?.lossCommission === "number" && data.calc.lossCommission > 0;

    const leadCommissionValue = `${data?.calc?.lossCommission ?? 30}%`;

    const stats = (Array.isArray(m.stats) ? m.stats : []).map((s, idx) => {
      // Primeiro cartão é a comissão da plataforma
      if (idx === 0 && hasLeadCommission) {
        return {
          value: leadCommissionValue,
          label: "a sua comissão nas plataformas",
          source: null,
        };
      }
      return s;
    });

    return (
      <div className="flex h-full flex-col justify-between gap-6">
        <div>
          <Kicker>{m.kicker}</Kicker>
          <h2 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight md:text-5xl">{title}</h2>
          {description && <p className="mt-3 max-w-2xl text-base text-muted-foreground md:text-lg">{description}</p>}
        </div>

        {highlight && (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-center text-sm font-medium text-foreground">
            {highlight}
          </div>
        )}

        <div className="grid flex-1 items-stretch gap-6 sm:grid-cols-2">
          {stats.map((st, i) => (
            <div
              key={st.value + i}
              className={`relative flex flex-col justify-between rounded-3xl border p-8 shadow-sm ${
                i === 0 ? "border-destructive/30 bg-destructive/5" : "border-primary/30 bg-primary/5"
              }`}
            >
              <div>
                <p className="font-mono text-5xl font-extrabold tracking-tight md:text-6xl text-foreground">
                  {st.value}
                </p>
                <p className="mt-3 text-base font-medium text-foreground/90">{st.label}</p>
              </div>
              {st.source && (
                <p className="mt-6 text-xs text-muted-foreground border-t border-border/40 pt-3">Fonte: {st.source}</p>
              )}
            </div>
          ))}
        </div>

        {m.show_without_vat && <p className="text-right text-xs text-muted-foreground">Valores sem IVA</p>}

        {children}
      </div>
    );
  }

  // 4. LAYOUT DOR VS SOLUÇÃO
  if (layout === "dor_solucao") {
    const dores = (m.dor ?? "")
      .split("\n")
      .map((l) => interpolateText(l.trim(), name))
      .filter((l): l is string => !!l);

    const solucoes = (m.solucao ?? "")
      .split("\n")
      .map((l) => interpolateText(l.trim(), name))
      .filter((l): l is string => !!l);

    return (
      <div className="flex h-full flex-col justify-between gap-6">
        <div>
          <Kicker>{m.kicker}</Kicker>
          <h2 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight md:text-5xl">{title}</h2>
          {description && <p className="mt-3 max-w-2xl text-base text-muted-foreground md:text-lg">{description}</p>}
        </div>

        {highlight && (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-center text-sm font-medium text-foreground">
            {highlight}
          </div>
        )}

        <div className="grid flex-1 items-stretch gap-6 sm:grid-cols-2">
          {/* Coluna Hoje */}
          <div className="rounded-3xl border border-destructive/20 bg-destructive/5 p-6 md:p-8">
            <div className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-destructive" />
              <h3 className="font-display text-xl font-bold text-destructive">Hoje</h3>
            </div>
            <ul className="mt-6 space-y-4">
              {dores.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-foreground md:text-base">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-destructive/60" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Coluna Com a SQV */}
          <div className="rounded-3xl border border-primary/20 bg-primary/5 p-6 md:p-8">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              <h3 className="font-display text-xl font-bold text-primary">Com a SQV</h3>
            </div>
            <ul className="mt-6 space-y-4">
              {solucoes.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-foreground md:text-base">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-primary" />
                  <span className="font-medium">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {children}
      </div>
    );
  }

  return null;
}
