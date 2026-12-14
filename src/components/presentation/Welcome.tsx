import { useEffect, useLayoutEffect, useState } from "react";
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
  const [imgError, setImgError] = useState(false);
  useEffect(() => {
    setImgError(false);
  }, [research?.photo_url]);

  const name = restaurant || "o seu restaurante";
  const hasPhoto = Boolean(research?.photo_url && !imgError);
  const hasResearch = Boolean(
    hasPhoto || research?.liked || (research?.seen && research.seen.length > 0) || research?.opportunity,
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
            {hasPhoto && (
              <div className="relative overflow-hidden rounded-2xl border border-border shadow-inner">
                <img
                  src={research!.photo_url!}
                  alt={`Restaurante ${name}`}
                  fetchPriority="high"
                  onError={() => setImgError(true)}
                  style={{
                    objectPosition: research?.photo_focus
                      ? `${research.photo_focus.x}% ${research.photo_focus.y}%`
                      : "50% 35%",
                  }}
                  className="aspect-[16/9] sm:aspect-[16/8] md:aspect-[21/9] max-h-72 w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-card/60 via-transparent to-transparent" />
              </div>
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
              <div className="rounded-2xl border border-border/60 bg-background/40 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <Eye className="h-3.5 w-3.5 text-muted-foreground" />O que vimos no mercado
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {research.seen.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs"
                    >
                      <Check className="h-3 w-3 text-primary" />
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
            className="mt-4 flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-card/50 px-4 py-3 text-left transition hover:border-primary/50"
          >
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <MessageCircle className="h-4 w-4 text-primary" /> Tem dúvidas sobre esta proposta?
            </span>
            <span className="font-semibold text-xs text-primary">Falar com Telmo</span>
          </button>
        )}

        <div className="mt-6 flex flex-col items-center gap-3 sm:mt-8">
          <Button
            size="lg"
            className="h-14 w-full rounded-2xl text-base font-semibold shadow-lg sm:h-12 sm:w-auto sm:px-8"
            onClick={onStart}
          >
            Ver a minha proposta <ArrowRight className="ml-2 h-5 w-5" />
          </Button>

          <a
            href={consultantWhatsAppUrl(
              `Olá Telmo, abri a proposta do restaurante ${name} e gostava de falar consigo.`,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <MessageCircle className="h-3.5 w-3.5 text-emerald-500" /> Preferir falar no WhatsApp
          </a>

          <p className="text-[11px] leading-tight text-center text-muted-foreground/80 mt-2 max-w-xl">
            A navegação neste documento é registada de forma confidencial pela SQV ao abrigo do RGPD para personalização
            da proposta.{" "}
            <a
              href="https://sistemaquevende.pt/privacidade"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-foreground"
            >
              Política de Privacidade
            </a>
          </p>
        </div>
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
  research?: LeadResearch | null | undefined;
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
