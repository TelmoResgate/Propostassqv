// Domain constants and pure rules for SQV Sales Studio.

export type BillingPeriod = "monthly" | "quarterly";
/** Display the validated catalog amount; never recalculate rounded quarterly prices. */
export function billingPrice(
  plan: { monthly: number | null; quarterly: number | null },
  period: BillingPeriod,
): number | null {
  return period === "quarterly" ? plan.quarterly : plan.monthly;
}

export const SERVICES = [
  { id: "delivery", label: "Delivery" },
  { id: "takeaway", label: "Takeaway" },
  { id: "sala", label: "Restauração presencial" },
  { id: "reservas", label: "Reservas" },
  { id: "mesa", label: "Pedidos na mesa" },
];

export const CHANNELS = [
  "Uber Eats",
  "Glovo",
  "Bolt",
  "Outros marketplaces",
  "Website próprio",
  "App própria",
  "WhatsApp",
  "Telefone",
  "Pedidos presenciais",
];

export const CUISINE_TYPES = [
  "Restaurante",
  "Pizzaria",
  "Sushi",
  "Hamburgueria",
  "Churrasqueira",
  "Café / Pastelaria",
  "Take-away",
  "Grupo de restauração",
  "Outro",
];

export const SPECIAL_SLIDES = {
  intro: "Desafios do restaurante",
  numeros: "Os seus números",
  oportunidade: "Novo canal de vendas",
  calculadora: "Preços nas plataformas",
  estrategia: "Estratégia e poupança SQV",
  lucro: "Lucro do canal próprio",
  testemunhos: "Testemunhos",
  ficou_por_ver: "Ficou por ver",
  plano: "Plano recomendado",
  servicos: "Serviços atuais",
  fim: "Conclusão e adesão",
} as const;

export const NEEDS = [
  { id: "comissoes", label: "Reduzir comissões dos marketplaces" },
  { id: "encomendas_diretas", label: "Aumentar encomendas diretas" },
  { id: "website", label: "Criar um website próprio" },
  { id: "app", label: "Ter uma app com a marca do restaurante" },
  { id: "fidelizacao", label: "Melhorar a fidelização" },
  { id: "frequencia", label: "Aumentar a frequência de compra" },
  { id: "marketing", label: "Criar campanhas de marketing" },
  { id: "gestao", label: "Simplificar a gestão das encomendas" },
  { id: "entregas", label: "Melhorar as entregas" },
  { id: "reservas", label: "Gerir reservas" },
  { id: "qr_mesa", label: "Implementar QR Code nas mesas" },
  { id: "multi", label: "Gerir vários estabelecimentos" },
  { id: "analise", label: "Analisar vendas e rentabilidade" },
] as const;

export const needLabel = (id: string) => NEEDS.find((n) => n.id === id)?.label ?? id;

export const LEAD_STATUSES = [
  { id: "nova", label: "Nova Lead" },
  { id: "link_enviado", label: "Apresentação Enviada" },
  { id: "acompanhamento", label: "Em Acompanhamento" },
  { id: "agendada", label: "Reunião Agendada" },
  { id: "realizada", label: "Reunião Realizada" },
  { id: "proposta", label: "Proposta Apresentada" },
  { id: "confirmada", label: "Adesão Confirmada" },
  { id: "nao_avancou", label: "Não Avançou" },
];
export const statusLabel = (id: string) => LEAD_STATUSES.find((s) => s.id === id)?.label ?? id;

export const CONFIRMED_STATUS = "confirmada";

/** A lead row narrowed to what the adherence metric needs. */
export type AdherenceLead = { id: string; status: string; updated_at: string };
/** An activity row narrowed to what the adherence metric needs. */
export type AdherenceActivity = {
  lead_id: string | null;
  type: string;
  description: string | null;
  created_at: string;
};

/**
 * When a lead's membership was confirmed.
 * The status change is recorded as an activity, so that moment wins over `updated_at`,
 * which moves on every later edit to the lead.
 */
export function confirmedAt(lead: AdherenceLead, activities: AdherenceActivity[]): string | null {
  if (lead.status !== CONFIRMED_STATUS) return null;
  const marker = `Estado alterado para ${statusLabel(CONFIRMED_STATUS)}`;
  const moments = activities
    .filter((a) => a.lead_id === lead.id && a.type === "estado" && a.description === marker)
    .map((a) => a.created_at)
    .sort();
  return moments[moments.length - 1] ?? lead.updated_at;
}

