import { ModuleVideo } from "@/components/presentation/ModuleVideo";
import {
  computeConfiguredBudget,
  computeDeliverySimulatorFee,
  computeLoss,
  computeMarkup,
  computeProfit,
  computeScenario,
  computeStrategy,
  type Tone,
  eur,
  applyLeadNumbers,
  NUMBERS_ORIGIN_LABEL,
  type NumbersOrigin as Origin,
  findStoreExtra,
  needLabel,
  NEEDS,
  normalizeCalc,
  type Calc,
  hasOnlineStore,
  reservationUpgrade,
  AVERAGE_LABEL,
  brandRowLabel,
  BUDGET_SUMMARY_TITLE,
  compositionLabel,
  countLabel,
  physicalLabel,
  storefrontNote,
  withCommission,
  withPlatformMarkup,
  reservationsBundled,
} from "@/lib/sqv";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Heart,
  Lock,
  PlayCircle,
  Search,
  Share2,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { Answers, BusinessStructure } from "@/lib/discovery";
import {
  PLAN_KEY,
  NEEDS_KEY,
  SERVICE_NAME,
  includePatch,
  isIslandPostalCode,
  moduleSeenPatch,
  moduleTopic,
  shownServiceTopics,
  type ServiceTopic,
} from "@/lib/journey";
import { useEffect, useMemo, useRef, useState } from "react";
import { CurrentServices } from "./ServiceQuestions";
import { LeadNumbersScreen } from "./LeadNumbers";
import { ServiceComparison } from "./ServiceComparison";
import { BudgetActions } from "./BudgetActions";
import { Button } from "@/components/ui/button";
import type { Media } from "@/lib/queries";
import { ExtraCatalog, PlanComparison, type PricingPlan } from "@/components/pricing/PlanComparison";

import { isModuleSkipped } from "@/lib/journey";

