import { useLayoutEffect, useState } from "react";
import { ArrowRight, Check, Eye, Heart, MessageCircle, ShieldCheck, Sparkles } from "lucide-react";
import { BusinessEditor } from "./BusinessEditor";
import { Button } from "@/components/ui/button";
import { BRANDS_KEY, type Recommendation } from "@/lib/journey";
import {
  nifComposition,
  SIMPLEST_STRUCTURE,
  type Answers,
  type BusinessStructure,
  type StructureNif,
} from "@/lib/discovery";
import { compositionLabel, eur, physicalLabel } from "@/lib/sqv";
import { CONTACT_NAME, CONTACT_ROLES, consultantWhatsAppUrl } from "@/lib/presentation-link";
import type { LeadResearch } from "@/lib/research";
import photo from "@/assets/telmo-resgate.jpg.asset.json";

export type LeadInfo = {
  services?: string[];
  channels?: string[];
  avg_orders?: number | null;
  avg_ticket?: number | null;
  num_locations?: number | null;
  location?: string | null;
  website?: string | null;
};

function Brand({ restaurant, logo }: { restaurant: string | null; logo: string | null }) {
  return (
    <div className="text-center">
      {logo ? (
        <img
          src={logo}
          alt={restaurant ?? "Logótipo"}
          className="mx-auto h-28 max-w-[260px] rounded-2xl object-contain"
        />
      ) : (
        <p className="font-display text-3xl font-bold">
          sqv<span className="text-primary">.</span>
        </p>
      )}
      <p className="mt-6 text-sm uppercase tracking-widest text-muted-foreground">
        Apresentação estratégica SQV preparada para
      </p>
      <h1 className="mt-2 break-words font-display text-4xl font-bold">{restaurant || "o seu restaurante"}</h1>
    </div>
  );
}