/** Confirmed memberships this month, last month and all time — the north-star metric. */
export function adherenceByMonth(
  leads: AdherenceLead[],
  activities: AdherenceActivity[],
  now: Date = new Date(),
): { thisMonth: number; lastMonth: number; total: number } {
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const current = key(now);
  const previous = key(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  let thisMonth = 0;
  let lastMonth = 0;
  let total = 0;
  for (const lead of leads) {
    const at = confirmedAt(lead, activities);
    if (!at) continue;
    total += 1;
    const month = key(new Date(at));
    if (month === current) thisMonth += 1;
    else if (month === previous) lastMonth += 1;
  }
  return { thisMonth, lastMonth, total };
}

// Fixed slides that wrap the library modules in every deck.
export const SPECIAL_SLIDES = {
  intro: "Desafios do restaurante",
  numeros: "Os seus números",
  oportunidade: "Novo canal de vendas",
  calculadora: "Preços nas plataformas",
  estrategia: "Estratégia e poupança SQV",
  lucro: "Lucro do canal próprio",
  testemunhos: "Testemunhos",
  plano: "Plano recomendado",
  servicos: "Serviços atuais",
  fim: "Conclusão e adesão",
} as const;
export type SpecialSlide = keyof typeof SPECIAL_SLIDES;
export const isSpecial = (id: string): id is SpecialSlide => id in SPECIAL_SLIDES;

type ModuleLite = { id: string; needs: string[]; sort: number; active: boolean };

export function recommendModules(
  needs: string[],
  services: string[],
  numLocations: number,
  modules: ModuleLite[],
): string[] {
  void services;
  void numLocations;
  const picked = modules
    .filter((m) => m.active)
    .sort((a, b) => {
      const aMatch = (a.needs ?? []).some((n) => needs.includes(n)) ? 0 : 1;
      const bMatch = (b.needs ?? []).some((n) => needs.includes(n)) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.sort - b.sort;
    })
    .map((m) => m.id);
  return ["intro", ...picked, "calculadora", "estrategia", "lucro", "plano", "fim"];
}

const ORDER_NEEDS = [
  "comissoes",
  "encomendas_diretas",
  "app",
  "fidelizacao",
  "frequencia",
  "marketing",
  "gestao",
  "entregas",
];

export function recommendPlan(needs: string[], services: string[]): { plan: "S1" | "S2" | "S3"; reason: string } {
  const orders =
    needs.some((x) => ORDER_NEEDS.includes(x)) || services.includes("delivery") || services.includes("takeaway");
  const reservations = needs.includes("reservas") || services.includes("reservas");
  if (orders && reservations)
    return {
      plan: "S3",
      reason:
        "Precisa de vender em delivery e takeaway no canal próprio e também de gerir reservas online — o S3 junta Loja Online, App e Reservas.",
    };
  if (orders)
    return {
      plan: "S2",
      reason:
        "A prioridade é delivery e takeaway no canal próprio, com loja online e app com a sua marca — é exatamente o S2.",
    };
  if (reservations || needs.includes("website"))
    return {
      plan: "S1",
      reason: "O foco é ter website próprio e reservas sem comissões — o S1 cobre essa necessidade.",
    };
  return {
    plan: "S2",
    reason: "O S2 é o ponto de partida para vender diretamente aos clientes, com loja online e app própria.",
  };
}

export type Calc = {
  revenue: number;
  commission: number;
  transfer: number;
  monthly: number;
  platformPrice: number;
  discount: number;
  additionalStores: number;
  /** Derived, never inputs: platformTicket mirrors orderTicket and menuTicket = orderTicket / (1 + platformMarkup). */
  menuTicket: number;
  platformTicket: number;
  lossCommission: number;
  orders: number;
  /** Average order value on the platforms: the one ticket every simulator starts from. */
  orderTicket: number;
  /** How much dearer (%) the platforms are than the menu; an SQV estimate until someone adjusts it. */
  platformMarkup: number;
  markupAdjusted: boolean;
  /** The profit slide's ticket follows orderTicket until it is edited there. */
  avgTicketIndependent: boolean;
  /** Locations per NIF, e.g. [2, 1] = NIF 1 with 2 locations, NIF 2 with 1. */
  nifs: number[];
  /** SQV sale price as % of the menu price (promotions apply on top of it). */
  sqvPrice: number;
  fixedCosts: number;
  avgTicket: number;
  foodCost: number;
  openDays: number;
  extraOrders: number;
  upsell: number;
  costPrice: number;
  salePrice: number;
  unitPlatformPrice: number;
  unitPlatformIndependent: boolean;
  structureConfirmed: boolean;
  virtualBrands: number[][];
  qrLocations: string[];
  reservationLocations: string[];
  setupDiscountCode: string;
  setupDiscountPct: number;
};

/** SQV estimate: restaurants already charge about 12,5% more on the platforms than on the menu. Never assume 0%. */
export const DEFAULT_PLATFORM_MARKUP = 12.5;
export const CALC_DEFAULTS: Calc = {
  revenue: 0,
  commission: 30,
  transfer: 30,
  monthly: 0,
  platformPrice: 100,
  discount: 0,
  additionalStores: 0,
  menuTicket: 20 / (1 + DEFAULT_PLATFORM_MARKUP / 100),
  platformTicket: 20,
  lossCommission: 30,
  orders: 0,
  orderTicket: 20,
  platformMarkup: DEFAULT_PLATFORM_MARKUP,
  markupAdjusted: false,
  avgTicketIndependent: false,
  nifs: [1],
  structureConfirmed: false,
  virtualBrands: [],
  qrLocations: [],
  reservationLocations: [],
  setupDiscountCode: "",
  setupDiscountPct: 0,
  sqvPrice: 100,
  fixedCosts: 9000,
  avgTicket: 20,
  foodCost: 30,
  openDays: 26,
  extraOrders: 10,
  upsell: 1,
  costPrice: 5,
  salePrice: 15,
  unitPlatformPrice: 15,
  unitPlatformIndependent: false,
};
export const CALC_LIMITS = {
  revenue: [0, Number.MAX_SAFE_INTEGER],
  commission: [0, 99],
  transfer: [0, 100],
  monthly: [0, Number.MAX_SAFE_INTEGER],
  platformPrice: [70, 150],
  discount: [0, 30],
  additionalStores: [0, 100],
  menuTicket: [0, 1000],
  platformTicket: [0, 1000],
  lossCommission: [0, 40],
  orders: [0, 100000],
  orderTicket: [0, 1000],
  platformMarkup: [0, 400],
  sqvPrice: [80, 150],
  fixedCosts: [0, 1000000],
  avgTicket: [1, 500],
  foodCost: [0, 90],
  openDays: [1, 31],
  extraOrders: [0, 1000],
  upsell: [0, 50],
  costPrice: [0, 1000],
  salePrice: [0, 2000],
  unitPlatformPrice: [0, 200000],
} as const;
type NumKey = keyof typeof CALC_LIMITS;

export function normalizeCalc(value: Partial<Calc> = {}): Calc {
  const result = { ...CALC_DEFAULTS };
  for (const key of Object.keys(CALC_LIMITS) as NumKey[]) {
    const v = value[key];
    const [min, max] = CALC_LIMITS[key];
    result[key] = typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : CALC_DEFAULTS[key];
  }
  result.additionalStores = Math.floor(result.additionalStores);
  const nifs = Array.isArray(value.nifs) ? value.nifs.filter((n) => typeof n === "number" && Number.isFinite(n)) : [];
  result.nifs = nifs.length
    ? nifs.slice(0, 50).map((n) => Math.max(1, Math.min(100, Math.floor(n))))
    : [1 + result.additionalStores];
  result.additionalStores = result.nifs.reduce((a, n) => a + n - 1, 0);
  result.structureConfirmed = value.structureConfirmed === true;
  result.unitPlatformIndependent = value.unitPlatformIndependent === true;
  const positive = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  if (typeof value.markupAdjusted === "boolean") {
    result.markupAdjusted = value.markupAdjusted;
    if (!result.markupAdjusted) result.platformMarkup = DEFAULT_PLATFORM_MARKUP;
  } else {
    // Scenarios saved before the single-ticket model held two prices: differing ones are a markup someone chose.
    const menu = positive(value.menuTicket),
      platform = positive(value.platformTicket);
    if (positive(value.orderTicket) == null && platform != null)
      result.orderTicket = Math.min(CALC_LIMITS.orderTicket[1], platform);
    result.markupAdjusted = menu != null && platform != null && menu !== platform;
    result.platformMarkup =
      result.markupAdjusted && menu != null && platform != null
        ? Math.max(CALC_LIMITS.platformMarkup[0], Math.min(CALC_LIMITS.platformMarkup[1], (platform / menu - 1) * 100))
        : DEFAULT_PLATFORM_MARKUP;
  }
  result.platformTicket = result.orderTicket;
  result.menuTicket = result.orderTicket / (1 + result.platformMarkup / 100);
  result.avgTicketIndependent =
    value.avgTicketIndependent === true ||
    (value.avgTicketIndependent === undefined && typeof value.avgTicket === "number");
  if (!result.avgTicketIndependent)
    result.avgTicket = Math.max(CALC_LIMITS.avgTicket[0], Math.min(CALC_LIMITS.avgTicket[1], result.orderTicket));
  if (!result.unitPlatformIndependent) result.unitPlatformPrice = result.salePrice;
  result.virtualBrands = result.nifs.map((n, i) =>
    Array.from({ length: n }, (_, j) => {
      const v = value.virtualBrands?.[i]?.[j];
      return typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(50, Math.floor(v))) : 0;
    }),
  );
  const ids = result.nifs.flatMap((n, i) => Array.from({ length: n }, (_, j) => `${i}:${j}`));
  result.qrLocations = Array.isArray(value.qrLocations) ? ids.filter((id) => value.qrLocations?.includes(id)) : [];
  result.reservationLocations = Array.isArray(value.reservationLocations)
    ? ids.filter((id) => value.reservationLocations?.includes(id))
    : [];
  result.setupDiscountCode = typeof value.setupDiscountCode === "string" ? value.setupDiscountCode : "";
  result.setupDiscountPct =
    typeof value.setupDiscountPct === "number" && Number.isFinite(value.setupDiscountPct)
      ? Math.max(0, Math.min(100, value.setupDiscountPct))
      : 0;
  return result;
}

