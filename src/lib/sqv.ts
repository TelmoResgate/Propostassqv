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
];

export const STAGES = [
  { id: "nova", label: "Nova Lead", color: "bg-muted text-muted-foreground" },
  { id: "agendada", label: "Reunião Agendada", color: "bg-primary/10 text-primary" },
  { id: "realizada", label: "Apresentação Feita", color: "bg-info/10 text-info" },
  { id: "proposta", label: "Proposta em Análise", color: "bg-warning/10 text-warning" },
  { id: "link_enviado", label: "Link Enviado", color: "bg-secondary text-secondary-foreground" },
  { id: "acompanhamento", label: "Acompanhamento Ativo", color: "bg-accent text-accent-foreground" },
  { id: "confirmada", label: "Adesão Confirmada", color: "bg-success/10 text-success" },
  { id: "nao_avancou", label: "Não Avançou", color: "bg-destructive/10 text-destructive" },
];

export const SPECIAL_SLIDES: Record<string, string> = {
  intro: "Apresentação",
  servicos: "Serviços e canais atuais",
  numeros: "Os seus números",
  calculadora: "Quanto estás a perder nas plataformas?",
  estrategia: "Estratégia e poupança SQV",
  lucro: "Rentabilidade por produto",
  plano: "Plano recomendado",
  fim: "Próximos passos",
};

export const isSpecial = (id: string) => id in SPECIAL_SLIDES;

// ---- Calculator formulas and bounds -----------------------------------------
export const DEFAULT_VAT_RATE = 23;
export const DEFAULT_PLATFORM_MARKUP = 12.5;

export type Calc = {
  orders: number;
  orderTicket: number;
  revenue: number;
  commission: number;
  lossCommission: number;
  openDays: number;
  fixedCosts: number;
  foodCost: number;
  monthly: number;
  transfer: number;
  discount: number;
  sqvPrice: number;
  platformPrice: number;
  extraOrders: number;
  upsell: number;
  costPrice: number;
  salePrice: number;
  unitPlatformPrice: number;
  unitPlatformIndependent: boolean;
  nifs: number[];
  virtualBrands: number[][];
  additionalStores: number;
  qrLocations: string[];
  reservationLocations: string[];
  /** Derived, never inputs: platformTicket mirrors orderTicket and menuTicket = orderTicket / (1 + platformMarkup). */
  platformTicket: number;
  menuTicket: number;
  platformMarkup: number;
  markupAdjusted: boolean;
  avgTicketIndependent: boolean;
  setupDiscountCode: string;
  setupDiscountPct: number;
  structureConfirmed: boolean;
};

export const CALC_DEFAULTS: Calc = {
  orders: 0,
  orderTicket: 0,
  revenue: 0,
  commission: 30,
  lossCommission: 30,
  openDays: 26,
  fixedCosts: 9000,
  foodCost: 30,
  monthly: 99.9,
  transfer: 30,
  discount: 0,
  sqvPrice: 100,
  platformPrice: 100,
  extraOrders: 3,
  upsell: 1,
  costPrice: 5,
  salePrice: 15,
  unitPlatformPrice: 15,
  unitPlatformIndependent: false,
  nifs: [1],
  virtualBrands: [[0]],
  additionalStores: 0,
  qrLocations: [],
  reservationLocations: [],
  platformTicket: 0,
  menuTicket: 0,
  platformMarkup: DEFAULT_PLATFORM_MARKUP,
  markupAdjusted: false,
  avgTicketIndependent: false,
  setupDiscountCode: "",
  setupDiscountPct: 0,
  structureConfirmed: false,
};

export const CALC_LIMITS = {
  commission: [0, 40],
  lossCommission: [0, 40],
  orders: [0, 100000],
  orderTicket: [0, 1000],
  platformMarkup: [0, 400],
  openDays: [1, 31],
  fixedCosts: [0, 100000],
  foodCost: [0, 100],
  transfer: [0, 100],
  discount: [0, 50],
  sqvPrice: [50, 150],
  platformPrice: [50, 150],
  extraOrders: [0, 2000],
  upsell: [0, 100],
  costPrice: [0, 1000],
  salePrice: [0, 1000],
  unitPlatformPrice: [0, 1000],
  setupDiscountPct: [0, 100],
} as const;

