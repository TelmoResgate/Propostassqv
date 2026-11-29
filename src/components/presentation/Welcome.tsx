import { useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { locationLabels, RES_KEY, RES_LOCS, type Recommendation } from "@/lib/journey";
import type { Answers, BusinessStructure, StructureNif } from "@/lib/discovery";
import { eur } from "@/lib/sqv";

export type LeadInfo = { services?: string[]; channels?: string[]; avg_orders?: number | null; avg_ticket?: number | null; num_locations?: number | null; location?: string | null };

function Brand({ restaurant, logo }: { restaurant: string | null; logo: string | null }) {
  return (
    <div className="text-center">
      {logo ? <img src={logo} alt={restaurant ?? "Logótipo"} className="mx-auto h-28 max-w-[260px] rounded-2xl object-contain" />
        : <p className="font-display text-3xl font-bold">sqv<span className="text-primary">.</span></p>}
      <p className="mt-6 text-sm uppercase tracking-widest text-muted-foreground">Apresentação estratégica SQV preparada para</p>
      <h1 className="mt-2 break-words font-display text-4xl font-bold">{restaurant || "o seu restaurante"}</h1>
    </div>
  );
}

function Stepper({ value, onChange, min = 1 }: { value: number; onChange: (n: number) => void; min?: number }) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon" aria-label="Menos" onClick={() => onChange(Math.max(min, value - 1))}><Minus /></Button>
      <span className="w-8 text-center font-display text-xl font-bold">{value}</span>
      <Button variant="outline" size="icon" aria-label="Mais" onClick={() => onChange(Math.min(50, value + 1))}><Plus /></Button>
    </div>
  );
}

const defaultNifs = (s: BusinessStructure, fallback: number): StructureNif[] =>
  s.nifs?.length ? s.nifs : [{ name: "NIF 1", locations: Math.max(1, fallback) }];