/** Find the catalog extra that prices one additional location / virtual brand. */
export function findStoreExtra<T extends { id: string; name: string; unit: string | null }>(extras: T[]) {
  return extras.find((e) => e.id === "multi") ?? extras.find((e) => /SQV Multi|loja.*adicion/i.test(e.name));
}

/** Only S3 includes reservations; every other plan pays the reservations add-on. */
export const reservationsBundled = (planId: string | null | undefined) => planId === "S3";

/** QR Code and reservations are charged once per NIF, however many of its restaurants use them; further restaurants and virtual brands only add a Multi subscription. S3 bundles reservations. */
export function computeConfiguredBudget(
  value: Partial<Calc>,
  plan: { id: string; monthly: number | null; setup_fee: number | null },
  extras: { id: string; price: number | null; name: string; unit: string | null }[],
) {
  const c = normalizeCalc(value);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const price = (id: string) => extras.find((e) => e.id === id)?.price ?? 0;
  const store = findStoreExtra(extras)?.price ?? 0;
  const base = computeBudget(c.nifs, plan.monthly, plan.setup_fee, store);
  const groups = base.groups.map((g, i) => {
    const brands = c.virtualBrands[i]?.reduce((a, n) => a + n, 0) ?? 0;
    const qr = c.qrLocations.filter((id) => id.startsWith(`${i}:`)).length;
    const reservations = c.reservationLocations.filter((id) => id.startsWith(`${i}:`)).length;
    const brandCost = r2(brands * store);
    const qrCost = r2(qr ? price("mesa") : 0);
    const reservationCost = r2(reservations && !reservationsBundled(plan.id) ? price("reservas") : 0);
    const total = r2(g.total + brandCost + qrCost + reservationCost);
    return {
      ...g,
      brands,
      brandCost,
      qr,
      qrCost,
      reservations,
      reservationCost,
      base: g.total,
      total,
      perLocation: r2(total / g.locations),
    };
  });
  const monthlyTotal = r2(groups.reduce((a, g) => a + g.total, 0));
  const setupTotal = r2(base.setupTotal * (1 - c.setupDiscountPct / 100));
  const brands = groups.reduce((a, g) => a + g.brands, 0);
  const storefronts = base.locations + brands;
  return {
    ...base,
    groups,
    monthlyTotal,
    setupTotal,
    brands,
    storefronts,
    dailyPerStorefront: Math.ceil((monthlyTotal / storefronts / 30) * 100) / 100,
    averagePerLocation: r2(monthlyTotal / base.locations),
    missingPrices: [
      base.additional + groups.reduce((a, g) => a + g.brands, 0) > 0 && !findStoreExtra(extras) ? "SQV Multi" : "",
      groups.some((g) => g.qr > 0) && !extras.some((e) => e.id === "mesa") ? "QR Code Mesa" : "",
      groups.some((g) => g.reservations > 0) &&
      !reservationsBundled(plan.id) &&
      !extras.some((e) => e.id === "reservas")
        ? "Sistema de Reservas"
        : "",
    ].filter(Boolean),
  };
}