export function normalizeCalc(raw?: Partial<Calc> | null): Calc {
  const result: Calc = { ...CALC_DEFAULTS, ...(raw ?? {}) };
  const nifs =
    Array.isArray(result.nifs) && result.nifs.length ? result.nifs.map((n) => Math.max(1, Number(n) || 1)) : [1];
  result.nifs = nifs;
  const vb = Array.isArray(result.virtualBrands) ? result.virtualBrands : [];
  result.virtualBrands = nifs.map((_, i) => {
    const row = Array.isArray(vb[i]) ? vb[i] : [];
    return Array.from({ length: nifs[i] }, (_, j) => Math.max(0, Number(row[j]) || 0));
  });
  result.additionalStores = Math.max(0, nifs.reduce((sum, n) => sum + n, 0) - nifs.length);
  result.platformTicket = result.orderTicket;
  if (!result.markupAdjusted) result.platformMarkup = DEFAULT_PLATFORM_MARKUP;
  if (raw && "menuTicket" in raw && "platformTicket" in raw) {
    const menu = Number(raw.menuTicket);
    const platform = Number(raw.platformTicket);
    result.platformMarkup =
      result.markupAdjusted && menu != null && platform != null
        ? Math.max(CALC_LIMITS.platformMarkup[0], Math.min(CALC_LIMITS.platformMarkup[1], (platform / menu - 1) * 100))
        : DEFAULT_PLATFORM_MARKUP;
  }
  result.menuTicket = result.orderTicket / (1 + result.platformMarkup / 100);
  return result;
}