/** Personal cover of the shared link: the consultant greets the lead before any question is asked. */
export function Cover({
  restaurant,
  logo,
  mode,
  research,
  onStart,
  onOpenChat,
}: {
  restaurant: string | null;
  logo: string | null;
  mode: "cold" | "seguimento";
  research?: LeadResearch | null | undefined;
  onStart: () => void;
  onOpenChat?: (() => void) | undefined;
}) {
  const name = restaurant || "o seu restaurante";
  const hasResearch = Boolean(
    research?.photo_url || research?.liked || (research?.seen && research.seen.length > 0) || research?.opportunity,
  );

  return (
    <div className="grid min-h-screen place-items-center bg-[image:var(--gradient-stage)] px-5 py-8 sm:py-10">
      <div className="w-full max-w-3xl">
        <div className="flex items-center justify-between gap-4">
          <p className="font-display text-2xl font-bold">
            sqv<span className="text-primary">.</span>
          </p>
          {logo && (
            <img
              src={logo}
              alt={`Logótipo de ${name}`}
              className="h-12 max-w-[150px] rounded-xl object-contain sm:h-14"
            />
          )}
        </div>
        <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-primary sm:mt-8 sm:text-sm">
          Proposta preparada para
        </p>
        <h1 className="mt-2 break-words font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl md:text-6xl">
          {name}
        </h1>

        {/* Bloco A: Diagnóstico Visual e Pesquisa do Restaurante (se preenchido) */}
        {hasResearch && (
          <div className="mt-6 space-y-4 rounded-3xl border border-border bg-card/90 p-5 shadow-sm sm:p-6">
            {research?.photo_url && (
              <img
                src={research.photo_url}
                alt={`Restaurante ${name}`}
                className="max-h-48 w-full rounded-2xl object-cover shadow-inner sm:max-h-56"
              />
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {research?.liked && (
                <div className="rounded-2xl border border-border/60 bg-background/60 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                    <Heart className="h-3.5 w-3.5 fill-primary/20 text-primary" />O que gostámos
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-foreground">{research.liked}</p>
                </div>
              )}
              {research?.opportunity && (
                <div className="rounded-2xl border border-border/60 bg-background/60 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Oportunidade
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-foreground">{research.opportunity}</p>
                </div>
              )}
            </div>
            {research?.seen && research.seen.length > 0 && (
              <div className="rounded-2xl border border-border/60 bg-background/60 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <Eye className="h-3.5 w-3.5" />O que vimos no mercado
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {research.seen.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center rounded-full border border-border bg-muted/60 px-3 py-1 text-xs font-medium text-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Cartão do Consultor */}
        <div className="mt-6 grid gap-4 rounded-3xl border border-border bg-card/80 p-5 sm:mt-8 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-6 sm:p-7">
          <img
            src={photo.url}
            alt={CONTACT_NAME}
            width={120}
            height={120}
            fetchPriority="high"
            className="h-20 w-20 shrink-0 rounded-full object-cover object-top sm:h-28 sm:w-28"
          />
          <div className="min-w-0">
            <p className="font-display text-xl font-bold sm:text-2xl">Olá, sou o {CONTACT_NAME}.</p>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              {mode === "seguimento"
                ? `Obrigado pela nossa conversa. Reuni aqui o que falámos sobre ${name}, com os números e o plano que faz sentido para o seu negócio.`
                : `Estive a ver ${name} e preparei esta proposta a pensar no seu negócio. Em poucos minutos mostro-lhe quanto pode ganhar ao vender no seu próprio canal, com os seus números.`}
            </p>
            <p className="mt-4 font-semibold text-sm sm:text-base">{CONTACT_NAME}</p>
            {CONTACT_ROLES.map((role) => (
              <p key={role} className="text-xs text-muted-foreground sm:text-sm">
                {role}
              </p>
            ))}
          </div>
        </div>

        {onOpenChat && (
          <button
            type="button"
            onClick={onOpenChat}
            aria-label="Abrir a conversa com o Telmo"
            className="group mt-4 flex w-full items-center gap-3 rounded-2xl border border-success/50 bg-success/10 p-3.5 text-left transition hover:border-success hover:bg-success/15 sm:p-4"
          >
            <span className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-2 rounded-full border border-success/50 bg-background/60 px-2.5 py-0.5 text-xs font-semibold text-success">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
                </span>
                Online agora
              </span>
              <span className="mt-1.5 block text-sm font-semibold sm:text-base">
                Tens alguma dúvida sobre a proposta? Fala comigo aqui em direto.
              </span>
            </span>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-success text-background transition group-hover:scale-105 sm:h-11 sm:w-11">
              <MessageCircle aria-hidden="true" className="h-5 w-5" />
            </span>
          </button>
        )}

        <div className="mt-6 flex flex-wrap gap-3 sm:mt-8">
          <Button size="lg" onClick={onStart} className="w-full sm:w-auto">
            Ver a minha proposta <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          <Button size="lg" variant="outline" asChild className="w-full sm:w-auto">
            <a
              href={consultantWhatsAppUrl(`Olá Telmo, estou a ver a proposta de ${name}.`)}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle className="mr-2 h-4 w-4" /> Falar comigo no WhatsApp
            </a>
          </Button>
        </div>

        <p className="mt-6 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground/80 sm:mt-8">
          <ShieldCheck className="h-4 w-4 shrink-0 text-primary/70" />
          <span>
            A navegação neste documento é registada de forma confidencial pela SQV ao abrigo do RGPD para personalização
            da proposta.
          </span>
          <a
            href="https://sistemaquevende.pt/privacidade"
            target="_blank"
            rel="noreferrer"
            className="font-medium underline underline-offset-2 hover:text-foreground"
          >
            Política de Privacidade
          </a>
        </p>
      </div>
    </div>
  );
}

const defaultNifs = (s: BusinessStructure, fallback: number): StructureNif[] =>
  s.nifs?.length ? s.nifs : [{ name: "NIF 1", locations: Math.max(1, fallback) }];

/** Opening screen of the shared link: cold discovery or follow-up confirmation. */
export function Welcome({
  mode,
  restaurant,
  logo,
  info,
  structure,
  research,
  onDone,
  onDraft,
  onOpenChat,
  onCoverChange,
}: {
  mode: "cold" | "seguimento";
  restaurant: string | null;
  logo: string | null;
  info: LeadInfo;
  structure: BusinessStructure;
  research?: LeadResearch | null;
  onDone: (structure: BusinessStructure | null, answers: Answers) => void;
  onDraft?: (structure: BusinessStructure) => void;
  onOpenChat?: (() => void) | undefined;
  onCoverChange?: ((visible: boolean) => void) | undefined;
}) {
  const [step, setStep] = useState<"confirm" | "nifs">(
    structure.welcomeStep === "confirm" || (!structure.welcomeStep && mode === "seguimento") ? "confirm" : "nifs",
  );
  const [nifs, setNifs] = useState<StructureNif[]>(defaultNifs(structure, info.num_locations ?? 1));
  const [orders] = useState<string>(info.avg_orders ? String(info.avg_orders) : "");
  const [ticket] = useState<string>(info.avg_ticket ? String(info.avg_ticket) : "");
  const [cover, setCover] = useState(true);

  useLayoutEffect(() => {
    onCoverChange?.(cover);
    return () => onCoverChange?.(false);
  }, [cover]);

  const parts = nifs.map(nifComposition);
  const physical = parts.reduce((a, c) => a + c.physical, 0);
  const virtual = parts.reduce((a, c) => a + c.virtual, 0);
  const finish = (s: BusinessStructure) => {
    const answers: Answers = {};
    if (Number(orders) > 0) answers["comissoes.pedidos"] = Number(orders);
    if (Number(ticket) > 0) answers["estatisticas.ticket"] = Number(ticket);
    answers["multi.localizacoes"] = (s.nifs ?? []).reduce((a, n) => a + nifComposition(n).physical, 0);
    answers[BRANDS_KEY] = "sim";
    onDone(s, answers);
  };
  const channels = [...(info.services ?? []), ...(info.channels ?? [])].filter(Boolean);

  if (cover)
    return (
      <Cover
        restaurant={restaurant}
        logo={logo}
        mode={mode}
        research={research}
        onStart={() => setCover(false)}
        onOpenChat={onOpenChat}
      />
    );

  return (
    <div className="grid min-h-screen place-items-center bg-[image:var(--gradient-stage)] px-5 py-10">
      <div className="w-full max-w-xl space-y-8">
        <Brand restaurant={restaurant} logo={logo} />
        <div className="rounded-3xl border border-border bg-card/80 p-6">
          {step === "confirm" && (
            <>
              <p className="font-display text-xl font-bold">Confirme os dados da nossa reunião</p>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Estrutura</dt>
                  <dd className="text-right">
                    {compositionLabel(physical, virtual)} · {nifs.length} {nifs.length === 1 ? "NIF" : "NIFs"}
                    {info.location ? ` (${info.location})` : ""}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Canais ativos</dt>
                  <dd className="text-right">{channels.join(" + ") || "—"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Volume de referência</dt>
                  <dd className="text-right">
                    {info.avg_orders ? `${Number(info.avg_orders).toLocaleString("pt-PT")} pedidos/mês` : "—"}
                    {info.avg_ticket ? ` · Ticket médio ${eur(Number(info.avg_ticket))}` : ""}
                  </dd>
                </div>
              </dl>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button onClick={() => onDone(null, {})}>
                  <Check /> Está tudo correto → Ver proposta
                </Button>
                <Button variant="outline" onClick={() => setStep("nifs")}>
                  Ajustar dados
                </Button>
              </div>
            </>
          )}
          {step === "nifs" && (
            <>
              <p className="font-display text-xl font-bold">Como está organizado o seu negócio?</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Indique quantos pontos de venda tem em cada NIF (empresa). Um ponto de venda é um restaurante físico ou
                uma marca virtual.
              </p>
              <div className="mt-4">
                <BusinessEditor
                  structure={{ ...structure, nifs, welcomeStep: "nifs" }}
                  onChange={(s) => {
                    setNifs(s.nifs ?? []);
                    onDraft?.(s);
                  }}
                />
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button onClick={() => finish({ kind: physical + virtual > 1 ? "group" : "single", nifs })}>
                  Continuar → Ver proposta
                </Button>
                <Button variant="ghost" onClick={() => finish(SIMPLEST_STRUCTURE)}>
                  Saltar
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function RecommendationBanner({
  rec,
  plans,
}: {
  rec: Recommendation;
  plans: { id: string; name: string; monthly: number | null }[];
}) {
  if (rec.kind === "none") return null;
  const price = (id: string) => {
    const p = plans.find((x) => x.id === id);
    return p?.monthly != null ? `${eur(p.monthly)}/mês` : "";
  };
  return (
    <div className="mb-6 rounded-2xl border border-primary/40 bg-primary/10 p-5 text-sm">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">Com base nas suas respostas</p>
      {rec.kind === "compare" ? (
        <>
          <p className="mt-2 font-semibold">Compare os planos disponíveis:</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {plans.map((p) => (
              <div key={p.id} className="rounded-xl bg-card p-3">
                <p className="font-display font-bold">
                  {p.id} · {p.name}
                </p>
                <p className="text-muted-foreground">{price(p.id)}</p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-2 font-semibold">
          Plano sugerido: {rec.kind} · mensalidade base {price(rec.kind)}
          {rec.locations > 1 ? ` · ${physicalLabel(rec.locations)}, adicionais no orçamento abaixo` : ""}
        </p>
      )}
    </div>
  );
}