type CatalogPlan = { id: string; monthly: number | null; setup_fee: number | null };
type CatalogExtra = { id: string; price: number | null; name: string; unit: string | null };
/** Plans that sell online: S1 is website + reservations only, so the direct-sales simulator does not apply to it. */
export const hasOnlineStore = (planId: string | null | undefined) => planId !== "S1";

/** Reservations as an S2 add-on versus S3, which bundles them at the first restaurant; both totals come from the catalog. */
export function reservationUpgrade(
  value: Partial<Calc>,
  reservationLocations: string[],
  plans: CatalogPlan[],
  extras: CatalogExtra[],
) {
  const s2 = plans.find((p) => p.id === "S2");
  const s3 = plans.find((p) => p.id === "S3");
  if (!s2 || !s3 || s2.monthly == null || s3.monthly == null || !reservationLocations.length) return null;
  const c = { ...normalizeCalc(value), reservationLocations };
  const withAddon = computeConfiguredBudget(c, s2, extras).monthlyTotal;
  const bundled = computeConfiguredBudget(c, s3, extras).monthlyTotal;
  const saving = Math.round((withAddon - bundled) * 100) / 100;
  return saving > 0 ? { withAddon, bundled, saving } : null;
}

/** The public link only receives the final setup amount of the meeting's plan; another plan keeps the same proportion of its own setup fee. */
export function setupForPlan(
  meetingSetup: number | null | undefined,
  meetingFee: number | null | undefined,
  planFee: number | null | undefined,
  meetingNifs: number,
  nifs: number,
): number | null {
  if (typeof meetingSetup !== "number" || !meetingFee || planFee == null || meetingNifs < 1) return null;
  return Math.round((meetingSetup / meetingNifs) * nifs * (planFee / meetingFee) * 100) / 100;
}

/** Remove internal commercial clauses while retaining public quarterly discounts and menu promotions. */
export function publicConditions(text: string | null | undefined): string {
  return (text ?? "")
    .split(/(?<=[.;\n])\s*|\s*[·|]\s*/)
    .filter((part) => !/descont.*(?:autoriz|máxim|maxim)|TR(?:10|20|30|50)\b|c[oó]dig.*descont/i.test(part))
    .join(" ")
    .trim();
}

/** Multi-NIF budget: each NIF pays setup + base monthly (1st location); extra locations at the store price. */
export function computeBudget(nifs: number[], monthly: number | null, setup: number | null, storePrice: number | null) {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const groups = nifs.map((locations, i) => {
    const total = r2((monthly ?? 0) + (storePrice ?? 0) * Math.max(0, locations - 1));
    return { nif: i + 1, locations, total, perLocation: r2(total / locations) };
  });
  const locations = nifs.reduce((a, n) => a + n, 0);
  const monthlyTotal = r2(groups.reduce((a, g) => a + g.total, 0));
  return {
    groups,
    nifCount: nifs.length,
    locations,
    additional: locations - nifs.length,
    setupTotal: r2((setup ?? 0) * nifs.length),
    monthlyTotal,
    averagePerLocation: locations ? r2(monthlyTotal / locations) : 0,
  };
}

/** Platform markup (%) from which the platform ticket covers the commission: 1 / (1 − commission) − 1. */
export const markupBreakEven = (commissionPct: number) =>
  commissionPct < 100 ? (1 / (1 - commissionPct / 100) - 1) * 100 : Infinity;

/** The menu ticket is never stored: moving it sets the markup the platform ticket carries over it. */
export function withMenuTicket(value: Partial<Calc>, menuTicket: number): Calc {
  const c = normalizeCalc(value);
  if (!(menuTicket > 0) || !(c.orderTicket > 0)) return c;
  return normalizeCalc({ ...c, platformMarkup: (c.orderTicket / menuTicket - 1) * 100, markupAdjusted: true });
}

/** One markup feeds both simulators; editing it is an explicit choice, not the SQV estimate. */
export function withPlatformMarkup(value: Partial<Calc>, markupPct: number): Calc {
  return normalizeCalc({ ...value, platformMarkup: markupPct, markupAdjusted: true });
}

/** One commission feeds every simulator; changing it never moves the menu ticket. */
export function withCommission(value: Partial<Calc>, commissionPct: number): Calc {
  const pct = Math.max(CALC_LIMITS.lossCommission[0], Math.min(CALC_LIMITS.lossCommission[1], commissionPct));
  return normalizeCalc({ ...value, commission: pct, lossCommission: pct });
}

/** Loss per order when the platform ticket does not cover the commission; every total derives from the order. */
export function computeLoss(value: Partial<Calc>) {
  const c = normalizeCalc(value);
  const rate = c.lossCommission / 100;
  const netPerOrder = c.platformTicket * (1 - rate);
  const breakEvenMarkup = markupBreakEven(c.lossCommission);
  // The alert follows the one-decimal threshold shown to the viewer (33,3%, 42,9%, 49,3%…).
  const shown = (n: number) => Math.round(n * 10) / 10;
  const covered = shown(c.platformMarkup) >= shown(breakEvenMarkup);
  const lossPerOrder = covered ? 0 : Math.max(0, c.menuTicket - netPerOrder);
  const adjustedPrice = rate < 1 ? c.menuTicket / (1 - rate) : 0;
  return {
    menuTicket: c.menuTicket,
    netPerOrder,
    lossPerOrder,
    monthly: lossPerOrder * c.orders,
    annual: lossPerOrder * c.orders * 12,
    currentPrice: c.platformTicket,
    adjustedPrice,
    covered,
    breakEvenMarkup,
    markup: c.platformMarkup,
    estimated: !c.markupAdjusted,
  };
}

