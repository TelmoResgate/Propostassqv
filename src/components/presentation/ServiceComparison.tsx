import { compareServiceCost, eur, type Calc } from "@/lib/sqv";
import type { Answers } from "@/lib/discovery";
import type { DeckPlan, DeckExtra } from "./Slide";

/** Always states how the indicated amount was read: per physical restaurant or whole business. */
function currentCost(c: NonNullable<ReturnType<typeof compareServiceCost>>, topic: "reservas" | "mesa") {
  if (c.basis === "total_negocio") {
    const average = c.count > 1 ? ` · cerca de ${eur(c.perRestaurant)} por restaurante` : "";
    if (topic === "reservas" && /^the\s*fork$/i.test(c.service)) return `${eur(c.current)}/mês ao TheFork (total do negócio, comissões incluídas${average})`;
    return `${eur(c.current)}/mês (${c.service ? `${c.service} · ` : ""}total do negócio${average})`;
  }
  const service = c.service ? ` (${c.service})` : "";
  return c.count > 1 ? `${eur(c.indicated)} × ${c.count} restaurantes = ${eur(c.current)}/mês${service}` : `${eur(c.current)}/mês${service}`;
}

export function ServiceComparison({ answers, calc, plan, extras, plans }: { answers: Answers; calc: Calc; plan: DeckPlan; extras: DeckExtra[]; plans: DeckPlan[] }) {
  const comparisons = (["reservas", "mesa"] as const).flatMap((topic) => {
    const result = compareServiceCost(topic, answers, calc, plan, extras, plans);
    return result?.visible ? [{ topic, ...result }] : [];
  });
  if (!comparisons.length) return null;
  return <section className="space-y-4 border-t border-border pt-6" aria-label="Comparação dos serviços atuais"><h3 className="font-display text-xl font-bold">Reservas e QR Code · comparação mensal</h3>
    {comparisons.map((c) => <div key={c.topic} className="border-l-2 border-primary pl-4 text-sm">
      <p><b>{c.topic === "reservas" ? "Reservas" : "QR Code"}:</b> paga hoje {currentCost(c, c.topic)} → com a SQV {eur(c.monthly)}/mês · <span className={c.difference >= 0 ? "font-semibold text-success" : "font-semibold text-destructive"}>{c.difference >= 0 ? `poupança ${eur(c.difference)}/mês` : `acréscimo ${eur(-c.difference)}/mês`}</span></p>
      {c.bundledWebsite && <p className="mt-1 text-xs text-muted-foreground">Inclui Website + Reservas do S1; não é um preço autónomo de reservas.</p>}
    </div>)}<p className="text-xs text-muted-foreground">Valores sem IVA. As reservas incluem a componente do plano e os acréscimos por restaurante físico; marcas virtuais não contam.</p>
  </section>;
}