/** Opening screen of the shared link: cold discovery or follow-up confirmation. */
export function Welcome({ mode, restaurant, logo, info, structure, onDone }: {
  mode: "cold" | "seguimento"; restaurant: string | null; logo: string | null; info: LeadInfo; structure: BusinessStructure;
  onDone: (structure: BusinessStructure | null, answers: Answers) => void;
}) {
  const [step, setStep] = useState<"confirm" | "count" | "nifs">(mode === "seguimento" ? "confirm" : "count");
  const [nifs, setNifs] = useState<StructureNif[]>(defaultNifs(structure, info.num_locations ?? 1));
  const [orders, setOrders] = useState<string>(info.avg_orders ? String(info.avg_orders) : "");
  const [ticket, setTicket] = useState<string>(info.avg_ticket ? String(info.avg_ticket) : "");
  const total = nifs.reduce((a, n) => a + n.locations, 0);
  const finish = (s: BusinessStructure) => {
    const answers: Answers = {};
    if (Number(orders) > 0) answers["comissoes.pedidos"] = Number(orders);
    if (Number(ticket) > 0) answers["estatisticas.ticket"] = Number(ticket);
    answers["multi.localizacoes"] = s.nifs!.reduce((a, n) => a + n.locations, 0);
    onDone(s, answers);
  };
  const channels = [...(info.services ?? []), ...(info.channels ?? [])].filter(Boolean);

  return (
    <div className="grid min-h-screen place-items-center bg-[image:var(--gradient-stage)] px-5 py-10">
      <div className="w-full max-w-xl space-y-8">
        <Brand restaurant={restaurant} logo={logo} />
        <div className="rounded-3xl border border-border bg-card/80 p-6">
          {step === "confirm" && <>
            <p className="font-display text-xl font-bold">Confirme os dados da nossa reunião</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Estrutura</dt><dd className="text-right">{total} {total === 1 ? "restaurante" : "restaurantes"} · {nifs.length} {nifs.length === 1 ? "NIF" : "NIFs"}{info.location ? ` (${info.location})` : ""}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Canais ativos</dt><dd className="text-right">{channels.join(" + ") || "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Volume de referência</dt><dd className="text-right">{info.avg_orders ? `${Number(info.avg_orders).toLocaleString("pt-PT")} pedidos/mês` : "—"}{info.avg_ticket ? ` · Ticket médio ${eur(Number(info.avg_ticket))}` : ""}</dd></div>
            </dl>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={() => onDone(null, {})}><Check /> Está tudo correto → Ver proposta</Button>
              <Button variant="outline" onClick={() => setStep("nifs")}>Ajustar dados</Button>
            </div>
          </>}
          {step === "count" && <>
            <p className="font-display text-xl font-bold">Vamos configurar a apresentação à medida do seu negócio</p>
            <p className="mt-4 text-sm text-muted-foreground">Quantos restaurantes / marcas virtuais tem?</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button onClick={() => finish({ kind: "single", nifs: [{ name: "NIF 1", locations: 1 }] })}>Só 1</Button>
              <Button variant="outline" onClick={() => { if (total < 2) setNifs([{ name: "NIF 1", locations: 2 }]); setStep("nifs"); }}>2 ou mais</Button>
              <Button variant="ghost" onClick={() => onDone(null, {})}>Saltar</Button>
            </div>
          </>}
          {step === "nifs" && <>
            <p className="font-display text-xl font-bold">Como está organizado o seu negócio?</p>
            <p className="mt-1 text-sm text-muted-foreground">Indique quantos restaurantes / marcas virtuais tem em cada NIF (empresa).</p>
            <div className="mt-4 space-y-3">
              {nifs.map((n, i) => (
                <div key={i} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/50 p-3">
                  <input aria-label={`Nome do NIF ${i + 1}`} className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm" value={n.name}
                    onChange={(e) => setNifs(nifs.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                  <Stepper value={n.locations} onChange={(v) => setNifs(nifs.map((x, j) => j === i ? { ...x, locations: v } : x))} />
                  {nifs.length > 1 && <Button variant="ghost" size="sm" onClick={() => setNifs(nifs.filter((_, j) => j !== i))}>Remover</Button>}
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setNifs([...nifs, { name: `NIF ${nifs.length + 1}`, locations: 1 }])}><Plus /> Adicionar NIF</Button>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <label>Pedidos/mês (opcional)<input type="number" min={0} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" value={orders} onChange={(e) => setOrders(e.target.value)} /></label>
              <label>Ticket médio € (opcional)<input type="number" min={0} step="0.1" className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" value={ticket} onChange={(e) => setTicket(e.target.value)} /></label>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button onClick={() => finish({ kind: total > 1 ? "group" : "single", nifs })}>Continuar → Ver proposta</Button>
              <Button variant="ghost" onClick={() => onDone(null, {})}>Saltar</Button>
            </div>
          </>}
        </div>
      </div>
    </div>
  );
}

/** Question shown before the Reservas slide (cold mode). */
export function ReservasGate({ structure, onAnswer }: { structure: BusinessStructure; onAnswer: (a: Answers) => void }) {
  const all = locationLabels(structure);
  const [step, setStep] = useState<"q" | "lojas" | "site">("q");
  const [picked, setPicked] = useState<string[]>(all);
  const toggle = (l: string) => setPicked(picked.includes(l) ? picked.filter((x) => x !== l) : [...picked, l]);
  return (
    <div className="mx-auto max-w-xl rounded-3xl border border-border bg-card/80 p-6">
      <p className="text-xs uppercase tracking-widest text-primary">Reservas</p>
      {step === "q" && <>
        <p className="mt-2 font-display text-2xl font-bold">{all.length > 1 ? "Os seus restaurantes aceitam reservas?" : "O seu restaurante aceita reservas?"}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button onClick={() => all.length > 1 ? setStep("lojas") : onAnswer({ [RES_KEY]: "sim", [RES_LOCS]: all })}>Sim</Button>
          <Button variant="outline" onClick={() => setStep("site")}>Não</Button>
          <Button variant="ghost" onClick={() => onAnswer({ [RES_KEY]: "saltar" })}>Saltar questão</Button>
        </div>
      </>}
      {step === "lojas" && <>
        <p className="mt-2 font-display text-2xl font-bold">Em que lojas?</p>
        <Button variant="link" className="px-0" onClick={() => setPicked(picked.length === all.length ? [] : all)}>{picked.length === all.length ? "Limpar seleção" : "Selecionar todos"}</Button>
        <div className="mt-2 space-y-2">{all.map((l) => (
          <label key={l} className="flex items-center gap-3 rounded-xl bg-muted/50 p-3 text-sm"><input type="checkbox" checked={picked.includes(l)} onChange={() => toggle(l)} /> {l}</label>
        ))}</div>
        <Button className="mt-5" disabled={!picked.length} onClick={() => onAnswer({ [RES_KEY]: "sim", [RES_LOCS]: picked })}>Continuar</Button>
      </>}
      {step === "site" && <>
        <p className="mt-2 font-display text-2xl font-bold">Quer dar a possibilidade de reservar no site?</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button onClick={() => onAnswer({ [RES_KEY]: "site" })}>Sim, quero</Button>
          <Button variant="outline" onClick={() => onAnswer({ [RES_KEY]: "nao" })}>Não</Button>
        </div>
      </>}
    </div>
  );
}

export function RecommendationBanner({ rec, plans }: { rec: Recommendation; plans: { id: string; name: string; monthly: number | null }[] }) {
  if (rec.kind === "none") return null;
  const price = (id: string) => { const p = plans.find((x) => x.id === id); return p?.monthly != null ? `${eur(p.monthly)}/mês` : ""; };
  return (
    <div className="mb-6 rounded-2xl border border-primary/40 bg-primary/10 p-5 text-sm">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">Com base nas suas respostas</p>
      {rec.kind === "compare" ? <>
        <p className="mt-2 font-semibold">Compare os planos disponíveis:</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">{plans.map((p) => <div key={p.id} className="rounded-xl bg-card p-3"><p className="font-display font-bold">{p.id} · {p.name}</p><p className="text-muted-foreground">{price(p.id)}</p></div>)}</div>
      </> : rec.kind === "mixed" ? <>
        <p className="mt-2 font-semibold">Composição recomendada: S3 + S2</p>
        <p className="mt-1">S3 (com reservas) {price("S3")}: {rec.s3.join(", ")}</p>
        <p>S2 (sem reservas) {price("S2")}: {rec.s2.join(", ")}</p>
      </> : <p className="mt-2 font-semibold">Plano sugerido: {rec.kind} {price(rec.kind)}{rec.locations > 1 ? ` para as ${rec.locations} localizações` : ""}</p>}
    </div>
  );
}