export function planMonthly(monthly: number | null, storePrice: number | null, stores: number) {
  return Number(((monthly ?? 0) + (storePrice ?? 0) * Math.max(0, Math.floor(stores))).toFixed(2));
}

export function computeSavings(value: Partial<Calc>) {
  const c = normalizeCalc(value);
  const commission = c.commission / 100;
  const migration = c.transfer / 100;
  const discount = c.discount / 100;
  const sale = c.sqvPrice / 100;
  const reference = c.revenue / (c.platformPrice / 100);
  const transferred = c.revenue * migration;
  const avoided = transferred * commission;
  const promotions = reference * sale * migration * discount;
  const currentNet = transferred * (1 - commission);
  const futureOwn = reference * sale * migration * (1 - discount);
  const diff = futureOwn - currentNet - c.monthly;
  // Customer comparison uses the real average menu ticket.
  const menuPrice = c.menuTicket;
  const currentPlatformPrice = c.platformTicket;
  const futurePlatformPrice = commission < 1 ? menuPrice / (1 - commission) : 0;
  const sqvBasePrice = menuPrice * sale;
  const ownPrice = sqvBasePrice * (1 - discount);
  const pct = (a: number) => (a > 0 ? (1 - ownPrice / a) * 100 : 0);
  return {
    reference,
    transferred,
    avoided,
    promotions,
    currentNet,
    futureOwn,
    futurePlatformRevenue: reference / (1 - commission),
    ownRevenue: reference * sale * (1 - discount),
    monthly: c.monthly,
    diff,
    annual: diff * 12,
    menuPrice,
    currentPlatformPrice,
    futurePlatformPrice,
    sqvBasePrice,
    ownPrice,
    customerSaving: futurePlatformPrice - ownPrice,
    customerSavingPct: pct(futurePlatformPrice),
    customerSavingCurrent: currentPlatformPrice - ownPrice,
    customerSavingCurrentPct: pct(currentPlatformPrice),
  };
}

export type Tone = "good" | "fair" | "warn" | "bad";

export const DELIVERY_BASE = 100.8;
export const DELIVERY_EXTRA = 14.9;

/** Delivery is independent of proposal plans, reservations and table QR subscriptions. */
export function computeDeliverySimulatorFee(value: Pick<Partial<Calc>, "nifs" | "virtualBrands">) {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const count = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);
  const groups = (value.nifs ?? [1]).map((locations, i) => {
    const physical = count(locations);
    const brands = (value.virtualBrands?.[i] ?? []).reduce((sum, n) => sum + count(n), 0);
    const units = physical + brands;
    const total = r2(units ? DELIVERY_BASE + (units - 1) * DELIVERY_EXTRA : 0);
    const physicalCost = r2(physical ? DELIVERY_BASE + (physical - 1) * DELIVERY_EXTRA : 0);
    return { nif: i + 1, locations: physical, brands, units, total, physicalCost, brandCost: r2(total - physicalCost) };
  });
  return { groups, monthlyTotal: r2(groups.reduce((sum, g) => sum + g.total, 0)) };
}

export type ServiceBasis = "por_restaurante_fisico" | "total_negocio";
/** TheFork charges per booking, so its amount is the whole business; every other service is quoted per physical restaurant. */
export function serviceCostBasis(topic: "reservas" | "mesa", answers: Record<string, unknown>): ServiceBasis {
  const stored = answers[`${topic}.base_valor`];
  if (stored === "por_restaurante_fisico" || stored === "total_negocio") return stored;
  return topic === "reservas" && /^\s*the\s*fork\s*$/i.test(String(answers["reservas.servico_atual"] ?? ""))
    ? "total_negocio"
    : "por_restaurante_fisico";
}

/** Compare the current service with its own SQV allocation, not delivery or the full proposal. Only physical restaurants count. */
export function compareServiceCost(
  topic: "reservas" | "mesa",
  answers: Record<string, unknown>,
  value: Partial<Calc>,
  plan: { id: string; monthly: number | null; setup_fee: number | null },
  extras: { id: string; price: number | null; name: string; unit: string | null }[],
  plans: { id: string; monthly: number | null }[],
) {
  const indicated = answers[`${topic}.custo_atual`];
  if (
    answers[`${topic}.servico_ativo`] !== "sim" ||
    typeof indicated !== "number" ||
    !Number.isFinite(indicated) ||
    indicated < 0
  )
    return null;
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const b = computeConfiguredBudget(value, plan, extras);
  const included = reservationsBundled(plan.id);
  const count = b.groups.reduce((sum, g) => sum + (topic === "mesa" ? g.qr : g.reservations), 0);
  if (count < 1) return null;
  const s2 = plans.find((p) => p.id === "S2")?.monthly;
  if (topic === "reservas" && plan.id === "S3" && s2 == null) return null;
  const embedded = included ? Math.max(0, (plan.monthly ?? 0) - (s2 ?? 0)) : 0;
  // The base plan remains payable per NIF even if reservations at its first location are unused.
  const monthly = r2(
    b.groups.reduce((sum, g) => sum + (topic === "mesa" ? g.qrCost : g.reservationCost + (included ? embedded : 0)), 0),
  );
  const basis = serviceCostBasis(topic, answers);
  const current = r2(basis === "total_negocio" ? indicated : indicated * count);
  const service =
    typeof answers[`${topic}.servico_atual`] === "string" ? String(answers[`${topic}.servico_atual`]).trim() : "";
  return {
    indicated,
    basis,
    count,
    current,
    perRestaurant: r2(current / count),
    monthly,
    difference: r2(current - monthly),
    service,
    visible: answers[`${topic}.mostrar_comparacao`] !== "nao",
  };
}