export const eur = (n: number | null | undefined) =>
  typeof n === "number" && Number.isFinite(n)
    ? `${n.toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
    : "—";
export const pct = (n: number | null | undefined) =>
  typeof n === "number" && Number.isFinite(n)
    ? `${n.toLocaleString("pt-PT", { minimumFractionDigits: 0, maximumFractionDigits: 1 })}%`
    : "—";
export const count = (n: number | null | undefined) =>
  typeof n === "number" && Number.isFinite(n) ? Math.round(n).toLocaleString("pt-PT") : "—";

export const countLabel = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;
export const physicalLabel = (n: number) => countLabel(n, "restaurante físico", "restaurantes físicos");
export const nifLabel = (n: number) => countLabel(n, "empresa (NIF)", "empresas (NIFs)");

export const findStoreExtra = (extras: { id: string; price: number | null }[]) =>
  extras.find((e) => /multi/i.test(e.id))?.price ?? null;

export const reservationsBundled = (planId: string | null | undefined) => planId === "S3";

export function computeConfiguredBudget(
  value: Partial<Calc>,
  plan: { id: string; monthly: number | null; setup_fee: number | null },
  extras: { id: string; price: number | null; name: string }[],
) {
  const c = normalizeCalc(value);
  const storePrice = findStoreExtra(extras) ?? 0;
  const qrPrice = extras.find((e) => /mesa|qr/i.test(e.id))?.price ?? 49.9;
  const resPrice = extras.find((e) => /reserva/i.test(e.id))?.price ?? 49.9;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const qrSet = new Set(c.qrLocations);
  const resSet = new Set(c.reservationLocations);
  const bundled = reservationsBundled(plan.id);

  const groups = c.nifs.map((locations, nifIndex) => {
    let qrCount = 0;
    let resCount = 0;
    for (let locIndex = 0; locIndex < locations; locIndex++) {
      const key = `${nifIndex}:${locIndex}`;
      if (qrSet.has(key)) qrCount++;
      if (resSet.has(key)) resCount++;
    }
    const brands = (c.virtualBrands[nifIndex] ?? []).reduce(
      (sum, n) => sum + (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0),
      0,
    );
    const storefronts = locations + brands;
    const additional = Math.max(0, storefronts - 1);
    const base = plan.monthly ?? 0;
    const storesCost = additional * storePrice;
    const qrCost = qrCount > 0 ? qrPrice : 0;
    const reservationCost = bundled ? 0 : resCount > 0 ? resPrice : 0;
    const total = r2(base + storesCost + qrCost + reservationCost);
    return {
      nif: nifIndex + 1,
      locations,
      brands,
      storefronts,
      additional,
      qr: qrCount,
      reservations: resCount,
      base,
      storesCost,
      qrCost,
      reservationCost,
      total,
      perLocation: locations ? r2(total / locations) : 0,
      setup: r2(plan.setup_fee ?? 0),
    };
  });

  const locations = c.nifs.reduce((sum, n) => sum + n, 0);
  const brands = groups.reduce((sum, g) => sum + g.brands, 0);
  const storefronts = locations + brands;
  const monthlyTotal = r2(groups.reduce((sum, g) => sum + g.total, 0));
  const setupTotal = r2((plan.setup_fee ?? 0) * c.nifs.length);
  const dailyPerStorefront = storefronts > 0 ? r2(monthlyTotal / (storefronts * 30)) : 0;

  return {
    groups,
    nifCount: c.nifs.length,
    locations,
    brands,
    storefronts,
    additional: storefronts - c.nifs.length,
    monthlyTotal,
    setupTotal,
    dailyPerStorefront,
  };
}

export function computeS3UpgradeSaving(
  value: Partial<Calc>,
  s2: { id: string; monthly: number | null; setup_fee: number | null } | undefined,
  s3: { id: string; monthly: number | null; setup_fee: number | null } | undefined,
  extras: { id: string; price: number | null; name: string }[],
): { withAddon: number; bundled: number; saving: number } | null {
  if (!s2 || !s3) return null;
  const reservationLocations = ["0:0"];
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
  const sqvMenuRevenue = (transferred / (c.platformPrice / 100)) * sale;
  const promotions = sqvMenuRevenue * discount;
  const sqvNet = sqvMenuRevenue - promotions;
  const marketplaceNet = transferred - avoided;
  const revenueDifference = sqvNet - marketplaceNet;
  const monthlyGain = revenueDifference - c.monthly;
  return {
    transferred,
    avoided,
    sqvNet,
    marketplaceNet,
    revenueDifference,
    monthlyGain,
    annualGain: monthlyGain * 12,
    dailyBenefit: Math.round((monthlyGain / (c.openDays || 26)) * 100) / 100,
    referenceOrders: reference,
  };
}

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

export function computeProductMargin(
  salePrice: number,
  costPrice: number,
  commissionPct: number,
  platformSalePrice: number,
  vatRate = DEFAULT_VAT_RATE,
) {
  const cost = costPrice > 0 ? costPrice : 0;
  const netDivisor = 1 + vatRate / 100;
  const saleNet = salePrice > 0 ? salePrice / netDivisor : 0;
  const sale = saleNet;
  const profit = sale - cost;
  const marginPct = sale > 0 ? (profit / sale) * 100 : 0;
  const markupPct = cost > 0 ? (profit / cost) * 100 : 0;
  const costPct = sale > 0 ? (cost / sale) * 100 : 0;
  const platformSaleNet = platformSalePrice > 0 ? platformSalePrice / netDivisor : 0;
  const platformSale = platformSaleNet;
  const commissionRate = commissionPct > 0 ? commissionPct / 100 : 0;
  const platformNet = platformSale * (1 - commissionRate);
  const platformProfit = platformNet - cost;
  const platformMarginPct = platformSale > 0 ? (platformProfit / platformSale) * 100 : 0;
  const platformMarkupPct = cost > 0 ? (platformProfit / cost) * 100 : 0;
  const equilibriumNet = 1 - commissionRate > 0 ? (cost + profit) / (1 - commissionRate) : 0;
  const equilibriumPrice = equilibriumNet * netDivisor;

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
    netDifference: platformNet - sale,
    profitDifference: platformProfit - profit,
  };
}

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