function ModulePreviewDialog({
  module,
  restaurantName = "",
  included,
  onClose,
  onToggle,
  toggleLabel,
}: {
  module: DeckModule | null;
  restaurantName?: string;
  included: boolean;
  onClose: () => void;
  onToggle?: (() => void) | undefined;
  toggleLabel?: string | undefined;
}) {
  if (!module) return null;
  const rawTitle = module.checklist_title?.trim() || module.title;
  const title = interpolateText(rawTitle, restaurantName) ?? rawTitle;
  const subtitle = interpolateText(module.title, restaurantName) ?? module.title;
  const description = interpolateText(module.description, restaurantName);
  const benefits = interpolatedItems(module.benefits, restaurantName);
  const sec = module.estimated_seconds ?? 40;
  const hasVideo = Boolean(module.video_url || module.video_path);

  return (
    <Dialog open={Boolean(module)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-6 leading-snug">{title}</DialogTitle>
          <DialogDescription>
            Leitura rápida · ~{sec}s{subtitle !== title ? ` · ${subtitle}` : ""}
          </DialogDescription>
        </DialogHeader>

        {hasVideo ? (
          <ModuleVideo
            videoUrl={module.video_url}
            videoPath={module.video_path}
            previewUrl={module.preview_url}
            title={title}
          />
        ) : module.preview_url ? (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <img
              src={module.preview_url}
              alt={title}
              loading="lazy"
              className="aspect-video w-full object-cover"
            />
          </div>
        ) : null}

        {description && (
          <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
        )}

        {benefits.length > 0 && (
          <ul className="space-y-2">
            {benefits.slice(0, 4).map((b, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={onClose}>
            Fechar
          </Button>
          {onToggle && (
            <Button
              variant={included ? "outline" : "default"}
              onClick={() => {
                onToggle();
                onClose();
              }}
            >
              {toggleLabel ?? (included ? "Remover do percurso" : "Incluir no percurso")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FicouPorVer({
  name = "",
  modules = [],
  answers = {},
  onAnswers,
  onNext,
}: {
  name?: string;
  modules: DeckModule[];
  answers: Answers;
  onAnswers?: ((patch: Answers) => void) | undefined;
  onNext?: (() => void) | undefined;
}) {
  const [preview, setPreview] = useState<DeckModule | null>(null);

  const skipped = useMemo(() => {
    return modules.filter((m) => {
      if (m.is_required) return false;
      return isModuleSkipped(m, answers);
    });
  }, [modules, answers]);

  return (
    <div className="flex h-full flex-col justify-center max-w-4xl mx-auto px-4 py-8">
      <Kicker>Antes de vermos a proposta comercial</Kicker>
      <h2 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight md:text-4xl">
        {skipped.length > 0 ? "Ficou algum tema por ver?" : "Viu todos os temas da apresentação"}
      </h2>
      <p className="mt-2 text-base text-muted-foreground">
        {skipped.length > 0
          ? "Saltou estes pontos durante o percurso. Se tiver curiosidade, pode espreitá-los agora ou seguir diretamente para os valores:"
          : "Tem o panorama completo da solução SQV. Pode avançar diretamente para a proposta e orçamento detalhado."}
      </p>

      {skipped.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {skipped.map((m) => {
            const title = m.checklist_title?.trim() || m.title;
            const sec = m.estimated_seconds ?? 40;

            return (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card/60 p-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {m.preview_url && (
                    <img
                      src={m.preview_url}
                      alt=""
                      loading="lazy"
                      className="h-12 w-16 shrink-0 rounded-lg border border-border object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground leading-snug line-clamp-2">{title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Leitura rápida · ~{sec}s</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    aria-label={`Pré-visualizar ${title}`}
                    onClick={() => setPreview(m)}
                  >
                    <Search className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onAnswers?.({ [`modulo.${m.id}.ver`]: "sim" })}
                    className="text-xs"
                  >
                    Ver agora
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-8 flex items-center justify-end gap-3 border-t border-border/60 pt-5">
        <Button onClick={onNext} size="lg" className="font-semibold shadow-md">
          Avançar para a proposta comercial →
        </Button>
      </div>

      <ModulePreviewDialog
        module={preview}
        restaurantName={name}
        included={false}
        onClose={() => setPreview(null)}
        onToggle={
          preview && onAnswers
            ? () => onAnswers({ [`modulo.${preview.id}.ver`]: "sim" })
            : undefined
        }
        toggleLabel="Ver agora"
      />
    </div>
  );
}

export type StatItem = {
  value: string;
  label: string;
  source?: string | null;
  tone?: "problema" | "solucao" | "neutro";
};

export type DeckModule = {
  id: string;
  title: string;
  kicker?: string | null;
  description?: string | null;
  benefits: string[];
  media?: unknown;
  links?: unknown;
  layout?: string | null;
  highlight?: string | null;
  stats?: unknown;
  dor?: string[] | null;
  solucao?: string[] | null;
  show_without_vat?: boolean | null;
  show_media?: boolean | null;
  checklist_title?: string | null;
  estimated_seconds?: number | null;
  is_required?: boolean | null;
  needs?: string[];
  preview_url?: string | null;
  video_url?: string | null;
  video_path?: string | null;
};

export type DeckPlan = PricingPlan;
export type DeckExtra = {
  id: string;
  name: string;
  price: number | null;
  unit: string | null;
  description: string | null;
  billing_type?: string | null;
  is_promo?: boolean | null;
};
export type DeckData = {
  restaurant: string | null;
  contactName?: string | null | undefined;
  needs: string[];
  answers?: Answers;
  structure?: BusinessStructure;
  modules: DeckModule[];
  calc: Calc;
  plan: DeckPlan | null;
  plans?: DeckPlan[];
  /** Plan suggested by the answers; the plan in force is `plan`. */
  suggestedPlan?: string | null;
  /** Restaurants where the lead wants reservations, even when the plan in force leaves them out. */
  wantedReservations?: string[];
  /** The lead picked S2 but asked to include reservations, so the plan in force became S3. */
  planUpgraded?: boolean;
  commercialConditions?: string | null;
  setupTotal?: number | undefined;
  planReason: string | null;
  extras: DeckExtra[];
  registerUrl: string;
  demoUrl: string | null;
  /** Whose numbers feed the simulators, resolved by the viewer against the consultant's estimates. */
  numbersOrigin?: Origin;
};

const asMedia = (v: unknown): Media[] => (Array.isArray(v) ? (v as Media[]).filter((m) => m && m.url) : []);

function embed(url: string) {
  const yt = url.match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vm = url.match(/vimeo\.com\/(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
}

export function Slide({
  id,
  data,
  onJoin,
  onCalc,
  onAnswers,
  onNext,
  onEditNumbers,
  onShowPlans,
  onTrack,
}: {
  id: string;
  data: DeckData;
  onJoin?: (() => void) | undefined;
  onCalc?: ((c: Calc) => void) | undefined;
  onAnswers?: ((patch: Answers) => void) | undefined;
  onNext?: (() => void) | undefined;
  /** Takes the lead back to the "Os seus números" screen; only the public link passes it. */
  onEditNumbers?: (() => void) | undefined;
  /** Takes the viewer to the plans slide without changing the plan. */
  onShowPlans?: (() => void) | undefined;
  onTrack?:
    | ((type: "slide" | "video" | "link" | "skip", slide: string | null, data?: Record<string, unknown>) => void)
    | undefined;
}) {
  const name = data.restaurant || "o seu restaurante";
  const answers = data.answers ?? {};
  // What the budget really carries, so the choice shown never disagrees with the total.
  const included = (topic: ServiceTopic) =>
    (topic === "mesa" ? data.calc.qrLocations : data.calc.reservationLocations).length > 0;
  const onInclude = onAnswers
    ? (topic: ServiceTopic, include: boolean) =>
        onAnswers(includePatch(topic, include, answers, data.structure ?? {}, new Date().toISOString()))
    : undefined;
  const current = data.modules.find((x) => x.id === id);
  const currentTopic = current ? moduleTopic(current) : null;
  const serviceTopic = currentTopic === "reservas" || currentTopic === "mesa" ? currentTopic : null;
  const origin = <NumbersOrigin answers={data.answers ?? {}} given={data.numbersOrigin} onEdit={onEditNumbers} />;
  return (
    <div key={id} className="@container animate-in fade-in slide-in-from-bottom-2 duration-500 h-full">
      {id === "intro" ? (
        <Intro
          name={name}
          needs={data.needs}
          modules={data.modules}
          answers={data.answers ?? {}}
          onAnswers={onAnswers}
          onNext={onNext}
        />
      ) : id === "calculadora" ? (
        <Calculator calc={data.calc} onCalc={onCalc} origin={origin} />
      ) : id === "estrategia" ? (
        hasOnlineStore(data.plan?.id) ? (
          <StrategySlide calc={data.calc} onCalc={onCalc} origin={origin} />
        ) : (
          <NoStoreNotice
            plans={data.plans ?? []}
            onPlan={onAnswers ? (planId) => onAnswers({ [PLAN_KEY]: planId }) : undefined}
          />
        )
      ) : id === "lucro" ? (
        <ProfitSlide calc={data.calc} onCalc={onCalc} />
      ) : id === "plano" ? (
        <PlanSlide
          suggested={data.suggestedPlan ?? data.plan?.id ?? null}
          wantedReservations={data.wantedReservations ?? []}
          onPlan={onAnswers ? (planId) => onAnswers({ [PLAN_KEY]: planId }) : undefined}
          onAnswers={onAnswers}
          upgraded={data.planUpgraded === true}
          leftOut={shownServiceTopics(data.modules, answers).filter((topic) => !included(topic))}
          declined={(topic) => typeof answers[`${topic}.incluir_em`] === "string"}
          onInclude={onInclude}
          answers={data.answers ?? {}}
          plan={data.plan}
          plans={data.plans ?? (data.plan ? [data.plan] : [])}
          conditions={data.commercialConditions ?? null}
          reason={data.planReason}
          extras={data.extras}
          calc={data.calc}
          setupTotal={data.setupTotal}
          restaurant={data.restaurant}
          contactName={data.contactName}
          structure={data.structure}
        />
      ) : id === "oportunidade" ? (
        <OpportunitySlide name={name} onShowPlans={onShowPlans} onEditNumbers={onEditNumbers} />
      ) : id === "numeros" ? (
        <LeadNumbersScreen answers={data.answers ?? {}} onChange={onAnswers} onContinue={onNext} />
      ) : id === "servicos" ? (
        <CurrentServices
          answers={data.answers ?? {}}
          structure={data.structure ?? {}}
          onChange={onAnswers}
          onContinue={onNext}
        />
      ) : id === "testemunhos" ? (
        <VideosSlide onNext={onNext} />
      ) : id === "ficou_por_ver" ? (
        <FicouPorVer name={name} modules={data.modules} answers={data.answers ?? {}} onAnswers={onAnswers} onNext={onNext} />
      ) : id === "fim" ? (
        <Closing data={data} name={name} onJoin={onJoin} />
      ) : (
        <ModuleSlide
          m={current}
          name={data.restaurant ?? ""}
          demoUrl={data.demoUrl}
          data={data}
          onVideoPlay={onTrack && current ? (kind) => onTrack("video", current.id, { kind }) : undefined}
        >
          {serviceTopic && (
            <IncludeChoice
              key={serviceTopic}
              topic={serviceTopic}
              included={included(serviceTopic)}
              onInclude={onInclude}
              seen={typeof answers[`${serviceTopic}.visto_em`] === "string"}
              onSeen={onAnswers ? () => onAnswers(moduleSeenPatch(serviceTopic, new Date().toISOString())) : undefined}
              bundledNote={
                serviceTopic === "reservas" &&
                data.plan?.id === "S3" &&
                !included("reservas") &&
                typeof answers["reservas.incluir_em"] === "string"
              }
              onShowPlans={onShowPlans}
            />
          )}
        </ModuleSlide>
      )}
    </div>
  );
}

const TESTIMONIAL_VIDEOS = [
  { id: "LlqQttu9bpk", name: "Wine & Sushi" },
  { id: "yxAzMlIq-X4", name: "Bronk’x" },
  { id: "izuqsCqgWM4", name: "Tia Cininha" },
  { id: "R0oPPspGHgU", name: "Good Sushi" },
  { id: "Vh92xieAZaw", name: "Maki Sushi" },
];

/** Vertical testimonial videos: only a thumbnail loads up front, the YouTube player is created on click. */
function VideosSlide({ onNext }: { onNext?: (() => void) | undefined }) {
  const [playing, setPlaying] = useState<string | null>(null);
  return (
    <div className="flex h-full flex-col justify-center gap-6 py-4">
      <div>
        <Kicker>Quem já vende no seu próprio canal</Kicker>
        <h2 className="mt-3 max-w-4xl font-display text-3xl font-bold leading-tight sm:text-4xl">
          Ouça quem já está a usar.
        </h2>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Cinco restaurantes contam, nas suas palavras, como é trabalhar com o SQV.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 @min-[760px]:grid-cols-5">
        {TESTIMONIAL_VIDEOS.map((v) => (
          <figure key={v.id} className="min-w-0">
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-2xl border border-border bg-card">
              {playing === v.id ? (
                <iframe
                  src={`https://www.youtube.com/embed/${v.id}?autoplay=1&rel=0&playsinline=1`}
                  title={`Testemunho: ${v.name}`}
                  className="absolute inset-0 h-full w-full"
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setPlaying(v.id)}
                  aria-label={`Ver o testemunho de ${v.name}`}
                  className="group absolute inset-0 block h-full w-full"
                >
                  <img
                    src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-[var(--shadow-glow)] transition group-hover:scale-110">
                      <PlayCircle aria-hidden="true" className="h-7 w-7" />
                    </span>
                  </span>
                </button>
              )}
            </div>
            <figcaption className="mt-2 truncate text-center text-sm font-semibold">{v.name}</figcaption>
          </figure>
        ))}
      </div>
      {onNext && (
        <div>
          <Button size="lg" onClick={onNext}>
            Continuar <ArrowRight />
          </Button>
        </div>
      )}
    </div>
  );
}

/** Says whose numbers feed the simulator, so an estimate is never read as the lead's own data. */
function NumbersOrigin({
  answers,
  given,
  onEdit,
}: {
  answers: Answers;
  given?: Origin | undefined;
  onEdit?: (() => void) | undefined;
}) {
  // Without the viewer's verdict only the lead's answers are known here, so an empty volume reads as an SQV estimate.
  const own = applyLeadNumbers({}, answers).origin;
  const origin = given ?? (own === "mercado" ? "estimativa" : own);
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
      <span
        className={`rounded-full border px-3 py-1 text-xs font-semibold ${origin === "estimativa" || origin === "mercado" ? "border-border text-muted-foreground" : "border-primary/50 bg-primary/10 text-primary"}`}
      >
        {NUMBERS_ORIGIN_LABEL[origin]}
      </span>
      {onEdit && (
        <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onEdit}>
          Editar os meus números
        </Button>
      )}
    </p>
  );
}

const OPPORTUNITY_PILLARS = [
  {
    icon: Heart,
    title: "Clientes que voltam mais vezes",
    text: "Pontos e níveis de cliente, ofertas automáticas no carrinho e notificações que trazem de volta quem já o conhece.",
  },
  {
    icon: CalendarClock,
    title: "Casa cheia nos dias fracos",
    text: "Campanhas por dia e por horário, com destaques e banners que põem a mexer as horas mais paradas.",
  },
  {
    icon: Share2,
    title: "Boca-a-boca digital",
    text: "«Convide um amigo», parcerias locais e pedidos de avaliação depois da refeição, a trabalhar por si.",
  },
  {
    icon: TrendingUp,
    title: "Mais lucro por pedido",
    text: "Veja que pratos dão margem e quais a tiram, e ajuste a carta com números em vez de palpites.",
  },
];
const OPPORTUNITY_STEPS = [
  "Montamos a sua loja online e app com a sua carta e a sua marca.",
  "Divulga o seu link nas redes sociais, no Google e no restaurante.",
  "Recebe os pedidos diretamente, com 0% de comissão.",
];

/** Shown instead of the platform simulators to a restaurant that does not sell on delivery platforms: there is nothing to compare, only a channel to open. */
function OpportunitySlide({
  name,
  onShowPlans,
  onEditNumbers,
}: {
  name: string;
  onShowPlans?: (() => void) | undefined;
  onEditNumbers?: (() => void) | undefined;
}) {
  return (
    <div className="flex h-full flex-col justify-center py-4">
      <Kicker>Novo canal de vendas</Kicker>
      <h2 className="mt-3 max-w-4xl font-display text-3xl font-bold leading-tight sm:text-5xl">
        {name} em casa dos seus clientes, sem comissões.
      </h2>
      <p className="mt-4 max-w-3xl text-lg text-muted-foreground">
        Ainda não vende nas plataformas de delivery? Começa com vantagem: abre o takeaway e o delivery num canal que é
        seu, com os seus clientes e sem pagar comissão por pedido.
      </p>
      <div className="mt-8 grid gap-4 @2xl:grid-cols-2">
        {OPPORTUNITY_PILLARS.map(({ icon: Icon, title, text }) => (
          <div
            key={title}
            className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 rounded-2xl border border-border bg-card/70 p-5"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
              <Icon aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 rounded-2xl border border-primary/40 bg-primary/10 p-5">
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">Como começa</p>
        <ol className="mt-3 grid gap-3 @2xl:grid-cols-3">
          {OPPORTUNITY_STEPS.map((step, i) => (
            <li key={step} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-sm">
              <span
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary font-bold text-primary-foreground"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <span className="min-w-0">{step}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        {onShowPlans && (
          <Button size="lg" onClick={onShowPlans}>
            Ver o plano recomendado <ArrowRight />
          </Button>
        )}
        {onEditNumbers && (
          <Button type="button" variant="link" className="h-auto p-0 text-muted-foreground" onClick={onEditNumbers}>
            Afinal trabalho com plataformas de delivery
          </Button>
        )}
      </div>
    </div>
  );
}

const S3_WITHOUT_RESERVATIONS = "O plano S3 já inclui reservas. Se não as pretende usar, o S2 pode ser mais adequado.";

function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="text-sm font-semibold uppercase tracking-[0.25em] text-primary">{children}</p>;
}

function Intro({
  name,
  needs,
  modules = [],
  answers = {},
  onAnswers,
  onNext,
}: {
  name: string;
  needs: string[];
  modules?: DeckModule[];
  answers?: Answers;
  onAnswers?: ((patch: Answers) => void) | undefined;
  onNext?: (() => void) | undefined;
}) {
  // Apenas módulos que não são estruturais/obrigatórios
  const optionals = useMemo(() => modules.filter((m) => !m.is_required), [modules]);

  // Pré-seleção inteligente: marcada se a lead já respondeu "sim", ou se coincide com as needs da lead
  const computeInitialSelected = (): string[] => {
    return optionals
      .filter((m) => {
        const stored = answers[`modulo.${m.id}.ver`];
        if (stored === "sim") return true;
        if (stored === "nao") return false;
        const mNeeds = Array.isArray(m.needs) ? m.needs : [];
        if (needs.length && mNeeds.some((n) => needs.includes(n))) return true;
        return false;
      })
      .map((m) => m.id);
  };

  const [selected, setSelected] = useState<string[]>(computeInitialSelected);
  const [preview, setPreview] = useState<DeckModule | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<Answers>({});

  const flushPending = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const patch = pendingRef.current;
    pendingRef.current = {};
    if (Object.keys(patch).length > 0) onAnswers?.(patch);
  };

  useEffect(() => () => flushPending(), []);

  const queuePatch = (patch: Answers) => {
    if (!onAnswers) return;
    pendingRef.current = { ...pendingRef.current, ...patch };
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flushPending, 400);
  };

  const toggleModule = (id: string) => {
    if (!onAnswers) return;
    const isSelected = selected.includes(id);
    const next = isSelected ? selected.filter((x) => x !== id) : [...selected, id];
    setSelected(next);
    queuePatch({ [`modulo.${id}.ver`]: isSelected ? "nao" : "sim" });
  };

  const selectAll = () => {
    if (!onAnswers) return;
    setSelected(optionals.map((m) => m.id));
    const patch: Answers = {};
    for (const m of optionals) patch[`modulo.${m.id}.ver`] = "sim";
    queuePatch(patch);
  };

  const allSelected = optionals.length > 0 && selected.length === optionals.length;

  const totalSeconds = useMemo(() => {
    return optionals
      .filter((m) => selected.includes(m.id))
      .reduce((acc, m) => acc + (m.estimated_seconds ?? 40), 0);
  }, [optionals, selected]);

  const timeLabel =
    totalSeconds < 60 ? `~${totalSeconds || 40}s` : `~${Math.max(1, Math.round(totalSeconds / 60))} min`;

  return (
    <div className="flex h-full flex-col justify-center max-w-4xl mx-auto">
      <Kicker>Apresentação preparada para</Kicker>
      <h1 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight md:text-5xl">{name}</h1>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-lg font-medium text-foreground">Qual destes desafios quer resolver primeiro?</p>
          <p className="text-sm text-muted-foreground">
            Ajustámos a apresentação às necessidades do seu restaurante. Marque ou desmarque o que quer ver:
          </p>
        </div>
        {onAnswers && !allSelected && (
          <Button variant="ghost" size="sm" onClick={selectAll} className="text-xs text-primary">
            Ver tudo
          </Button>
        )}
      </div>

      <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
        {optionals.map((m) => {
          const active = selected.includes(m.id);
          const title = m.checklist_title?.trim() || m.title;
          const sec = m.estimated_seconds ?? 40;

          return (
            <div
              key={m.id}
              className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-all ${
                active
                  ? "border-primary bg-primary/10 text-foreground shadow-xs"
                  : "border-border bg-card/60 text-muted-foreground hover:border-border/80 hover:bg-card hover:text-foreground"
              }`}
            >
              <button
                type="button"
                disabled={!onAnswers}
                onClick={() => toggleModule(m.id)}
                className="flex min-w-0 flex-1 items-center gap-3 p-1 text-left"
              >
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${
                    active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {active ? <Check className="h-4 w-4" /> : <Target className="h-4 w-4" />}
                </span>
                <span className="text-sm font-medium leading-snug line-clamp-2">{title}</span>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <span className="rounded-full bg-muted/80 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  ~{sec}s
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  aria-label={`Pré-visualizar ${title}`}
                  onClick={() => setPreview(m)}
                >
                  <Search className="h-4 w-4" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-5">
        <p className="text-xs text-muted-foreground font-medium">
          {selected.length} {selected.length === 1 ? "tema selecionado" : "temas selecionados"} · {timeLabel} de leitura
        </p>

        {onNext && (
          <Button
            onClick={() => {
              flushPending();
              onNext();
            }}
            className="gap-2"
          >
            <span>Ver apresentação personalizada</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        )}
      </div>

      <ModulePreviewDialog
        module={preview}
        restaurantName={name}
        included={preview ? selected.includes(preview.id) : false}
        onClose={() => setPreview(null)}
        onToggle={preview && onAnswers ? () => toggleModule(preview.id) : undefined}
      />
    </div>
  );
}

/** Closes a service module: seeing it is one thing, having it in the quote is the lead's own choice. */
function IncludeChoice({
  topic,
  included,
  onInclude,
  seen,
  onSeen,
  bundledNote,
  onShowPlans,
}: {
  topic: ServiceTopic;
  included: boolean;
  onInclude?: ((topic: ServiceTopic, include: boolean) => void) | undefined;
  seen: boolean;
  onSeen?: (() => void) | undefined;
  bundledNote: boolean;
  onShowPlans?: (() => void) | undefined;
}) {
  useEffect(() => {
    if (!seen) onSeen?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const question = `Quer incluir ${SERVICE_NAME[topic]} no seu orçamento?`;
  return (
    <section className="border-t border-border pt-6" aria-label={`${SERVICE_NAME[topic]} no orçamento`}>
      <p className="font-display text-xl font-semibold">{question}</p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={question}>
        <Button
          variant={included ? "default" : "outline"}
          aria-pressed={included}
          disabled={!onInclude}
          onClick={() => onInclude?.(topic, true)}
        >
          Quero incluir
        </Button>
        <Button
          variant={included ? "outline" : "default"}
          aria-pressed={!included}
          disabled={!onInclude}
          onClick={() => onInclude?.(topic, false)}
        >
          Não quero incluir
        </Button>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        {included
          ? "Está no seu orçamento. Pode retirar a qualquer momento."
          : "Fica fora do total. Pode mudar de ideias quando quiser."}
      </p>
      {bundledNote && (
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-3 border-l-2 border-primary pl-4 text-sm"
          role="note"
        >
          <p className="min-w-0">{S3_WITHOUT_RESERVATIONS}</p>
          {onShowPlans && (
            <Button size="sm" variant="outline" onClick={onShowPlans}>
              Ver S2
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

/** Resolves presentation variables without leaking unfinished placeholders to the lead. */
export function interpolateText(raw: string | null | undefined, restaurantName: string): string | null {
  if (!raw) return null;
  let text = raw;
  if (text.includes("[restaurante]")) {
    const restaurant = restaurantName.trim();
    if (!restaurant) return null;
    text = text.replace(/\[restaurante\]/g, restaurant);
  }
  if (/^o seu restaurante\b/i.test(text)) text = text.charAt(0).toUpperCase() + text.slice(1);
  return text;
}

const interpolatedItems = (items: string[] | null | undefined, name: string) =>
  (items ?? []).map((item) => interpolateText(item, name)).filter((item): item is string => !!item);

function statToneClass(stat: StatItem, index: number) {
  const tone = stat.tone ?? (index === 0 ? "problema" : "solucao");
  if (tone === "problema") return "border-destructive/30 bg-destructive/5";
  if (tone === "neutro") return "border-border/80 bg-card/60";
  return "border-primary/30 bg-primary/5";
}

export function ModuleSlide({
  m,
  name,
  demoUrl,
  data,
  children,
  onVideoPlay,
}: {
  m?: DeckModule | undefined;
  name: string;
  demoUrl: string | null;
  data?: DeckData | undefined;
  children?: React.ReactNode;
  onVideoPlay?: ((kind: "video" | "embed") => void) | undefined;
}) {
  if (!m) return <p className="text-muted-foreground">Módulo indisponível.</p>;
  const layout = m.layout === "jornada" || m.layout === "numero" || m.layout === "dor_solucao" ? m.layout : "lista";
  const displayName = name.trim() || "o seu restaurante";
  const media = asMedia(m.media);
  const links = asMedia(m.links);
  const visual = media.find((x) => x.type !== "link");
  const showMedia = Boolean(m.show_media) && Boolean(visual);
  const hasEmbeddedVideo = visual?.type === "video" && embed(visual.url) !== null;
  const title = interpolateText(m.title, name);
  const description = interpolateText(m.description, name);
  const highlight = interpolateText(m.highlight, name);
  const benefits = interpolatedItems(m.benefits, name);
  const moduleVideo = (
    <ModuleVideo
      videoUrl={m.video_url}
      videoPath={m.video_path}
      previewUrl={m.preview_url}
      title={title}
      onPlay={onVideoPlay}
    />
  );

  // Layout lista original intacto
  if (layout === "lista") {
    return (
      <div className="flex h-full flex-col gap-8">
        {moduleVideo}
        <div className="grid flex-1 items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <Kicker>{m.kicker}</Kicker>
            {title && (
              <h2 className="mt-3 font-display text-4xl font-bold leading-tight tracking-tight md:text-5xl">{title}</h2>
            )}
            {description && <p className="mt-4 max-w-xl text-lg text-muted-foreground">{description}</p>}
            {highlight && (
              <div className="mt-5 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm font-medium text-foreground">
                {highlight}
              </div>
            )}
            <ul className="mt-8 space-y-3">
              {benefits.map((b, index) => {
                const parts = b.split(" | ");
                return (
                  <li key={`benefit-${index}`} className="flex gap-3 text-lg">
                    <Check className="mt-1 h-5 w-5 shrink-0 text-primary" />
                    <span>
                      {parts.length > 1 ? (
                        <>
                          <strong className="font-semibold text-foreground">{parts[0]}</strong>
                          <span> — {parts.slice(1).join(" | ")}</span>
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
              {demoUrl && !hasEmbeddedVideo && (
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
                <p className="mt-3 text-muted-foreground">Pensado para {displayName}.</p>
                <div className="absolute bottom-8 left-8 right-8 grid grid-cols-3 gap-3">
                  {m.benefits.slice(0, 3).map((b, index) => (
                    <div key={`bar-${index}`} className="h-2 rounded-full bg-primary/40" />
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

  // Layout jornada (passos sequenciais + multimédia opcional)
  if (layout === "jornada") {
    const jornadaContent = (
      <div className="flex flex-col justify-between gap-6">
        <div>
          <Kicker>{m.kicker}</Kicker>
          {title && (
            <h2 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight @min-[768px]:text-5xl">
              {title}
            </h2>
          )}
          {description && (
            <p className="mt-3 max-w-2xl text-base text-muted-foreground @min-[768px]:text-lg">{description}</p>
          )}
        </div>
        <div
          className={`grid flex-1 items-stretch gap-4 ${
            showMedia ? "@min-[640px]:grid-cols-2" : "@min-[640px]:grid-cols-2 @min-[1024px]:grid-cols-4"
          }`}
        >
          {benefits.map((step, index) => {
            const parts = step.split(" | ");
            return (
              <div
                key={`step-${index}`}
                className="relative flex flex-col rounded-2xl border border-border/80 bg-card/60 p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 font-mono text-sm font-bold text-primary">
                    {index + 1}
                  </span>
                  {index < benefits.length - 1 && (
                    <ChevronRight className="hidden h-4 w-4 text-muted-foreground/50 @min-[1024px]:block" />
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
            );
          })}
        </div>
        {highlight && (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-center text-sm font-medium text-foreground">
            {highlight}
          </div>
        )}
      </div>
    );

    return (
      <div className="flex h-full flex-col justify-between gap-6">
        {moduleVideo}
        {showMedia && visual ? (
          <div className="grid flex-1 items-center gap-8 @min-[1024px]:grid-cols-[1.1fr_1fr]">
            {jornadaContent}
            <div className="relative">
              <MediaView m={visual} />
            </div>
          </div>
        ) : (
          jornadaContent
        )}
        {children}
      </div>
    );
  }

  // Layout número em destaque (cartões com tom configurável + multimédia opcional)
  if (layout === "numero") {
    const stats: StatItem[] = Array.isArray(m.stats) ? (m.stats as StatItem[]) : [];
    const numeroContent = (
      <div className="flex flex-col justify-between gap-6">
        <div>
          <Kicker>{m.kicker}</Kicker>
          {title && (
            <h2 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight @min-[768px]:text-5xl">
              {title}
            </h2>
          )}
          {description && (
            <p className="mt-3 max-w-2xl text-base text-muted-foreground @min-[768px]:text-lg">{description}</p>
          )}
        </div>
        {highlight && (
          <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-center text-sm font-medium text-foreground">
            {highlight}
          </div>
        )}
        <div
          className={`grid flex-1 items-stretch gap-6 ${stats.length === 1 ? "grid-cols-1" : "@min-[640px]:grid-cols-2"}`}
        >
          {stats.map((stat, index) => (
            <div
              key={`stat-${index}`}
              className={`relative flex flex-col justify-between rounded-3xl border p-6 shadow-sm @min-[768px]:p-8 ${statToneClass(
                stat,
                index,
              )}`}
            >
              <div>
                <p className="font-mono text-4xl font-extrabold tracking-tight text-foreground @min-[768px]:text-6xl">
                  {stat.value}
                </p>
                <p className="mt-3 text-base font-medium text-foreground/90">{stat.label}</p>
              </div>
              {stat.source && (
                <p className="mt-6 border-t border-border/40 pt-3 text-xs text-muted-foreground">
                  Fonte: {stat.source}
                </p>
              )}
            </div>
          ))}
        </div>
        {m.show_without_vat && <p className="text-right text-xs text-muted-foreground">Valores sem IVA</p>}
      </div>
    );

    return (
      <div className="flex h-full flex-col justify-between gap-6">
        {moduleVideo}
        {showMedia && visual ? (
          <div className="grid flex-1 items-center gap-8 @min-[1024px]:grid-cols-[1.1fr_1fr]">
            {numeroContent}
            <div className="relative">
              <MediaView m={visual} />
            </div>
          </div>
        ) : (
          numeroContent
        )}
        {children}
      </div>
    );
  }

  // Layout dor e solução (Hoje vs Com a SQV + multimédia opcional)
  const dores = interpolatedItems(m.dor, name);
  const solucoes = interpolatedItems(m.solucao, name);
  const dorSolucaoContent = (
    <div className="flex flex-col justify-between gap-6">
      <div>
        <Kicker>{m.kicker}</Kicker>
        {title && (
          <h2 className="mt-3 font-display text-3xl font-bold leading-tight tracking-tight @min-[768px]:text-5xl">
            {title}
          </h2>
        )}
        {description && (
          <p className="mt-3 max-w-2xl text-base text-muted-foreground @min-[768px]:text-lg">{description}</p>
        )}
      </div>
      {highlight && (
        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 text-center text-sm font-medium text-foreground">
          {highlight}
        </div>
      )}
      <div className="grid flex-1 items-stretch gap-6 @min-[640px]:grid-cols-2">
        <div className="rounded-3xl border border-destructive/20 bg-destructive/5 p-6 @min-[768px]:p-8">
          <div className="flex items-center gap-2">
            <XCircle className="h-5 w-5 shrink-0 text-destructive" />
            <h3 className="font-display text-xl font-bold text-destructive">Hoje</h3>
          </div>
          <ul className="mt-6 space-y-4">
            {dores.map((item, index) => (
              <li
                key={`dor-${index}`}
                className="flex items-start gap-3 text-sm text-foreground @min-[768px]:text-base"
              >
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-destructive/60" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl border border-primary/20 bg-primary/5 p-6 @min-[768px]:p-8">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
            <h3 className="font-display text-xl font-bold text-primary">Com a SQV</h3>
          </div>
          <ul className="mt-6 space-y-4">
            {solucoes.map((item, index) => (
              <li
                key={`solucao-${index}`}
                className="flex items-start gap-3 text-sm text-foreground @min-[768px]:text-base"
              >
                <Check className="mt-1 h-4 w-4 shrink-0 text-primary" />
                <span className="font-medium">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-full flex-col justify-between gap-6">
      {moduleVideo}
      {showMedia && visual ? (
        <div className="grid flex-1 items-center gap-8 @min-[1024px]:grid-cols-[1.1fr_1fr]">
          {dorSolucaoContent}
          <div className="relative">
            <MediaView m={visual} />
          </div>
        </div>
      ) : (
        dorSolucaoContent
      )}
      {children}
    </div>
  );
}

function MediaView({ m }: { m: Media }) {
  if (m.type === "video") {
    const e = embed(m.url);
    return e ? (
      <iframe
        src={e}
        title={m.caption ?? "Vídeo"}
        className="aspect-video w-full rounded-3xl border border-border"
        allow="autoplay; fullscreen"
        allowFullScreen
      />
    ) : (
      <video src={m.url} controls className="aspect-video w-full rounded-3xl border border-border bg-card" />
    );
  }
  return (
    <figure>
      <img
        src={m.url}
        alt={m.caption ?? ""}
        className="w-full rounded-3xl border border-border object-cover shadow-[var(--shadow-glow)]"
      />
      {m.caption && <figcaption className="mt-2 text-sm text-muted-foreground">{m.caption}</figcaption>}
    </figure>
  );
}

type NumField =
  | "revenue"
  | "commission"
  | "transfer"
  | "platformPrice"
  | "discount"
  | "monthly"
  | "menuTicket"
  | "platformTicket"
  | "lossCommission"
  | "orders"
  | "orderTicket"
  | "sqvPrice"
  | "fixedCosts"
  | "avgTicket"
  | "foodCost"
  | "openDays"
  | "extraOrders"
  | "upsell"
  | "costPrice"
  | "salePrice";

function NumberField({
  label,
  value,
  suffix,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  suffix: string;
  min: number;
  max: number;
  step: number;
  onChange?: ((v: number) => void) | undefined;
}) {
  return (
    <label className="block">
      <div className="flex justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="shrink-0 font-semibold">
          {suffix === "€" ? eur(value) : suffix === "%" ? `${value}%` : value.toLocaleString("pt-PT")}
        </span>
      </div>
      {onChange ? (
        <div className="mt-2 flex items-center gap-3">
          <input
            aria-label={`${label} (slider)`}
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            className="min-w-0 flex-1 accent-[var(--primary)]"
          />
          <input
            aria-label={label}
            type="number"
            min={min}
            value={value}
            step={step}
            onChange={(e) => onChange(Number(e.target.value) || 0)}
            className="w-24 shrink-0 rounded-lg border border-input bg-background px-2 py-1 text-right"
          />
        </div>
      ) : (
        <div className="mt-2 h-1.5 rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
          />
        </div>
      )}
    </label>
  );
}

const TONE: Record<Tone, { box: string; text: string }> = {
  good: { box: "border-success/60 bg-success/10", text: "text-success" },
  fair: { box: "border-warning/60 bg-warning/10", text: "text-warning" },
  warn: { box: "border-caution/60 bg-caution/10", text: "text-caution" },
  bad: { box: "border-destructive/60 bg-destructive/10", text: "text-destructive" },
};
const pctFmt = (n: number) => `${Math.abs(n).toLocaleString("pt-PT", { maximumFractionDigits: 1 })}%`;

function Locked({ label, value, hint }: { label: string; value: string; hint?: string | undefined }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/40 px-4 py-3 text-sm">
      <span className="flex items-center gap-2 text-muted-foreground">
        <Lock className="h-3.5 w-3.5" />
        {label}
        {hint && <span className="text-xs">· {hint}</span>}
      </span>
      <span className="shrink-0 font-semibold">{value}</span>
    </div>
  );
}

function ToneStat({ label, value, tone, sub }: { label: string; value: string; tone: Tone; sub?: string }) {
  return (
    <div className={`min-w-0 rounded-2xl border p-4 ${TONE[tone].box}`}>
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`mt-1 break-words font-display text-xl font-bold ${TONE[tone].text}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Calculator({
  calc: value,
  onCalc,
  origin,
}: {
  calc: Calc;
  onCalc?: ((c: Calc) => void) | undefined;
  origin?: React.ReactNode;
}) {
  const calc = normalizeCalc(value);
  const set = (k: NumField) => (onCalc ? (v: number) => onCalc(normalizeCalc({ ...calc, [k]: v })) : undefined);
  const l = computeLoss(calc);
  const sc = computeScenario(calc, 100, 0);
  const state: Tone =
    !l.covered && l.lossPerOrder > 0.005 ? "bad" : l.netPerOrder > l.menuTicket + 0.005 ? "good" : "fair";
  const maxPrice = Math.max(calc.menuTicket, l.currentPrice, l.adjustedPrice, 1);
  const bars = [
    { label: "Preço na carta", value: calc.menuTicket, cls: "bg-muted-foreground/60" },
    {
      label: "Preço atual nas plataformas",
      value: l.currentPrice,
      cls: state === "bad" ? "bg-destructive" : "bg-accent",
    },
    { label: "Preço recomendado para cobrir a comissão", value: l.adjustedPrice, cls: "bg-primary" },
  ];
  return (
    <div className="grid h-full items-start gap-8 @min-[760px]:grid-cols-2">
      <div className="@min-[760px]:col-span-2">
        <Kicker>Preços nas plataformas</Kicker>
        <h2 className="mt-3 font-display text-3xl font-bold @min-[760px]:text-4xl">
          Quanto estás a perder por não teres os preços certos nas plataformas?
        </h2>
        {origin}
      </div>
      <div className="space-y-5">
        <NumberField
          label="Ticket médio das encomendas nas plataformas"
          suffix="€"
          value={calc.orderTicket}
          min={0}
          max={Math.max(100, calc.orderTicket)}
          step={0.5}
          onChange={set("orderTicket")}
        />
        <NumberField
          label="Sobrepreço nas plataformas face à carta"
          suffix="%"
          value={calc.platformMarkup}
          min={0}
          max={Math.max(100, calc.platformMarkup)}
          step={0.5}
          onChange={onCalc ? (v) => onCalc(withPlatformMarkup(calc, v)) : undefined}
        />
        <NumberField
          label="Comissão média das plataformas"
          suffix="%"
          value={calc.lossCommission}
          min={0}
          max={40}
          step={1}
          onChange={onCalc ? (v) => onCalc(withCommission(calc, v)) : undefined}
        />
        <NumberField
          label="Nº médio de pedidos por mês nas plataformas"
          suffix=""
          value={calc.orders}
          min={0}
          max={Math.max(2000, calc.orders)}
          step={1}
          onChange={set("orders")}
        />
        <div className="space-y-2 pt-2">
          <Locked
            label="Ticket médio da carta (calculado)"
            hint={l.estimated ? "Estimativa SQV" : undefined}
            value={eur(l.menuTicket)}
          />
          <Locked label="Recebe por pedido nas plataformas" value={eur(l.netPerOrder)} />
          <Locked label="Diferença face à carta" value={eur(calc.menuTicket - l.netPerOrder)} />
          <Locked label="Preço recomendado nas plataformas" value={eur(l.adjustedPrice)} />
          <Locked label="Sobrepreço para cobrir a comissão" value={pctFmt(l.breakEvenMarkup)} />
          <Locked label="Preço atual face à carta" value={pctFmt(sc.ratio * 100)} />
          <Locked label="Faturação mensal nas plataformas" value={eur(sc.revenue)} />
        </div>
      </div>
      <div className="space-y-5">
        <div className={`rounded-2xl border p-5 ${TONE[state].box}`}>
          {state === "bad" ? (
            <>
              <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-destructive">
                <AlertTriangle className="h-4 w-4" /> Está a perder margem
              </p>
              <div className="mt-3 grid grid-cols-3 gap-3">
                {[
                  ["Por pedido", l.lossPerOrder],
                  ["Por mês", l.monthly],
                  ["Por ano", l.annual],
                ].map(([k, v]) => (
                  <div key={k as string} className="min-w-0">
                    <p className="text-xs text-muted-foreground">{k}</p>
                    <p className="break-words font-display text-xl font-bold text-destructive">{eur(v as number)}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-sm">
                Está a perder dinheiro em cada pedido nas plataformas. O valor recebido depois da comissão é inferior ao
                preço que receberia ao vender diretamente ao preço da carta.
              </p>
            </>
          ) : state === "fair" ? (
            <p className="font-semibold text-warning">
              Os preços nas plataformas cobrem a comissão e igualam o valor que receberia ao vender diretamente ao preço
              da carta.
            </p>
          ) : (
            <>
              <p className="font-semibold text-success">
                Os preços cobrem a comissão: recebe mais {eur(l.netPerOrder - l.menuTicket)} por pedido do que ao preço
                da carta ({eur((l.netPerOrder - l.menuTicket) * calc.orders)}/mês).
              </p>
              <p className="mt-2 text-sm">
                Não há perda de receita por pedido neste cenário. O preço final para o cliente continua a ser superior e
                pode reduzir a competitividade da oferta.
              </p>
            </>
          )}
        </div>
        <div className="space-y-3">
          {bars.map((b) => (
            <div key={b.label}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-muted-foreground">{b.label}</span>
                <span className="font-semibold">{eur(b.value)}</span>
              </div>
              <div className="mt-1 h-3 rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${b.cls}`}
                  style={{ width: `${(b.value / maxPrice) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border border-border bg-card/80 p-5">
          <p className="font-display text-lg font-bold">O preço também decide onde o cliente compra.</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Os clientes procuram qualidade e um preço justo. Preços demasiado altos afastam clientes; baixar sem
            estratégia compromete a rentabilidade.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-muted/60 p-3">
              <p className="font-semibold">Marketplaces</p>
              <p className="text-muted-foreground">Aquisição e visibilidade</p>
            </div>
            <div className="rounded-xl bg-primary/15 p-3">
              <p className="font-semibold text-primary">Canal próprio</p>
              <p className="text-muted-foreground">Relação direta e retenção</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ScenarioCard({
  title,
  sub,
  s,
  highlight,
}: {
  title: string;
  sub: string;
  s: ReturnType<typeof computeScenario>;
  highlight?: boolean;
}) {
  const tone: Tone = s.diff > 0.005 ? "good" : s.diff >= -0.005 ? "fair" : s.revenueDiff > 0 ? "warn" : "bad";
  return (
    <div className={`rounded-2xl border p-5 ${highlight ? TONE[tone].box : "border-border bg-card/80"}`}>
      <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">{title}</p>
      <p className="text-xs text-muted-foreground">{sub}</p>
      <dl className="mt-3 space-y-1 text-sm">
        {[
          ["Receberia nas plataformas", s.currentNet],
          ["Receberá no canal próprio", s.futureOwn],
          ["Diferença de receita", s.revenueDiff],
          ["Mensalidade SQV · Delivery e Takeaway", -s.monthly],
        ].map(([k, v]) => (
          <div key={k as string} className="flex flex-wrap justify-between gap-3">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-semibold">{eur(v as number)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs uppercase tracking-wider text-muted-foreground">Benefício incremental / mês</p>
      <p className={`break-words font-display text-3xl font-bold ${TONE[tone].text}`}>{eur(s.diff)}</p>
      <p className="text-sm text-muted-foreground">{eur(s.annual)} por ano (indicativo)</p>
    </div>
  );
}

// Presentation-only gates; prices and receipts always come from the shared calculator.
export function strategyBenefitState(r: ReturnType<typeof computeStrategy>) {
  const restaurantGain = r.netPerOrderSqv - r.netPerOrderPlatform;
  return {
    showSaving: r.vsCurrent.eur > 0,
    showGain: restaurantGain > 0.005,
    restaurantGain,
    keepsRevenue: restaurantGain >= -0.005,
  };
}

function StrategySlide({
  calc: value,
  onCalc,
  origin,
}: {
  calc: Calc;
  onCalc?: ((c: Calc) => void) | undefined;
  origin?: React.ReactNode;
}) {
  const calc = normalizeCalc(value);
  const set = (k: NumField) => (onCalc ? (v: number) => onCalc(normalizeCalc({ ...calc, [k]: v })) : undefined);
  const r = computeStrategy(calc);
  const delivery = computeDeliverySimulatorFee(calc);
  const s = r.strat;
  const changed = calc.sqvPrice !== 100 || calc.discount > 0;
  const benefit = strategyBenefitState(r);
  return (
    <div className="grid h-full items-start gap-8 @min-[760px]:grid-cols-2">
      <div className="@min-[760px]:col-span-2">
        <Kicker>Estratégia e poupança SQV</Kicker>
        <h2 className="mt-3 font-display text-3xl font-bold @min-[760px]:text-4xl">
          Defina a sua estratégia de venda direta
        </h2>
        {origin}
      </div>
      <div className="space-y-5">
        <Locked
          label="Faturação mensal nas plataformas"
          hint={`${calc.orders.toLocaleString("pt-PT")} × ${eur(calc.orderTicket)}`}
          value={eur(s.revenue)}
        />
        <NumberField
          label="Vendas a transferir para o canal próprio"
          suffix="%"
          value={calc.transfer}
          min={0}
          max={100}
          step={1}
          onChange={set("transfer")}
        />
        <div className="grid grid-cols-3 gap-2 text-sm">
          <Stat label="Pedidos transferidos" value={Math.round(s.ordersMoved).toLocaleString("pt-PT")} />
          <Stat label="Ficam nas plataformas" value={Math.round(s.ordersLeft).toLocaleString("pt-PT")} />
          <Stat label="Faturação transferida" value={eur(s.transferred, 0)} />
        </div>
        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-4 space-y-4">
          <NumberField
            label="Preço de venda SQV face à carta"
            suffix="%"
            value={calc.sqvPrice}
            min={80}
            max={150}
            step={1}
            onChange={set("sqvPrice")}
          />
          <p className="text-sm">
            Preço SQV: <b>{eur(r.sqvBase)}</b> <span className="text-muted-foreground">(carta {eur(r.menu)})</span>
          </p>
          <NumberField
            label="Desconto promocional no canal próprio"
            suffix="%"
            value={calc.discount}
            min={0}
            max={30}
            step={1}
            onChange={set("discount")}
          />
          <p className="text-sm">
            Preço final para o cliente: <b>{eur(r.final)}</b>
            {calc.discount > 0 && (
              <span className="text-muted-foreground">
                {" "}
                · promoção custa {eur(r.sqvBase - r.final)}/pedido, {eur(s.promotions)}/mês
              </span>
            )}
          </p>
        </div>
        <Locked label="Mensalidade SQV · Delivery e Takeaway" value={eur(r.strat.monthly)} />
        <p className="text-xs text-muted-foreground">
          Não inclui Reservas nem QR Code de mesa, que são avaliados separadamente.
        </p>
        <dl className="space-y-2 text-sm">
          {delivery.groups.map((g) => (
            <div key={g.nif} className="space-y-1">
              <div className="flex flex-wrap justify-between gap-2">
                <dt>
                  NIF {g.nif} · {g.locations} {g.locations === 1 ? "restaurante físico" : "restaurantes físicos"}
                </dt>
                <dd>{eur(g.physicalCost)}/mês</dd>
              </div>
              {g.brands > 0 && (
                <div className="flex flex-wrap justify-between gap-2">
                  <dt>
                    {g.brands === 1 ? "Marca virtual" : "Marcas virtuais"} ({g.brands})
                  </dt>
                  <dd>{eur(g.brandCost)}/mês</dd>
                </div>
              )}
            </div>
          ))}
        </dl>
      </div>
      <div className="space-y-4">
        <div className={`grid gap-4 ${changed ? "@min-[520px]:grid-cols-2" : ""}`}>
          <ScenarioCard
            title="Cenário de referência"
            sub="Preço da carta, sem promoções"
            s={r.base}
            highlight={!changed}
          />
          {changed && (
            <ScenarioCard
              title="Cenário estratégico"
              sub={`Preço ${calc.sqvPrice}% · desconto ${calc.discount}%`}
              s={s}
              highlight
            />
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Comissões evitadas / mês" value={eur(s.avoided)} />
          <Stat label="Investimento em promoções / mês" value={eur(s.promotions)} />
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Estimativas antes de food cost e outros custos operacionais — não é lucro líquido. O valor na carta das
          encomendas é aproximado pela relação entre o preço do produto nas plataformas e na carta. As comissões
          evitadas já estão incluídas na diferença de receita. Valores sem IVA.
        </p>
      </div>
      <section aria-label="Comparação por pedido" className="border-t border-border pt-6 @min-[760px]:col-span-2">
        <h3 className="font-display text-2xl font-bold">
          {benefit.showSaving
            ? benefit.keepsRevenue
              ? "O seu cliente paga menos. Você não perde receita."
              : "O seu cliente paga menos. Avalie a receita por pedido."
            : "Receba diretamente, sem comissões por pedido."}
        </h3>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-stretch gap-3 @min-[520px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col rounded-lg border border-border bg-muted/30 p-4 @min-[520px]:p-5">
            <h4 className="text-sm font-semibold text-muted-foreground">Nas plataformas</h4>
            <p className="mt-3 font-display text-2xl font-bold @min-[520px]:text-3xl">{eur(r.current)}</p>
            <p className="text-xs text-muted-foreground">Preço para o cliente</p>
            <div className="mt-auto pt-5 text-sm">
              <p className="text-muted-foreground">Restaurante recebe</p>
              <p className="text-xl font-bold">{eur(r.netPerOrderPlatform)}</p>
              <p className="mt-1 text-xs text-muted-foreground">Após {pctFmt(calc.lossCommission)} de comissão</p>
            </div>
          </div>
          <ArrowRight
            aria-hidden="true"
            className="hidden h-6 w-6 self-center text-muted-foreground @min-[520px]:block"
          />
          <div
            className={`flex min-w-0 flex-col rounded-lg border p-4 @min-[520px]:p-5 ${benefit.showSaving || benefit.showGain ? "border-success/60 bg-success/5" : "border-border bg-card"}`}
          >
            <h4 className="text-sm font-semibold">No seu canal próprio</h4>
            <div className="mt-3">
              {benefit.showSaving && <del className="text-sm text-muted-foreground">{eur(r.current)}</del>}
              <p
                className={`font-display text-3xl font-bold @min-[520px]:text-4xl ${benefit.showSaving ? "text-success" : "text-foreground"}`}
              >
                {eur(r.final)}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              Preço final SQV{calc.discount > 0 ? ` · promoção de ${calc.discount}%` : ""}
            </p>
            <div className="mt-auto pt-5 text-sm">
              <p className="text-muted-foreground">Restaurante recebe</p>
              <p className={`text-xl font-bold ${benefit.showGain ? "text-success" : "text-foreground"}`}>
                {eur(r.netPerOrderSqv)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Sem comissão por pedido</p>
            </div>
          </div>
        </div>
        <div aria-live="polite" aria-atomic="true" className="mt-5 space-y-3">
          {benefit.showSaving && (
            <div className="border-l-4 border-success pl-4">
              <p className="text-sm font-semibold text-success">Cliente poupa por pedido</p>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-display text-4xl font-bold text-success">
                <span>{eur(r.vsCurrent.eur)}</span>
                <span className="text-2xl">({pctFmt(r.vsCurrent.pct)})</span>
              </p>
            </div>
          )}
          {benefit.showGain && (
            <p className="flex items-start gap-2 text-lg font-semibold text-success">
              <TrendingUp aria-hidden="true" className="mt-1 h-5 w-5 shrink-0" /> Você recebe +
              {eur(benefit.restaurantGain)} por pedido
            </p>
          )}
          {!benefit.keepsRevenue && (
            <p className="text-sm text-caution">
              Neste cenário, recebe menos {eur(-benefit.restaurantGain)} por pedido do que nas plataformas. Reveja o
              preço ou a promoção.
            </p>
          )}
          {benefit.showSaving && (
            <p className="text-sm italic text-muted-foreground">
              “Encomende diretamente e poupe {eur(r.vsCurrent.eur)} em cada pedido.”
            </p>
          )}
        </div>
        <details className="mt-5 border-t border-border pt-3">
          <summary className="cursor-pointer text-sm font-medium text-muted-foreground">Ver detalhe técnico</summary>
          <dl className="mt-3 grid gap-3 text-sm @min-[520px]:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Preço na carta</dt>
              <dd className="font-semibold">{eur(r.menu)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Preço recomendado nas plataformas para compensar a comissão</dt>
              <dd className="font-semibold">{eur(r.recommended)}</dd>
            </div>
          </dl>
        </details>
        <p className="mt-3 text-xs text-muted-foreground">
          Valores sem IVA. Receita por pedido antes dos restantes custos operacionais.
        </p>
      </section>
      <section className="border-t border-border pt-6 @min-[760px]:col-span-2">
        <h3 className="font-display text-2xl font-bold">Dicas estratégicas</h3>
        <div className="mt-3 grid gap-3 @min-[760px]:grid-cols-2">
          {r.tips.map((t, i) => (
            <p key={t.text} className={`rounded-2xl border p-4 text-sm ${TONE[t.tone].box}`}>
              {i === 0 && !benefit.showSaving && t.tone === "good"
                ? "O canal próprio evita a comissão por pedido. Compare a receita recebida em cada canal antes dos restantes custos operacionais."
                : t.text}
            </p>
          ))}
        </div>
      </section>
    </div>
  );
}

function ProfitSlide({ calc: value, onCalc }: { calc: Calc; onCalc?: ((c: Calc) => void) | undefined }) {
  const calc = normalizeCalc(value);
  const p = computeProfit(calc);
  const on = (k: NumField) => (onCalc ? (v: number) => onCalc(normalizeCalc({ ...calc, [k]: v })) : undefined);
  const day = Math.ceil(p.breakEvenDay);
  return (
    <div className="space-y-10">
      <div className="grid h-full items-start gap-8 @min-[760px]:grid-cols-2">
        <div>
          <Kicker>Lucro do canal próprio</Kicker>
          <h2 className="mt-3 font-display text-4xl font-bold @min-[760px]:text-5xl">
            Quanto ganha com cada pedido a mais?
          </h2>
          <p className="mt-4 text-muted-foreground">
            A renda paga-se em euros. Depois de cobrir os custos fixos, cada refeição vendida a quem está em casa é
            lucro.
          </p>
          <div className="mt-8 space-y-5">
            <NumberField
              label="Custos fixos mensais (renda, salários, luz, água...)"
              suffix="€"
              value={calc.fixedCosts}
              min={0}
              max={Math.max(30000, calc.fixedCosts)}
              step={100}
              onChange={on("fixedCosts")}
            />
            <NumberField
              label="Ticket médio por cliente (sem IVA)"
              suffix="€"
              value={calc.avgTicket}
              min={1}
              max={Math.max(60, calc.avgTicket)}
              step={0.5}
              onChange={
                onCalc ? (v) => onCalc(normalizeCalc({ ...calc, avgTicket: v, avgTicketIndependent: true })) : undefined
              }
            />
            <NumberField
              label="Food cost (ingredientes)"
              suffix="%"
              value={calc.foodCost}
              min={0}
              max={90}
              step={1}
              onChange={on("foodCost")}
            />
            <NumberField
              label="Dias abertos por mês"
              suffix=""
              value={calc.openDays}
              min={1}
              max={31}
              step={1}
              onChange={on("openDays")}
            />
            <NumberField
              label="Pedidos a mais por dia no canal próprio"
              suffix=""
              value={calc.extraOrders}
              min={0}
              max={Math.max(100, calc.extraOrders)}
              step={1}
              onChange={on("extraOrders")}
            />
            <NumberField
              label="Valor a mais por pedido (sobremesa, bebida...)"
              suffix="€"
              value={calc.upsell}
              min={0}
              max={Math.max(10, calc.upsell)}
              step={0.5}
              onChange={on("upsell")}
            />
          </div>
        </div>
        <div className="space-y-4">
          <div className="rounded-3xl border border-border bg-card/80 p-6">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Ponto de equilíbrio</p>
            <p className="mt-1 font-display text-4xl font-bold">{day} refeições/dia</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Cada refeição deixa {eur(p.margin)} depois dos ingredientes. São precisas{" "}
              {Math.ceil(p.breakEvenMonth).toLocaleString("pt-PT")} refeições/mês só para pagar as contas. Daí para
              cima, a casa ganha.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Se cada cliente deixar menos 1 €, já são precisas {Math.ceil(p.breakEvenDayMinus1)} refeições/dia.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Pedidos a mais / mês" value={p.extraMonthlyOrders.toLocaleString("pt-PT")} />
            <Stat label="Faturação adicional / mês" value={eur(p.extraRevenue)} />
            <Stat label="Margem dos pedidos a mais" value={eur(p.extraProfit)} />
            <Stat label="Margem do valor a mais" value={eur(p.upsellProfit)} />
          </div>
          <div className="rounded-2xl bg-primary p-6 text-primary-foreground">
            <p className="text-sm font-semibold uppercase tracking-widest opacity-80">Lucro adicional / mês</p>
            <p className="mt-1 break-words font-display text-4xl font-bold">{eur(p.total)}</p>
            <p className="mt-3 flex items-start gap-2 text-lg font-semibold">
              <TrendingUp className="mt-1 h-5 w-5 shrink-0" /> {eur(p.annual)} por ano (indicativo)
            </p>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Os custos fixos já estão cobertos pelas vendas atuais, por isso a margem dos pedidos a mais fica para o
            restaurante. Lembre-se: um desconto de 20% num prato que deixa 12 € reduz o que sobra em 1/3. Valores sem
            IVA, indicativos.
          </p>
        </div>
      </div>
      <MarkupBlock calc={calc} onCalc={onCalc} />
    </div>
  );
}

const MARKUP_MSG: Record<Tone, string> = {
  good: "Preço bem calculado: o produto deixa margem saudável no canal próprio e continua a dar lucro nas plataformas.",
  fair: "Atenção: a margem está aceitável, mas apertada. Nas plataformas sobra pouco depois da comissão.",
  warn: "Margem apertada: o custo pesa demasiado no preço. Reveja o preço de venda, sobretudo nas plataformas.",
  bad: "Prejuízo disfarçado: com a comissão das plataformas este produto não paga o próprio custo.",
};

function MarkupBlock({ calc, onCalc }: { calc: Calc; onCalc?: ((c: Calc) => void) | undefined }) {
  const m = computeMarkup(calc);
  const on = (k: NumField) => (onCalc ? (v: number) => onCalc(normalizeCalc({ ...calc, [k]: v })) : undefined);
  const pc = (n: number) => `${n.toLocaleString("pt-PT", { maximumFractionDigits: 1 })}%`;
  const channels = [
    {
      name: "Carta / SQV",
      price: m.sale,
      net: m.sale,
      profit: m.profit,
      margin: m.marginPct,
      markup: m.markupPct,
      loss: m.ownLoss,
    },
    {
      name: "Marketplaces",
      price: m.platformSale,
      net: m.platformNet,
      profit: m.platformProfit,
      margin: m.platformMarginPct,
      markup: m.platformMarkupPct,
      loss: m.platformLoss,
    },
  ];
  return (
    <section className="border-t border-border pt-8" aria-label="Margem x Markup">
      <Kicker>Margem x Markup</Kicker>
      <h3 className="mt-2 font-display text-2xl font-bold">Rentabilidade por produto</h3>
      <div className="mt-6 grid gap-5 @min-[760px]:grid-cols-3">
        <NumberField
          label="Preço de compra (Food Cost)"
          suffix="€"
          value={m.cost}
          min={0}
          max={Math.max(50, m.cost)}
          step={0.1}
          onChange={on("costPrice")}
        />
        <NumberField
          label="Preço na carta / SQV"
          suffix="€"
          value={m.sale}
          min={0}
          max={Math.max(100, m.sale)}
          step={0.1}
          onChange={on("salePrice")}
        />
        <NumberField
          label="Preço nos marketplaces"
          suffix="€"
          value={m.platformSale}
          min={0}
          max={Math.max(100, m.platformSale)}
          step={0.1}
          onChange={
            onCalc
              ? (v) => onCalc(normalizeCalc({ ...calc, unitPlatformPrice: v, unitPlatformIndependent: true }))
              : undefined
          }
        />
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Comissão dos marketplaces">
        <span className="mr-2 text-sm text-muted-foreground">Comissão: {pc(calc.commission)}</span>
        {[15, 20, 25, 30, 35].map((v) => (
          <Button
            key={v}
            size="sm"
            variant={calc.commission === v ? "default" : "outline"}
            aria-pressed={calc.commission === v}
            disabled={!onCalc}
            onClick={() => onCalc?.(withCommission(calc, v))}
          >
            {v}%
          </Button>
        ))}
      </div>
      <div className="mt-6 grid gap-4 @min-[760px]:grid-cols-2">
        {channels.map((ch) => (
          <div key={ch.name} className="min-w-0 rounded-lg border border-border bg-card/60 p-5">
            <h4 className="font-display text-lg font-bold">{ch.name}</h4>
            <dl className="mt-4 space-y-2 text-sm">
              {[
                ["Preço de venda", eur(ch.price)],
                ["Recebido após comissão", eur(ch.net)],
                ["Custo do produto", eur(m.cost)],
                ["Lucro bruto unitário", eur(ch.profit)],
                ["Margem sobre o preço de venda", ch.price > 0 ? pc(ch.margin) : "—"],
                ["Markup sobre o custo", m.cost > 0 ? pc(ch.markup) : "—"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-border/50 pb-2"
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd
                    className={`font-semibold ${label === "Lucro bruto unitário" && ch.loss ? "text-destructive" : ""}`}
                  >
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            {ch.loss && (
              <p role="alert" className="mt-4 flex items-center gap-2 font-semibold text-destructive">
                <AlertTriangle className="h-4 w-4 shrink-0" /> Prejuízo por unidade: {eur(-ch.profit)}
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2 border-y border-border py-4">
        <p className="text-sm text-muted-foreground">Preço nos marketplaces para igualar o lucro da carta</p>
        <p className="font-display text-2xl font-bold text-primary">{eur(m.equilibriumPrice)}</p>
      </div>
      <div className={`mt-5 rounded-lg border p-5 ${TONE[m.tone].box}`}>
        <p className={`font-semibold ${TONE[m.tone].text}`}>
          {m.ownLoss ? "Prejuízo no canal próprio: o preço da carta não cobre o custo do produto." : MARKUP_MSG[m.tone]}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Valores sem IVA. Lucro bruto após ingredientes e comissão; exclui embalagens, entregas, pagamentos e custos
          fixos. Margem calculada sobre o preço de venda; markup sobre o custo. Preço de equilíbrio indicativo, antes do
          arredondamento.
        </p>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-muted/60 p-4">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 break-words font-display text-xl font-bold">{value}</p>
    </div>
  );
}

/** S1 has no online store or app, so the direct-sales simulator gives way to this notice. */
function NoStoreNotice({ plans, onPlan }: { plans: DeckPlan[]; onPlan?: ((planId: string) => void) | undefined }) {
  return (
    <div className="flex h-full flex-col justify-center">
      <Kicker>Estratégia e poupança SQV</Kicker>
      <h2 className="mt-3 max-w-3xl font-display text-3xl font-bold sm:text-4xl">O plano S1 não inclui loja online.</h2>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        Caso pretenda ter Loja Online deverá escolher S2 ou S3.
      </p>
      {onPlan && (
        <div className="mt-8 flex flex-wrap gap-3">
          {plans
            .filter((p) => hasOnlineStore(p.id))
            .map((p) => (
              <Button key={p.id} size="lg" variant={p.id === "S3" ? "default" : "outline"} onClick={() => onPlan(p.id)}>
                Escolher {p.id}
              </Button>
            ))}
        </div>
      )}
    </div>
  );
}

function PlanSlide({
  upgraded,
  plan,
  plans,
  conditions,
  reason,
  extras,
  calc,
  setupTotal,
  answers,
  restaurant,
  contactName,
  structure,
  suggested,
  wantedReservations,
  onPlan,
  onAnswers,
  leftOut,
  declined,
  onInclude,
}: {
  upgraded: boolean;
  leftOut: ServiceTopic[];
  declined: (topic: ServiceTopic) => boolean;
  onInclude?: ((topic: ServiceTopic, include: boolean) => void) | undefined;
  plan: DeckPlan | null;
  plans: DeckPlan[];
  conditions: string | null;
  reason: string | null;
  extras: DeckExtra[];
  calc: Calc;
  setupTotal?: number | undefined;
  answers: Answers;
  restaurant: string | null;
  contactName?: string | null | undefined;
  structure?: BusinessStructure | undefined;
  suggested: string | null;
  wantedReservations: string[];
  onPlan?: ((planId: string) => void) | undefined;
  onAnswers?: ((patch: Answers) => void) | undefined;
}) {
  const group = !!plan;
  const intro = onPlan
    ? `${suggested ? `Sugerimos o ${suggested} com base nas suas respostas. ` : ""}Escolha o plano que melhor se adapta a si: o orçamento atualiza automaticamente.`
    : reason;
  // Only for a lead who uses a reservations service today: what the add-on would cost next to S3.
  const upgrade =
    plan?.id === "S2" && answers["reservas.servico_ativo"] === "sim"
      ? reservationUpgrade(calc, wantedReservations, plans, extras)
      : null;
  const gain = upgraded ? reservationUpgrade(calc, calc.reservationLocations, plans, extras) : null;
  return (
    <div className="space-y-8">
      <header>
        <Kicker>Planos e preços</Kicker>
        <h2 className="mt-3 font-display text-3xl font-bold sm:text-4xl">Escolha o plano para o seu restaurante</h2>
        {intro && <p className="mt-3 max-w-3xl text-sm text-muted-foreground">{intro}</p>}
      </header>
      <div id="planos" className="scroll-mt-6">
        <PlanComparison
          plans={plans}
          recommendedId={suggested}
          conditions={conditions}
          selectedId={plan?.id ?? null}
          onSelect={onPlan ? (p) => onPlan(p.id) : undefined}
        />
      </div>
      {upgraded && plan?.id === "S3" && (
        <p className="border-l-2 border-primary pl-4 text-sm" role="note">
          Como quer incluir Reservas, o seu orçamento passa para o S3, que já as inclui
          {gain ? (
            <>
              : <span className="font-semibold text-success">obtém uma mais-valia de {eur(gain.saving)}/mês</span> ao
              optar por este plano desde o início
            </>
          ) : (
            ""
          )}
          . Para ficar no S2, retire as Reservas do orçamento.
        </p>
      )}
      {upgrade && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-primary pl-4 text-sm"
          role="note"
        >
          <p className="min-w-0">
            Com o S2 + Sistema de Reservas pagaria {eur(upgrade.withAddon)}/mês. Com o S3, que já inclui reservas, paga{" "}
            {eur(upgrade.bundled)}/mês:{" "}
            <span className="font-semibold text-success">poupa {eur(upgrade.saving)}/mês</span>.
          </p>
          {onPlan && (
            <Button size="sm" variant="outline" onClick={() => onPlan("S3")}>
              Mudar para S3
            </Button>
          )}
        </div>
      )}
      {plan && <ServiceComparison answers={answers} calc={calc} plan={plan} extras={extras} plans={plans} />}
      {leftOut.length > 0 && (
        <section
          className="space-y-2 border-t border-border pt-6 text-sm text-muted-foreground"
          aria-label="Serviços vistos e não incluídos"
        >
          {leftOut.map((topic) => (
            <div key={topic} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p>{SERVICE_NAME[topic]}: não incluído</p>
              {onInclude && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => onInclude(topic, true)}
                >
                  Incluir no orçamento
                </Button>
              )}
            </div>
          ))}
          {plan?.id === "S3" && leftOut.includes("reservas") && declined("reservas") && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1" role="note">
              <p className="min-w-0">{S3_WITHOUT_RESERVATIONS}</p>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0"
                onClick={() => document.getElementById("planos")?.scrollIntoView({ behavior: "smooth" })}
              >
                Ver S2
              </Button>
            </div>
          )}
        </section>
      )}
      {group && plan && (
        <section className="border-t border-border pt-8" aria-label="Orçamento por empresa">
          <GroupBudget
            plan={plan}
            recommended={plan.id === suggested}
            reason={onPlan ? null : reason}
            extras={extras}
            calc={calc}
            setupTotal={setupTotal}
            restaurant={restaurant}
            contactName={contactName}
            answers={answers}
            onInclude={onInclude}
            included={(topic) => (topic === "mesa" ? calc.qrLocations : calc.reservationLocations).length > 0}
            onAnswers={onAnswers}
          />
        </section>
      )}
      {plan && (
        <BudgetActions
          restaurant={restaurant}
          plan={plan}
          extras={extras}
          calc={calc}
          setupTotal={setupTotal}
          structure={structure}
          answers={answers}
        />
      )}
      {!group && extras.length > 0 && (
        <section className="border-t border-border pt-6">
          <h3 className="font-display text-xl font-semibold">Serviços adicionais</h3>
          <ExtraCatalog extras={extras} />
          {plan && <ExpansionNote plan={plan} extras={extras} />}
        </section>
      )}
    </div>
  );
}

const EXTRA_UNITS: Record<string, string> = {
  mesa: "/mês",
  multi: "/mês por loja adicional",
  qr_multi: "/mês por morada adicional",
  fotos: "pagamento único",
};
const EXTRA_NAMES: Record<string, string> = { multi: "SQV Multi" };
function ExtrasBlock({
  extras,
  plan,
  restaurant,
  contactName,
  answers = {},
  onInclude,
  included,
  onAnswers,
}: {
  extras: DeckExtra[];
  plan?: DeckPlan | null;
  restaurant?: string | null | undefined;
  contactName?: string | null | undefined;
  answers?: Answers | undefined;
  onInclude?: ((topic: ServiceTopic, include: boolean) => void) | undefined;
  included?: ((topic: ServiceTopic) => boolean) | undefined;
  onAnswers?: ((patch: Answers) => void) | undefined;
}) {
  if (!extras.length) return null;

  const rawName = contactName || answers["contact_name"] || answers["nome"] || restaurant || "o seu restaurante";
  const clientName = rawName === "o seu restaurante" ? "O seu restaurante" : rawName;
  const address = typeof answers["morada"] === "string" ? answers["morada"] : undefined;

  const isBundled = (extraId: string) => extraId === "reservas" && reservationsBundled(plan?.id);

  const isPromo = (e: DeckExtra) => {
    if (!e.is_promo) return false;
    if (e.id === "fotos" && isIslandPostalCode(address)) return false;
    return true;
  };

  const isIslandRestricted = (e: DeckExtra) => e.id === "fotos" && isIslandPostalCode(address);

  const isSelected = (e: DeckExtra) => {
    if (isBundled(e.id)) return true;
    if (isPromo(e)) return true;
    if (e.id === "mesa") {
      if (answers["mesa.jornada"] === "sim") return true;
      if (answers["mesa.jornada"] === "nao") return false;
      return included ? included("mesa") : false;
    }
    if (e.id === "reservas") {
      if (answers["reservas.jornada"] === "sim") return true;
      if (answers["reservas.jornada"] === "nao") return false;
      return included ? included("reservas") : false;
    }
    return answers[`extra.${e.id}`] === "sim";
  };

  const canToggle = (e: DeckExtra) => {
    if (isBundled(e.id) || isPromo(e)) return false;
    if (e.id === "mesa" || e.id === "reservas") return !!onInclude;
    return !!onAnswers;
  };

  const handleToggle = (e: DeckExtra) => {
    if (!canToggle(e)) return;
    const currentlySelected = isSelected(e);
    if (e.id === "mesa" && onInclude) {
      onInclude("mesa", !currentlySelected);
    } else if (e.id === "reservas" && onInclude) {
      onInclude("reservas", !currentlySelected);
    } else if (onAnswers) {
      onAnswers({ [`extra.${e.id}`]: currentlySelected ? "nao" : "sim" });
    }
  };

  const hasAnyPromo = extras.some((e) => isPromo(e));

  return (
    <div className="mt-8">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Serviços adicionais</p>
        <p className="text-sm font-medium text-foreground">
          {clientName}, deseja adicionar serviços adicionais ao seu orçamento personalizado?
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {extras.map((e) => {
          const bundled = isBundled(e.id);
          const promo = isPromo(e);
          const checked = isSelected(e);
          const interactive = canToggle(e);

          return (
            <div
              key={e.id}
              role={interactive ? "button" : undefined}
              tabIndex={interactive ? 0 : undefined}
              onClick={() => interactive && handleToggle(e)}
              onKeyDown={(ev) => {
                if (interactive && (ev.key === "Enter" || ev.key === " ")) {
                  ev.preventDefault();
                  handleToggle(e);
                }
              }}
              className={`relative flex flex-col justify-between rounded-xl border p-4 transition-all ${
                promo
                  ? "border-success/40 bg-success/5 shadow-sm"
                  : checked
                    ? "border-primary bg-primary/10 shadow-sm"
                    : "border-border bg-card/60 hover:border-border/80"
              } ${interactive ? "cursor-pointer select-none" : ""}`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">{EXTRA_NAMES[e.id] ?? e.name}</p>
                {promo ? (
                  <span className="rounded bg-success/20 px-2 py-0.5 text-xs font-semibold text-success">
                    OFERTA no 1.º ano
                  </span>
                ) : (
                  (interactive || bundled) && (
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={bundled || !interactive}
                      onChange={() => interactive && handleToggle(e)}
                      onClick={(ev) => ev.stopPropagation()}
                      aria-label={`Incluir ${EXTRA_NAMES[e.id] ?? e.name}`}
                      className="mt-1 h-4 w-4 rounded border-border text-primary focus:ring-primary"
                    />
                  )
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1">
                {promo ? (
                  <p className="text-sm font-semibold text-success">
                    <span className="mr-2 text-xs text-muted-foreground line-through">
                      {e.price != null ? eur(e.price) : ""}
                    </span>
                    0,00 €
                  </p>
                ) : (
                  <p className="text-sm text-primary">
                    {e.price != null ? `${eur(e.price)} ${EXTRA_UNITS[e.id] ?? e.unit ?? ""}` : ""}
                  </p>
                )}
                {bundled && (
                  <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                    Incluído no {plan?.id} (0,00 €)
                  </span>
                )}
                {isIslandRestricted(e) && (
                  <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    Exclusivo Portugal Continental
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {hasAnyPromo && (
        <p className="mt-2 text-xs text-muted-foreground">
          Oferta válida durante o 1.º ano de contrato (contrato anual, sem fidelização obrigatória).
        </p>
      )}
      {plan && <ExpansionNote plan={plan} extras={extras} />}
    </div>
  );
}

function ExpansionNote({ plan, extras }: { plan: DeckPlan; extras: DeckExtra[] }) {
  const store = findStoreExtra(extras)?.price;
  return (
    <div className="mt-4 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
      <p className="font-semibold text-foreground">Crescer mais tarde, na mesma app</p>
      {store != null && (
        <p className="mt-1">Novo restaurante físico ou marca virtual no mesmo NIF: +{eur(store)}/mês cada.</p>
      )}
      {plan.setup_fee != null && plan.monthly != null && (
        <p className="mt-1">
          Novo NIF / empresa: adesão {eur(plan.setup_fee)} + {eur(plan.monthly)}/mês no 1.º restaurante físico
          {store != null ? `, depois +${eur(store)}/mês por cada ponto de venda adicional` : ""}. Backoffice e faturação
          separados.
        </p>
      )}
      <p className="mt-1">Valores sem IVA.</p>
    </div>
  );
}

function GroupBudget({
  plan,
  recommended,
  reason,
  extras,
  calc,
  setupTotal,
  restaurant,
  contactName,
  answers,
  onInclude,
  included,
  onAnswers,
}: {
  plan: DeckPlan;
  recommended: boolean;
  reason: string | null;
  extras: DeckExtra[];
  calc: Calc;
  setupTotal?: number | undefined;
  restaurant?: string | null | undefined;
  contactName?: string | null | undefined;
  answers?: Answers | undefined;
  onInclude?: ((topic: ServiceTopic, include: boolean) => void) | undefined;
  included?: ((topic: ServiceTopic) => boolean) | undefined;
  onAnswers?: ((patch: Answers) => void) | undefined;
}) {
  const computed = computeConfiguredBudget(calc, plan, extras);
  const b = { ...computed, setupTotal: setupTotal ?? computed.setupTotal };
  const multi = b.nifCount > 1;
  return (
    <div className="grid h-full items-start gap-8 lg:grid-cols-[0.9fr_1.1fr]">
      <div>
        <Kicker>{recommended ? "Plano recomendado" : "Plano escolhido"} · orçamento</Kicker>
        <h2 className="mt-3 font-display text-5xl font-bold tracking-tight">
          {plan.id} · {plan.name}
        </h2>
        {reason && <p className="mt-5 max-w-xl text-lg text-muted-foreground">{reason}</p>}
        <ul className="mt-6 space-y-3">
          {plan.features.map((f) => (
            <li key={f} className="flex gap-3">
              <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              {f}
            </li>
          ))}
          <li className="flex gap-3">
            <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            0% por pedido e por reserva
          </li>
        </ul>
        <ExtrasBlock
          extras={extras}
          plan={plan}
          restaurant={restaurant}
          contactName={contactName}
          answers={answers}
          onInclude={onInclude}
          included={included}
          onAnswers={onAnswers}
        />
      </div>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {b.groups.map((g) => (
            <div key={g.nif} className="rounded-3xl border border-primary/50 bg-card p-6 shadow-[var(--shadow-glow)]">
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                NIF {g.nif} · {compositionLabel(g.locations, g.brands)}
              </p>
              <p className="mt-2 break-words font-display text-3xl font-bold">
                {eur(g.total)} <span className="text-sm font-normal text-muted-foreground">/ mês</span>
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Total {multi ? `NIF ${g.nif}` : ""}: {eur(g.total)}/mês ·{" "}
                {countLabel(g.locations + g.brands, "ponto de venda incluído", "pontos de venda incluídos")}
              </p>
              <dl className="mt-4 space-y-1 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <dt>Plano + restaurantes físicos</dt>
                  <dd>{eur(g.base)}</dd>
                </div>
                {g.brands > 0 && (
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt>{brandRowLabel(g.brands)}</dt>
                    <dd>{eur(g.brandCost)}</dd>
                  </div>
                )}
                {g.qr > 0 && (
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt>QR Code · {physicalLabel(g.qr)}</dt>
                    <dd>{eur(g.qrCost)}</dd>
                  </div>
                )}
                {g.reservations > 0 && (
                  <div className="flex flex-wrap justify-between gap-2">
                    <dt>Reservas · {physicalLabel(g.reservations)}</dt>
                    <dd>{g.reservationCost > 0 ? eur(g.reservationCost) : "Incluído no plano"}</dd>
                  </div>
                )}
              </dl>
            </div>
          ))}
        </div>
        <div className="rounded-3xl border border-border bg-card/80 p-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {BUDGET_SUMMARY_TITLE}
          </p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted-foreground">Taxa de Adesão única</dt>
              <dd className="font-semibold">{eur(b.setupTotal)}</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted-foreground">Investimento mensal global</dt>
              <dd className="font-semibold">{eur(b.monthlyTotal)} / mês (+ IVA)</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-3">
              <dt className="text-muted-foreground">{AVERAGE_LABEL}</dt>
              <dd className="font-display text-lg font-bold text-primary">{eur(b.averagePerLocation)} / mês</dd>
            </div>
          </dl>
          {b.missingPrices.length > 0 && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              Orçamento incompleto: preços por confirmar para {b.missingPrices.join(", ")}.
            </p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">{storefrontNote(b)}</p>
        </div>
      </div>
    </div>
  );
}

function Closing({ data, name, onJoin }: { data: DeckData; name: string; onJoin?: (() => void) | undefined }) {
  const solutions = data.modules.map((m) => interpolateText(m.title, name) ?? m.title);
  const budget = data.plan ? computeConfiguredBudget(data.calc, data.plan, data.extras) : null;
  return (
    <div className="relative flex h-full flex-col justify-center">
      <div className="pointer-events-none absolute -right-20 top-0 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
      <Kicker>{name}</Kicker>
      <h2 className="mt-4 max-w-4xl font-display text-5xl font-bold leading-[1.05] tracking-tight md:text-6xl">
        Está na altura de vender no seu próprio canal.
      </h2>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        <Box title="Desafios identificados" items={data.needs.map(needLabel)} />
        <Box title="Soluções apresentadas" items={solutions} />
        <div className="rounded-2xl border border-border bg-card/70 p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {data.plan && data.suggestedPlan && data.plan.id !== data.suggestedPlan
              ? "Plano escolhido"
              : "Plano recomendado"}
          </p>
          {data.plan ? (
            <>
              <p className="mt-2 font-display text-2xl font-bold">
                {data.plan.id} · {data.plan.name}
              </p>
              <p className="mt-1 text-primary">
                {eur(budget?.monthlyTotal ?? data.plan.monthly)}/mês · adesão{" "}
                {eur(data.setupTotal ?? budget?.setupTotal ?? data.plan.setup_fee)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Valores sem IVA</p>
            </>
          ) : (
            <p className="mt-2 text-muted-foreground">A definir com o consultor.</p>
          )}
        </div>
      </div>
      <div className="mt-8 grid gap-3 md:grid-cols-3">
        {[
          "Faça a adesão online, em até 3x sem juros",
          "Envie o menu — nós criamos a loja, a app e as zonas",
          "Comece a vender em 8 a 15 dias úteis, sem comissões",
        ].map((s, i) => (
          <div key={s} className="flex items-center gap-3 text-muted-foreground">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary font-bold text-primary-foreground">
              {i + 1}
            </span>
            {s}
          </div>
        ))}
      </div>
      <div className="mt-10">
        <a
          href={data.registerUrl}
          target="_blank"
          rel="noreferrer"
          onClick={onJoin}
          className="inline-flex items-center gap-3 rounded-full bg-primary px-10 py-5 font-display text-xl font-bold uppercase tracking-wide text-primary-foreground shadow-[var(--shadow-glow)] transition hover:scale-[1.02]"
        >
          Iniciar adesão ao SQV <ArrowUpRight className="h-6 w-6" />
        </a>
      </div>
    </div>
  );
}

function Box({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-2xl border border-border bg-card/70 p-5">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{title}</p>
      <ul className="mt-3 space-y-1.5 text-sm">
        {items.slice(0, 6).map((i) => (
          <li key={i} className="flex gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            {i}
          </li>
        ))}
      </ul>
    </div>
  );
}