/** One migration scenario using the diagnostic inputs (single source of truth). */
export function computeScenario(value: Partial<Calc>, sqvPct?: number, discountPct?: number) {
  const c = normalizeCalc(value);
  const sale = (sqvPct ?? c.sqvPrice) / 100;
  const disc = (discountPct ?? c.discount) / 100;
  const comm = c.lossCommission / 100;
  const mig = c.transfer / 100;
  const revenue = c.orders > 0 ? c.orders * c.orderTicket : c.revenue;
  const ratio = c.menuTicket > 0 && c.platformTicket > 0 ? c.platformTicket / c.menuTicket : 1;
  const ordersMoved = c.orders * mig;
  const transferred = revenue * mig;
  const avoided = transferred * comm;
  const currentNet = transferred - avoided;
  const menuEquiv = transferred / ratio;
  const ownGross = menuEquiv * sale;
  const promotions = ownGross * disc;
  const futureOwn = ownGross - promotions;
  const revenueDiff = futureOwn - currentNet;
  const diff = revenueDiff - c.monthly;
  return {
    revenue,
    ratio,
    ordersMoved,
    ordersLeft: c.orders - ordersMoved,
    transferred,
    avoided,
    currentNet,
    ownGross,
    promotions,
    futureOwn,
    revenueDiff,
    monthly: c.monthly,
    diff,
    annual: diff * 12,
  };
}

/** Diagnostic + customer-price view for the strategy slide. */
export function computeStrategy(value: Partial<Calc>) {
  const normalized = normalizeCalc(value);
  const c = { ...normalized, monthly: computeDeliverySimulatorFee(normalized).monthlyTotal };
  const comm = c.lossCommission / 100;
  const base = computeScenario(c, 100, 0);
  const strat = computeScenario(c);
  const menu = c.menuTicket;
  const current = c.platformTicket;
  const recommended = comm < 1 ? menu / (1 - comm) : 0;
  const sqvBase = menu * (c.sqvPrice / 100);
  const final = sqvBase * (1 - c.discount / 100);
  const save = (ref: number) => ({ eur: ref - final, pct: ref > 0 ? (1 - final / ref) * 100 : 0 });
  const vsCurrent = save(current);
  const vsRecommended = save(recommended);
  const customerTone = (pct: number): Tone => (pct >= 10 ? "good" : pct >= 2 ? "fair" : pct >= -2 ? "warn" : "bad");
  const netPerOrderSqv = final; // received per order in own channel
  const netPerOrderPlatform = current * (1 - comm);
  const restaurantTone: Tone =
    final >= menu - 0.005
      ? "good"
      : final >= netPerOrderPlatform
        ? "fair"
        : final >= netPerOrderPlatform * 0.95
          ? "warn"
          : "bad";
  const tips: { tone: Tone; text: string }[] = [];
  if (final > current + 0.005)
    tips.push({
      tone: "bad",
      text: "O canal próprio apresenta um preço menos competitivo. Considere rever a estratégia de preço para incentivar a encomenda direta.",
    });
  else if (final < netPerOrderPlatform - 0.005)
    tips.push({
      tone: "warn",
      text: "O desconto está a reduzir a receita por pedido abaixo do que recebe hoje nas plataformas. Avalie se a vantagem oferecida ao cliente compensa, tendo em conta os custos dos produtos.",
    });
  else
    tips.push({
      tone: "good",
      text: "O cliente paga menos ao encomendar diretamente, enquanto o restaurante mantém a receita por pedido. Uma estratégia interessante para incentivar a migração para o canal próprio.",
    });
  if (strat.diff < 0)
    tips.push({
      tone: "warn",
      text: "Neste cenário, a diferença de receita ainda não cobre a mensalidade SQV. Pode testar outras percentagens de migração e estratégias de preço.",
    });
  else
    tips.push({
      tone: "good",
      text: "A estratégia permite gerar uma melhoria estimada na receita depois da mensalidade SQV, antes dos restantes custos operacionais.",
    });
  return {
    base,
    strat,
    menu,
    current,
    recommended,
    sqvBase,
    final,
    vsCurrent,
    vsRecommended,
    tones: {
      menu: "fair" as Tone,
      current: customerTone(vsCurrent.pct) === "good" ? ("bad" as Tone) : ("warn" as Tone),
      recommended: "warn" as Tone,
      final: customerTone(Math.min(vsCurrent.pct, vsRecommended.pct)),
    },
    restaurantTone,
    netPerOrderSqv,
    netPerOrderPlatform,
    tips,
  };
}

/** Break-even and incremental profit of extra own-channel orders (fixed costs already covered). */
export function computeProfit(value: Partial<Calc>) {
  const c = normalizeCalc(value);
  const keep = 1 - c.foodCost / 100;
  const margin = c.avgTicket * keep;
  const breakEvenMonth = margin > 0 ? c.fixedCosts / margin : 0;
  const breakEvenDay = breakEvenMonth / c.openDays;
  const marginMinus1 = (c.avgTicket - 1) * keep;
  const breakEvenDayMinus1 = marginMinus1 > 0 ? c.fixedCosts / marginMinus1 / c.openDays : 0;
  const extraMonthlyOrders = c.extraOrders * c.openDays;
  const extraRevenue = extraMonthlyOrders * c.avgTicket;
  const extraProfit = extraMonthlyOrders * margin;
  const upsellProfit = extraMonthlyOrders * c.upsell * keep;
  const total = extraProfit + upsellProfit;
  return {
    margin,
    breakEvenMonth,
    breakEvenDay,
    breakEvenDayMinus1,
    extraMonthlyOrders,
    extraRevenue,
    extraProfit,
    upsellProfit,
    total,
    annual: total * 12,
  };
}

