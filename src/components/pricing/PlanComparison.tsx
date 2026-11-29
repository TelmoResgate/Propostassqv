import { useState, type ReactNode } from "react";
import { Check, Camera, Layers, QrCode, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { billingPrice, eur, publicConditions, type BillingPeriod } from "@/lib/sqv";
import { cn } from "@/lib/utils";

export type PricingPlan = {
  id: string; name: string; setup_fee: number | null; monthly: number | null;
  quarterly: number | null; quarterly_note: string | null;
  features: string[]; conditions: string | null;
};
export type PricingExtra = { id: string; name: string; price: number | null; unit: string | null; description: string | null };

export function PlanComparison({ plans, recommendedId, action, conditions, selectedId, onSelect }: {
  plans: PricingPlan[];
  recommendedId?: string | null;
  /** With onSelect the cards become a single choice; the recommended mark stays where it is. */
  selectedId?: string | null;
  onSelect?: ((plan: PricingPlan) => void) | undefined;
  action?: ((plan: PricingPlan) => ReactNode) | null;
  conditions?: string | null;
}) {
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  return <section className="@container min-w-0" aria-label="Comparação de planos">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">Valores sem IVA · adesão única por empresa</p>
      <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1" role="group" aria-label="Periodicidade dos preços">
        <Button size="sm" variant={period === "monthly" ? "default" : "ghost"} aria-pressed={period === "monthly"} onClick={() => setPeriod("monthly")}>Mensal</Button>
        <Button size="sm" variant={period === "quarterly" ? "default" : "ghost"} aria-pressed={period === "quarterly"} onClick={() => setPeriod("quarterly")}>Trimestral</Button>
      </div>
    </div>
    {!plans.length && <p className="py-8 text-muted-foreground">Ainda não existem planos validados.</p>}
    <div className="grid items-stretch gap-4 @2xl:grid-cols-3">
      {plans.map((plan) => {
        const recommended = plan.id === recommendedId;
        const selected = plan.id === selectedId;
        const highlighted = selectedId != null ? selected : recommended;
        return <article key={plan.id} aria-label={`Plano ${plan.id}`} onClick={onSelect && !selected ? () => onSelect(plan) : undefined}
          className={cn("flex min-w-0 flex-col rounded-lg border bg-card p-5 transition-colors", highlighted ? "border-primary ring-1 ring-primary" : "border-border", onSelect && !selected && "cursor-pointer hover:border-primary/60")}>
          <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
            <span className="font-display text-sm font-bold text-primary">{plan.id}</span>
            {recommended && <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary"><Sparkles className="h-3 w-3" /> Recomendado</span>}
          </div>
          <h3 className="mt-3 min-h-14 break-words font-display text-lg font-semibold leading-snug">{plan.name}</h3>
          <div className="mt-5 min-h-24 border-b border-border pb-5">
            <p className="flex flex-wrap items-baseline gap-x-2"><span className="font-display text-3xl font-bold tabular-nums">{eur(billingPrice(plan, period))}</span><span className="text-sm text-muted-foreground">{period === "monthly" ? "/mês" : "/trimestre"}</span></p>
            {period === "quarterly" && plan.quarterly_note && <p className="mt-2 text-sm font-semibold text-primary">{plan.quarterly_note}</p>}
            <p className="mt-2 text-xs text-muted-foreground">Adesão: <span className="font-semibold text-foreground">{eur(plan.setup_fee)}</span></p>
          </div>
          <ul className="mt-5 flex-1 space-y-3 text-sm">
            {plan.features.map(publicConditions).filter(Boolean).map((feature, i) => <li key={`${i}-${feature}`} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 break-words">{feature}</span></li>)}
          </ul>
          {publicConditions(plan.conditions) && <p className="mt-5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">{publicConditions(plan.conditions)}</p>}
          {action && <div className="mt-5">{action(plan)}</div>}
          {onSelect ? <Button className="mt-5 w-full" variant={selected ? "default" : "outline"} aria-pressed={selected}>{selected ? <><Check /> Selecionado</> : `Escolher ${plan.id}`}</Button>
            : selected && <p className="mt-5 flex items-center gap-1 text-sm font-semibold text-primary"><Check className="h-4 w-4" /> Selecionado</p>}
        </article>;
      })}
    </div>
    {publicConditions(conditions) && <p className="mt-5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">{publicConditions(conditions)}</p>}
  </section>;
}

export function ExtraCatalog({ extras, action }: { extras: PricingExtra[]; action?: ((extra: PricingExtra) => ReactNode) | null }) {
  return <div className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
    {extras.map((extra) => {
      const Icon = extra.id === "fotos" ? Camera : extra.id === "multi" ? Layers : QrCode;
      return <article key={extra.id} className="flex min-w-0 items-start gap-3 border-b border-border py-5">
        <Icon className="mt-1 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-semibold">{extra.name}</h3>
          <p className="mt-1 flex flex-wrap items-baseline gap-1 text-primary"><span className="font-display text-xl font-semibold">{eur(extra.price)}</span><span className="text-xs">{extra.unit?.replace(/^€\s*/, "")}</span></p>
          {extra.description && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{extra.description}</p>}
        </div>
        {action?.(extra)}
      </article>;
    })}
  </div>;
}