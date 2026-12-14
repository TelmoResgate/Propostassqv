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
              <div className="relative overflow-hidden rounded-2xl border border-border shadow-inner">
                <img
                  src={research.photo_url}
                  alt={`Restaurante ${name}`}
                  fetchPriority="high"
                  style={{
                    objectPosition: research.photo_focus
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

export function Welcome({
  restaurant,
  logo,
  discovery,
  business,
  recommendation,
  leadInfo,
  onStart,
  onUpdateStructure,
  research,
}: {
  restaurant: string | null;
  logo: string | null;
  discovery: Answers;
  business?: BusinessStructure | null;
  recommendation: Recommendation;
  leadInfo?: LeadInfo;
  onStart: () => void;
  onUpdateStructure?: (structure: BusinessStructure) => void;
  research?: LeadResearch | null | undefined;
}) {
  const [editing, setEditing] = useState(false);
  const [structure, setStructure] = useState<BusinessStructure>(() => business ?? SIMPLEST_STRUCTURE);

  useLayoutEffect(() => {
    if (business) setStructure(business);
  }, [business]);

  const composition = nifComposition(structure);
  const saveStructure = (next: BusinessStructure) => {
    setStructure(next);
    onUpdateStructure?.(next);
  };

  return (
    <div className="grid min-h-screen place-items-center bg-[image:var(--gradient-stage)] px-5 py-12">
      <div className="w-full max-w-2xl">
        <Brand restaurant={restaurant} logo={logo} />

        <div className="mt-8 rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div>
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Configuração da Proposta</p>
              <h2 className="mt-1 font-display text-xl font-bold">
                Plano {recommendation.plan} · {compositionLabel(composition)}
              </h2>
            </div>
            {onUpdateStructure && (
              <Button variant="outline" size="sm" onClick={() => setEditing((v) => !v)}>
                {editing ? "Fechar" : "Ajustar estrutura"}
              </Button>
            )}
          </div>

          <div className="mt-4 text-sm text-muted-foreground">
            <p>
              {recommendation.headline} ({recommendation.reason})
            </p>
            <p className="mt-2 text-xs">
              Valor estimado: <strong className="text-foreground">{eur(recommendation.monthly)}/mês</strong> + IVA.
            </p>
          </div>

          {editing && onUpdateStructure && (
            <div className="mt-6 border-t border-border pt-6">
              <BusinessEditor
                structure={structure}
                onChange={saveStructure}
                defaultPhysicalCount={leadInfo?.num_locations ?? 1}
              />
            </div>
          )}

          <div className="mt-6 border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">Estrutura atual:</p>
            <ul className="mt-2 space-y-1 text-xs">
              {structure.nifs.map((n: StructureNif, i: number) => (
                <li key={i} className="flex justify-between">
                  <span>{n.label || `Empresa ${i + 1}`}</span>
                  <span className="text-muted-foreground">{physicalLabel(n.physicalCount)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-8 flex justify-center">
          <Button size="lg" className="h-12 px-8 font-semibold shadow-lg" onClick={onStart}>
            Entrar na Apresentação <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