/** Margin vs markup of one product, and how it holds on the own channel vs platforms (commission %). */
export function computeMarkup(value: Partial<Calc>) {
  const c = normalizeCalc(value);
  const cost = c.costPrice,
    sale = c.salePrice;
  const profit = sale - cost;
  const marginPct = sale > 0 ? (profit / sale) * 100 : 0;
  const markupPct = cost > 0 ? (profit / cost) * 100 : 0;
  const costPct = sale > 0 ? (cost / sale) * 100 : 0;
  const platformSale = c.unitPlatformPrice;
  const platformNet = platformSale * (1 - c.commission / 100);
  const platformProfit = platformNet - cost;
  // Margin is a percentage of the price charged to the customer, before commission.
  const platformMarginPct = platformSale > 0 ? (platformProfit / platformSale) * 100 : 0;
  const platformMarkupPct = cost > 0 ? (platformProfit / cost) * 100 : 0;
  const equilibriumPrice = sale / (1 - c.commission / 100);
  // Healthy restaurant cost of goods: up to 32% of the sale price.
  const tone: Tone =
    profit <= 0 || platformProfit <= 0 ? "bad" : costPct <= 32 ? "good" : costPct <= 40 ? "fair" : "warn";
  return {
    cost,
    sale,
    profit,
    marginPct,
    markupPct,
    multiple: cost > 0 ? sale / cost : 0,
    costPct,
    platformSale,
    platformNet,
    platformProfit,
    platformMarginPct,
    platformMarkupPct,
    equilibriumPrice,
    ownLoss: profit < 0,
    platformLoss: platformProfit < 0,
    tone,
  };
}

/** What the platforms keep each month at the average commission; plain volume × ticket × commission. */
export function monthlyCommissions(value: Partial<Calc>) {
  const c = normalizeCalc(value);
  return (c.orders * c.orderTicket * c.lossCommission) / 100;
}

export const eur = (n: number | null | undefined, digits = 2) =>
  n == null || Number.isNaN(n)
    ? "—"
    : Number(n).toLocaleString("pt-PT", {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });

export function randomToken() {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Proposal wording: always "1 restaurante físico / 2 restaurantes físicos" and "1 marca virtual / 2 marcas virtuais". */
export const countLabel = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const physicalLabel = (n: number) => countLabel(n, "restaurante físico", "restaurantes físicos");
export const brandLabel = (n: number) => countLabel(n, "marca virtual", "marcas virtuais");
export const compositionLabel = (physical: number, brands: number) =>
  brands > 0 ? `${physicalLabel(physical)} + ${brandLabel(brands)}` : physicalLabel(physical);
export const brandRowLabel = (brands: number) => `${brands === 1 ? "Marca virtual" : "Marcas virtuais"} (${brands})`;
export const BUDGET_SUMMARY_TITLE = "Resumo do seu investimento";
export const AVERAGE_LABEL = "Custo médio mensal por restaurante físico";
/** Closing line of the budget summary, shared by the slide and the PDF. */
export function storefrontNote(b: {
  storefronts: number;
  locations: number;
  brands: number;
  dailyPerStorefront: number;
}) {
  const included =
    b.brands > 0
      ? `${countLabel(b.storefronts, "ponto de venda", "pontos de venda")} (${compositionLabel(b.locations, b.brands)})`
      : physicalLabel(b.locations);
  return `Inclui ${included} · fica por menos de ${eur(b.dailyPerStorefront)} por dia por restaurante${b.brands > 0 ? "/marca" : ""}. Valores sem IVA.`;
}

// ---- The lead's own numbers -------------------------------------------------
const round2 = (n: number) => Math.round(n * 100) / 100;
/** Numbers the lead may give about their business; each one replaces the consultant's estimate in the simulator. */
export const LEAD_NUMBER_KEYS = {
  orders: "numeros.encomendas",
  ticket: "numeros.ticket",
  commission: "numeros.comissao",
  revenue: "numeros.faturacao",
  markup: "numeros.sobrepreco",
} as const;
export type LeadNumberField = keyof typeof LEAD_NUMBER_KEYS;
export const LEAD_NUMBER_FIELDS = Object.keys(LEAD_NUMBER_KEYS) as LeadNumberField[];
/** When the lead last changed a number (ISO date) and which ones they marked "Não sei". */
export const LEAD_NUMBERS_AT = "numeros.atualizado_em";
export const LEAD_NUMBERS_UNKNOWN = "numeros.nao_sei";
const LEAD_NUMBER_MAX: Record<LeadNumberField, number> = {
  orders: CALC_LIMITS.orders[1],
  ticket: CALC_LIMITS.orderTicket[1],
  commission: CALC_LIMITS.commission[1],
  revenue: 100_000_000,
  markup: CALC_LIMITS.platformMarkup[1],
};
export type LeadNumbers = Partial<Record<LeadNumberField, number>>;
export type LeadCalcKey = "orders" | "orderTicket" | "commission" | "lossCommission" | "revenue" | "platformMarkup";
export type NumbersOrigin = "lead" | "misto" | "estimativa" | "mercado";
export const NUMBERS_ORIGIN_LABEL: Record<NumbersOrigin, string> = {
  lead: "Com base nos seus números",
  misto: "Com base nos seus números e estimativas SQV",
  estimativa: "Com base em estimativa SQV",
  mercado: "Com base na estimativa média de mercado SQV",
};
/** Triage answer: whether the restaurant sells on delivery platforms today. Unanswered counts as working with them. */
export const PLATFORMS_KEY = "plataformas.trabalha";
export const usesPlatforms = (answers: Record<string, unknown>): "sim" | "nao" | undefined => {
  const v = answers[PLATFORMS_KEY];
  return v === "sim" || v === "nao" ? v : undefined;
};
/** SQV market average, used when neither the lead nor the consultant gave a volume: it keeps the simulators off zero. */
export const MARKET_BENCHMARK = { orders: 400, ticket: 20 } as const;
export const LEAD_NUMBER_LABEL: Record<LeadNumberField, string> = {
  orders: "Encomendas / mês",
  ticket: "Ticket médio",
  commission: "Comissão média",
  revenue: "Faturação mensal",
  markup: "Sobrepreço face à carta",
};
export const formatLeadNumber = (field: LeadNumberField, n: number) =>
  field === "orders"
    ? Math.round(n).toLocaleString("pt-PT")
    : field === "commission" || field === "markup"
      ? `${n.toLocaleString("pt-PT", { maximumFractionDigits: 1 })}%`
      : eur(n);

/** Only positive numbers count as given, except markup where 0% (same as menu) is valid. */
export function leadNumbers(answers: Record<string, unknown>): LeadNumbers {
  const out: LeadNumbers = {};
  for (const field of LEAD_NUMBER_FIELDS) {
    const v = answers[LEAD_NUMBER_KEYS[field]];
    if (typeof v !== "number" || !Number.isFinite(v)) continue;
    if (field === "markup" ? v < 0 : v <= 0) continue;
    out[field] = Math.min(LEAD_NUMBER_MAX[field], field === "orders" ? Math.max(1, Math.round(v)) : v);
  }
  return out;
}

/** Revenue ≈ orders × ticket: with two of the three the third is calculated; with all three a gap above 10% is flagged. */
export function completeLeadNumbers(given: LeadNumbers) {
  const { orders, ticket, revenue } = given;
  const values: LeadNumbers = { ...given };
  let calculated: "orders" | "ticket" | "revenue" | null = null;
  if (orders != null && ticket != null && revenue == null) {
    values.revenue = round2(orders * ticket);
    calculated = "revenue";
  } else if (orders != null && revenue != null && ticket == null) {
    values.ticket = round2(revenue / orders);
    calculated = "ticket";
  } else if (ticket != null && revenue != null && orders == null) {
    values.orders = Math.max(1, Math.round(revenue / ticket));
    calculated = "orders";
  }
  const mismatch =
    orders != null && ticket != null && revenue != null && Math.abs(orders * ticket - revenue) / revenue > 0.1;
  return { values, calculated, mismatch };
}

/**
 * Per field the simulator uses the lead's number, then the consultant's estimate (already in the calculator, which
 * falls back to the system default). The indicated revenue prevails over orders × ticket.
 * With no volume from either side, a restaurant that works with platforms gets the SQV market average.
 */
export function applyLeadNumbers(value: Partial<Calc>, answers: Record<string, unknown>) {
  const base = normalizeCalc(value);
  const given = leadNumbers(answers);
  const { values, calculated, mismatch } = completeLeadNumbers(given);
  const patch: Partial<Record<LeadCalcKey, number>> = {};
  if (values.orders != null) patch.orders = values.orders;
  else if (values.revenue != null && base.orderTicket > 0)
    patch.orders = Math.max(1, Math.round(values.revenue / base.orderTicket));
  if (values.revenue != null) {
    patch.revenue = values.revenue;
    if (patch.orders != null) patch.orderTicket = round2(values.revenue / patch.orders);
  } else if (values.ticket != null) patch.orderTicket = values.ticket;
  if (values.commission != null) {
    patch.commission = values.commission;
    patch.lossCommission = values.commission;
  }
  if (values.markup != null) patch.platformMarkup = values.markup;
  const benchmark =
    usesPlatforms(answers) !== "nao" &&
    base.orders <= 0 &&
    base.revenue <= 0 &&
    values.orders == null &&
    values.revenue == null;
  if (benchmark) {
    patch.orders = MARKET_BENCHMARK.orders;
    patch.revenue = round2(MARKET_BENCHMARK.orders * (values.ticket ?? base.orderTicket));
  }
  const calc = normalizeCalc({ ...base, ...patch, ...(values.markup != null ? { markupAdjusted: true } : {}) });
  const read = (c: Calc): Record<LeadNumberField, number> => ({
    orders: c.orders,
    ticket: c.orderTicket,
    commission: c.lossCommission,
    revenue: computeScenario(c).revenue,
    markup: c.platformMarkup,
  });
  const estimate = read(base),
    used = read(calc);
  const fields = Object.fromEntries(
    LEAD_NUMBER_FIELDS.map((f) => [
      f,
      {
        ...(given[f] != null ? { lead: given[f] } : {}),
        estimate: estimate[f],
        used: used[f],
        source:
          given[f] != null
            ? ("lead" as const)
            : values[f] != null
              ? ("calculado" as const)
              : benchmark && (f === "orders" || f === "revenue")
                ? ("mercado" as const)
                : ("estimativa" as const),
      },
    ]),
  ) as Record<
    LeadNumberField,
    { lead?: number; estimate: number; used: number; source: "lead" | "calculado" | "estimativa" | "mercado" }
  >;
  const coreFields: LeadNumberField[] = ["orders", "ticket", "commission", "revenue"];
  const coreKnown = coreFields.filter((f) => values[f] != null).length;
  const known = LEAD_NUMBER_FIELDS.filter((f) => values[f] != null).length;
  const origin: NumbersOrigin =
    coreKnown === coreFields.length ? "lead" : known === 0 ? (benchmark ? "mercado" : "estimativa") : "misto";
  return { calc, fields, origin, benchmark, calculated, mismatch, keys: Object.keys(patch) as LeadCalcKey[] };
}

/**
 * The consultant's simulator shows the lead's numbers. A slider he moves on one of them is a what-if kept apart,
 * so the stored meeting keeps his own estimate for every field the lead answered.
 */
export function splitConsultantCalc(input: Calc, shown: Calc, stored: Calc, keys: LeadCalcKey[]) {
  const calc = { ...input };
  const whatIf: Partial<Record<LeadCalcKey, number>> = {};
  for (const key of keys) {
    if (input[key] !== shown[key]) whatIf[key] = input[key];
    calc[key] = stored[key];
  }
  return { calc: normalizeCalc(calc), whatIf };
}
