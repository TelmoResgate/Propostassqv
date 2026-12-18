import logo from "@/assets/sqv-logo.png.asset.json";
import type { BusinessStructure } from "@/lib/discovery";
import { isIslandPostalCode } from "@/lib/journey";
import { CONTACT_NAME, CONTACT_PHONE_LABEL, MEETING_URL, restaurantSlug } from "@/lib/presentation-link";
import {
  AVERAGE_LABEL,
  brandRowLabel,
  BUDGET_SUMMARY_TITLE,
  compositionLabel,
  computeConfiguredBudget,
  computeDeliverySimulatorFee,
  computeLoss,
  computeStrategy,
  eur,
  normalizeCalc,
  physicalLabel,
  publicConditions,
  storefrontNote,
  type Calc,
} from "@/lib/sqv";

export type BudgetGains = {
  migratedPercent: number;
  recoveredRevenue: number;
  deliveryMonthlyFee: number;
  reservations?: { today: number; sqv: number; detail?: string } | undefined;
  qr?: { today: number; sqv: number; detail?: string } | undefined;
  usesEstimates?: boolean | undefined;
  showNegative?: boolean | undefined;
};

export type BudgetPdfInput = {
  restaurant: string | null;
  plan: { id: string; name: string; monthly: number | null; setup_fee: number | null; features: string[] };
  extras: {
    id: string;
    name: string;
    price: number | null;
    unit: string | null;
    is_promo?: boolean | null;
    billing_type?: string | null;
  }[];
  calc: Calc;
  setupTotal?: number | undefined;
  structure?: BusinessStructure | undefined;
  answers?: Record<string, any> | undefined;
  gains?: BudgetGains | undefined;
};

type Row = [label: string, value: string];

/** Dados calculados para a página do Estudo de Rentabilidade SQV */
export function simulatorDocument(calcInput: Calc, planId: string, setupTotal: number) {
  if (planId === "S1") return null;
  const c = normalizeCalc(calcInput);
  if (!(c.orders > 0 || c.revenue > 0)) return null;

  const loss = computeLoss(c);
  const strategy = computeStrategy(c);
  const deliveryFee = computeDeliverySimulatorFee(c).monthlyTotal;
  const strat = strategy.strat;

  const netAnnualBenefit = strat.diff > 0 ? strat.diff * 12 : 0;
  const paybackMonths = strat.diff > 0 && setupTotal > 0 ? setupTotal / strat.diff : null;

  const clientSavingEur = strategy.vsCurrent.eur > 0 ? strategy.vsCurrent.eur : 0;
  const clientSavingPct = strategy.vsCurrent.pct > 0 ? strategy.vsCurrent.pct : 0;
  const restaurantExtraPerOrder = strategy.final - strategy.netPerOrderPlatform;

  return {
    ordersMonthly: c.orders,
    orderTicket: c.orderTicket,
    platformRevenue: c.orders * c.orderTicket,
    commissionPct: c.lossCommission,
    lossPerOrder: loss.lossPerOrder,
    lossMonthly: loss.monthly,
    lossAnnual: loss.annual,
    recommendedPrice: loss.adjustedPrice,
    migratedPct: Math.round(c.transfer),
    migratedOrders: Math.round(strat.ordersMoved),
    avoidedCommissionMonthly: strat.avoided,
    revenueDiffMonthly: strat.revenueDiff,
    deliveryMonthlyFee: deliveryFee,
    netMonthlyBenefit: strat.diff,
    netAnnualBenefit,
    paybackMonths,
    clientSavingEur,
    clientSavingPct,
    restaurantExtraPerOrder,
  };
}

/** Conteúdo da proposta de orçamento */
export function budgetDocument({
  restaurant,
  plan,
  extras,
  calc,
  setupTotal,
  structure,
  answers = {},
}: BudgetPdfInput) {
  const computed = computeConfiguredBudget(calc, plan, extras);
  const b = { ...computed, setupTotal: setupTotal ?? computed.setupTotal };

  // --- Verificação de Oferta da Sessão Fotográfica ---
  const address = typeof answers["morada"] === "string" ? answers["morada"] : undefined;
  const isIsland = isIslandPostalCode(address);
  const fotosExtra = extras.find((e) => e.id === "fotos");
  const fotosOffered =
    !isIsland && (fotosExtra?.is_promo || answers["extra.fotos"] === "oferecido" || answers["extra.fotos"] === "sim");
  const fotosValue = fotosOffered ? (fotosExtra?.price ?? 250) : 0;

  // --- Cálculo Comparativo Defensável: Serviços em Separado vs. Pacote SQV ---
  let catalogMonthly = b.monthlyTotal;
  let monthlySaving = 0;
  let monthlySavingPct = 0;

    if (plan.id === "S3") {
    // No S3, o comparador legítimo é contratar os mesmos módulos via S2 avulso com Reservas
    const s2Calc: Calc = {
      ...calc,
      reservationLocations: calc.reservationLocations?.length
        ? calc.reservationLocations
        : (calc.nifs ?? [1]).flatMap((_, i) => [`${i}:0`]),
    };
    const s2Plan = { id: "S2", monthly: 100.8, setup_fee: 399.9 };
    const s2Total = computeConfiguredBudget(s2Calc, s2Plan, extras).monthlyTotal;

    catalogMonthly = Math.round(s2Total * 100) / 100;
    monthlySaving = Math.round((catalogMonthly - b.monthlyTotal) * 100) / 100;
    monthlySavingPct = catalogMonthly > 0 ? Math.round((monthlySaving / catalogMonthly) * 1000) / 10 : 0;
  }

    // No S3, o comparador legítimo é contratar os mesmos módulos via S2 avulso:
    // S2 = 100,80 € base + lojas adicionais
    const s2Plan = { id: "S2", monthly: 100.8, setup_fee: 399.9 };
    const s2Total = computeConfiguredBudget(calc, s2Plan, extras).monthlyTotal;

    // Lojas físicas adicionais
    const totalPhysical = (calc.nifs ?? [1]).reduce((sum, n) => sum + (n || 1), 0);
    const extraPhysical = Math.max(0, totalPhysical - (calc.nifs?.length || 1));

    // Serviços contratados em separado a preço de catálogo:
    // Reservas (base por NIF + lojas físicas adicionais)
    const separateReservas = reservasBasePrice * (calc.nifs?.length || 1) + extraPhysical * reservasMultiPrice;
    // QR Code (base por NIF + lojas físicas adicionais)
    const separateQr = qrBasePrice * (calc.nifs?.length || 1) + extraPhysical * qrMultiPrice;

    // Valor total de tabela se contratado tudo avulso
    catalogMonthly = Math.round((s2Total + separateReservas + separateQr) * 100) / 100;
    monthlySaving = Math.round((catalogMonthly - b.monthlyTotal) * 100) / 100;
    monthlySavingPct = catalogMonthly > 0 ? Math.round((monthlySaving / catalogMonthly) * 1000) / 10 : 0;
  }

  const annualMonthlySaving = monthlySaving * 12;
  const totalFirstYearAdvantage = annualMonthlySaving + fotosValue;

  const groups = b.groups.map((g, i) => {
    const nif = structure?.nifs?.[i];
    const rows: Row[] = [["Plano + restaurantes físicos", eur(g.base)]];
    if (g.brands > 0) rows.push([brandRowLabel(g.brands), eur(g.brandCost)]);
    if (g.qr > 0) rows.push([`QR Code · ${physicalLabel(g.qr)}`, eur(g.qrCost)]);
    if (g.reservations > 0)
      rows.push([
        `Reservas · ${physicalLabel(g.reservations)}`,
        g.reservationCost > 0 ? eur(g.reservationCost) : "Incluído no plano (0,00 €)",
      ]);
    return {
      title: `${nif?.name?.trim() || `NIF ${g.nif}`} · ${compositionLabel(g.locations, g.brands)}`,
      names: (nif?.locationNames ?? [])
        .slice(0, g.locations)
        .map((n) => n.trim())
        .filter(Boolean)
        .join(" · "),
      rows,
      total: `${eur(g.total)} / mês`,
    };
  });

  const summary: Row[] = [
    ["Taxa de Adesão única", fotosOffered ? `${eur(b.setupTotal)} (Sessão Fotográfica OFERTA)` : eur(b.setupTotal)],
    ["Investimento mensal global", `${eur(b.monthlyTotal)} / mês (+ IVA)`],
    [AVERAGE_LABEL, `${eur(b.averagePerLocation)} / mês`],
  ];
  const note = storefrontNote(b);

  return {
    restaurant: restaurant?.trim() || "o seu restaurante",
    plan: `${plan.id} · ${plan.name}`,
    features: [...plan.features.map(publicConditions).filter(Boolean), "0% por pedido e por reserva"],
    groups,
    summary,
    note,
    setupTotal: b.setupTotal,
    comparison: {
      hasAdvantage: monthlySaving > 0 || fotosOffered,
      catalogMonthly,
      finalMonthly: b.monthlyTotal,
      monthlySaving,
      monthlySavingPct,
      annualMonthlySaving,
      fotosOffered,
      fotosValue,
      totalFirstYearAdvantage,
    },
    study: simulatorDocument(calc, plan.id, b.setupTotal),
    warning: b.missingPrices.length
      ? `Orçamento incompleto: preços por confirmar para ${b.missingPrices.join(", ")}.`
      : "",
  };
}

async function logoData(): Promise<string | null> {
  try {
    const res = await fetch(logo.url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

const BLUE: [number, number, number] = [3, 88, 166];
const GREEN: [number, number, number] = [18, 128, 72];
const RED: [number, number, number] = [185, 30, 30];
const INK: [number, number, number] = [20, 28, 40];
const MUTED: [number, number, number] = [100, 112, 128];
const LOGO_RATIO = 314 / 975;

/** Gera e descarrega o PDF do orçamento e estudo SQV no browser */
export async function downloadBudgetPdf(input: BudgetPdfInput) {
  const [{ jsPDF }, image] = await Promise.all([import("jspdf"), logoData()]);
  const d = budgetDocument(input);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = 18;
  const right = 192;
  const width = right - left;
  const bottom = 286;
  let y = 16;

  const clean = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
  const text = (s: string, x: number, at: number, align: "left" | "right" = "left") =>
    doc.text(clean(s), x, at, { align });
  const font = (size: number, style: "normal" | "bold", color = INK) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const need = (h: number) => {
    if (y + h > bottom) {
      doc.addPage();
      y = 20;
    }
  };

  // ==========================================
  // PÁGINA 1: PROPOSTA DE ORÇAMENTO FORMAL
  // ==========================================
  if (image) doc.addImage(image, "PNG", left, y, 46, 46 * LOGO_RATIO);
  else {
    font(26, "bold", BLUE);
    text("SQV", left, y + 11);
  }
  font(13, "bold");
  text("Proposta de orçamento", right, y + 6, "right");
  font(9, "normal", MUTED);
  text(
    new Date().toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" }),
    right,
    y + 11.5,
    "right",
  );
  y += 19;
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.6);
  doc.line(left, y, right, y);
  y += 9;

  font(9, "normal", MUTED);
  text("PREPARADO PARA", left, y);
  y += 8;
  font(20, "bold");
  for (const line of doc.splitTextToSize(clean(d.restaurant), width) as string[]) {
    text(line, left, y);
    y += 8.5;
  }
  y += 3;
  font(9, "normal", MUTED);
  text("PLANO INTEGRADO", left, y);
  y += 6;
  font(14, "bold", BLUE);
  text(d.plan, left, y);
  y += 7;
  font(10, "normal");
  for (const f of d.features)
    for (const [i, line] of (doc.splitTextToSize(clean(f), width - 5) as string[]).entries()) {
      need(5.5);
      if (i === 0) {
        doc.setFillColor(...BLUE);
        doc.circle(left + 1, y - 1.2, 0.8, "F");
      }
      text(line, left + 5, y);
      y += 5.2;
    }
  y += 3;

  // Grupos por NIF
  for (const g of d.groups) {
    const h = 15 + (g.names ? 5 : 0) + g.rows.length * 6 + 10;
    need(h + 5);
    doc.setDrawColor(210, 218, 228);
    doc.setLineWidth(0.3);
    doc.roundedRect(left, y, width, h, 2.5, 2.5);
    let row = y + 8;
    font(11, "bold");
    text(g.title, left + 6, row);
    if (g.names) {
      row += 5;
      font(9, "normal", MUTED);
      text((doc.splitTextToSize(clean(g.names), width - 12) as string[])[0] ?? "", left + 6, row);
    }
    row += 8;
    font(10, "normal");
    for (const [label, value] of g.rows) {
      text(label, left + 6, row);
      text(value, right - 6, row, "right");
      row += 6;
    }
    doc.setDrawColor(225, 230, 238);
    doc.line(left + 6, row - 3, right - 6, row - 3);
    font(11, "bold");
    text("Total mensal", left + 6, row + 3);
    font(12, "bold", BLUE);
    text(g.total, right - 6, row + 3, "right");
    y += h + 4;
  }

    // --- BLOCO DE DESTAQUE: ANTES E DEPOIS (VANTAGENS COMERCIAIS) ---
  if (d.comparison.hasAdvantage) {
    const cmp = d.comparison;
    const hasYearAdvantage = cmp.totalFirstYearAdvantage > 0;
    const cmpH = hasYearAdvantage ? 37 : 31;
    need(cmpH + 5);
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.4);
    doc.roundedRect(left, y, width, cmpH, 2.5, 2.5, "FD");

    let cy = y + 6;
    font(9, "bold", GREEN);
    text("RESUMO DAS VANTAGENS & CONDIÇÕES DA PROPOSTA", left + 6, cy);
    cy += 5.5;

    font(9.5, "normal");
    text("Valor de catálogo (serviços contratados em separado):", left + 6, cy);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    text(`${eur(cmp.catalogMonthly)} / mês`, right - 6, cy, "right");
    cy += 5.5;

    font(10, "bold");
    text("Investimento proposto com Plano Integrado:", left + 6, cy);
    font(10.5, "bold", GREEN);
    text(`${eur(cmp.finalMonthly)} / mês`, right - 6, cy, "right");
    cy += 5.5;

    font(9.5, "bold", GREEN);
    text("Poupança na mensalidade:", left + 6, cy);
    text(`-${eur(cmp.monthlySaving)} / mês (-${cmp.monthlySavingPct.toFixed(1).replace(".", ",")}%)`, right - 6, cy, "right");

    if (hasYearAdvantage) {
      cy += 5.5;
      font(9.5, "bold", GREEN);
      text("Total de vantagens no 1.º ano:", left + 6, cy);
      const advText = cmp.fotosOffered
        ? `${eur(cmp.totalFirstYearAdvantage)} (${eur(cmp.annualMonthlySaving)} no plano + ${eur(cmp.fotosValue)} oferta adesão)`
        : `${eur(cmp.annualMonthlySaving)} poupados no plano`;
      text(advText, right - 6, cy, "right");
    }
    y += cmpH + 5;
  }

  // Resumo Financeiro
  const noteLines = doc.setFontSize(8.5).splitTextToSize(clean(d.note), width - 12) as string[];
  const summaryHeight = 13 + d.summary.length * 7.5 + noteLines.length * 4.2 + 5;
  need(summaryHeight + 6);
  doc.setFillColor(238, 244, 251);
  doc.roundedRect(left, y, width, summaryHeight, 2.5, 2.5, "F");
  let row = y + 8;
  font(9, "bold", BLUE);
  text(BUDGET_SUMMARY_TITLE.toUpperCase(), left + 6, row);
  row += 8;
  for (const [label, value] of d.summary) {
    font(10.5, "normal");
    text(label, left + 6, row);
    font(11.5, "bold");
    text(value, right - 6, row, "right");
    row += 7.5;
  }
  font(8.5, "normal", MUTED);
  for (const line of noteLines) {
    text(line, left + 6, row);
    row += 4.2;
  }
  y += summaryHeight + 5;

  // Frase oficial do rodapé
  need(10);
  font(8.5, "normal", MUTED);
  text(
    "Condições de campanha e ofertas válidas durante o 1.º ano de contrato (contrato anual, sem penalizações).",
    left,
    y,
  );
  y += 7;

  if (d.warning) {
    need(8);
    font(9.5, "bold", [180, 40, 40]);
    text(d.warning, left, y);
    y += 8;
  }

  // Link Google Meet na página 1
  need(24);
  y += 2;
  font(11, "bold");
  text("Quer agendar uma reunião de apresentação por Google Meet?", left, y);
  y += 5.5;
  font(9.5, "normal");
  text(`Agende diretamente na agenda de ${CONTACT_NAME}:`, left, y);
  y += 5;
  font(9.5, "bold", BLUE);
  doc.textWithLink(MEETING_URL, left, y, { url: MEETING_URL });
  y += 6;
  font(9, "normal", MUTED);
  text(`${CONTACT_NAME} · ${CONTACT_PHONE_LABEL}`, left, y);

  // ==========================================
  // PÁGINA 2: ESTUDO DE RENTABILIDADE E SIMULADORES
  // ==========================================
  if (d.study) {
    const s = d.study;
    doc.addPage();
    y = 16;

    if (image) doc.addImage(image, "PNG", left, y, 40, 40 * LOGO_RATIO);
    else {
      font(22, "bold", BLUE);
      text("SQV", left, y + 10);
    }
    font(12, "bold");
    text("Estudo de Rentabilidade & Retorno", right, y + 5, "right");
    font(8.5, "normal", MUTED);
    text("Diagnóstico de plataformas vs. Canal Próprio SQV", right, y + 10, "right");
    y += 17;
    doc.setDrawColor(...BLUE);
    doc.setLineWidth(0.6);
    doc.line(left, y, right, y);
    y += 8;

    font(9, "bold", BLUE);
    text("DIAGNÓSTICO E IMPACTO ESTIMADO PARA:", left, y);
    y += 6;
    font(15, "bold");
    text(clean(d.restaurant), left, y);
    y += 8;

    // --- BLOCO 1: Diagnóstico nas plataformas (Perda atual) ---
    const lossBoxH = 46;
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(252, 165, 165);
    doc.setLineWidth(0.4);
    doc.roundedRect(left, y, width, lossBoxH, 2.5, 2.5, "FD");

    let ly = y + 7;
    font(9, "bold", RED);
    text("1. O QUE ESTÁ A PERDER NAS PLATAFORMAS (SITUAÇÃO ATUAL)", left + 6, ly);
    ly += 7;

    font(9.5, "normal");
    text(
      `Faturação mensal aproximada: ${eur(s.platformRevenue)} (${s.ordersMonthly.toLocaleString("pt-PT")} pedidos/mês a ${eur(s.orderTicket)})`,
      left + 6,
      ly,
    );
    text(`Comissão média paga: ${s.commissionPct}%`, right - 6, ly, "right");
    ly += 6;

    text("Perda de margem estimada por pedido:", left + 6, ly);
    font(10.5, "bold", RED);
    text(`-${eur(s.lossPerOrder)} / pedido`, right - 6, ly, "right");
    ly += 6.5;

    font(9.5, "normal");
    text("Impacto mensal na faturação (dinheiro deixado nas plataformas):", left + 6, ly);
    font(11, "bold", RED);
    text(`-${eur(s.lossMonthly)} / mês`, right - 6, ly, "right");
    ly += 6.5;

    font(9.5, "normal");
    text("Impacto anual acumulado:", left + 6, ly);
    font(11.5, "bold", RED);
    text(`-${eur(s.lossAnnual)} / ano`, right - 6, ly, "right");
    y += lossBoxH + 6;

    // --- BLOCO 2: Estratégia de Venda Direta SQV ---
    const stratBoxH = 63;
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.4);
    doc.roundedRect(left, y, width, stratBoxH, 2.5, 2.5, "FD");

    let sy = y + 7;
    font(9, "bold", GREEN);
    text(`2. CENÁRIO DE VENDA DIRETA SQV (MIGRAÇÃO DE ${s.migratedPct}% DOS PEDIDOS)`, left + 6, sy);
    sy += 7;

    font(9.5, "normal");
    text(`Pedidos migrados para o canal próprio: ${s.migratedOrders} pedidos / mês`, left + 6, sy);
    sy += 6;

    text("Comissões que deixa de pagar às plataformas:", left + 6, sy);
    font(10.5, "bold", GREEN);
    text(`+${eur(s.avoidedCommissionMonthly)} / mês`, right - 6, sy, "right");
    sy += 6;

    font(9.5, "normal");
    text("Receita recuperada no canal próprio:", left + 6, sy);
    text(`+${eur(s.revenueDiffMonthly)} / mês`, right - 6, sy, "right");
    sy += 6;

    text("Mensalidade SQV alocada a Delivery e Takeaway:", left + 6, sy);
    text(`-${eur(s.deliveryMonthlyFee)} / mês`, right - 6, sy, "right");
    sy += 5;

    font(8, "normal", MUTED);
    text(
      "* Módulos de Sala (Reservas e QR Code) têm retorno e faturação próprios e não são deduzidos aqui.",
      left + 6,
      sy,
    );
    sy += 5;

    doc.setDrawColor(167, 243, 208);
    doc.line(left + 6, sy - 1, right - 6, sy - 1);
    sy += 4.5;

    font(10.5, "bold");
    text("Benefício líquido incremental (após mensalidade do canal direto):", left + 6, sy);
    font(12, "bold", GREEN);
    text(`+${eur(s.netMonthlyBenefit)} / mês`, right - 6, sy, "right");
    sy += 5;
    font(8.5, "normal", MUTED);
    text(`Projeção anual de ganho líquido: +${eur(s.netAnnualBenefit)} / ano`, right - 6, sy, "right");
    y += stratBoxH + 6;

    // --- BLOCO 3: Vantagem Dupla (Cliente Poupa + Restaurante Recebe Mais) ---
    const advBoxH = 32;
    doc.setFillColor(243, 244, 246);
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.4);
    doc.roundedRect(left, y, width, advBoxH, 2.5, 2.5, "FD");

    let ay = y + 6.5;
    font(9, "bold", INK);
    text("3. VANTAGEM COMPETITIVA: O SEU CLIENTE PAGA MENOS, VOCÊ GANHA MAIS", left + 6, ay);
    ay += 7;

    font(9.5, "normal");
    text("O seu cliente poupa ao pedir diretamente:", left + 6, ay);
    font(10.5, "bold", GREEN);
    text(
      s.clientSavingEur > 0
        ? `${eur(s.clientSavingEur)} por pedido (-${s.clientSavingPct.toLocaleString("pt-PT", { maximumFractionDigits: 1 })}%)`
        : "Preço competitivo na carta",
      right - 6,
      ay,
      "right",
    );
    ay += 6.5;

    font(9.5, "normal");
    text("O restaurante recebe a mais por pedido:", left + 6, ay);
    font(10.5, "bold", GREEN);
    text(
      s.restaurantExtraPerOrder > 0 ? `+${eur(s.restaurantExtraPerOrder)} por pedido` : "Margem 100% protegida",
      right - 6,
      ay,
      "right",
    );
    ay += 5.5;
    font(8.5, "normal", MUTED);
    text('"O cliente paga menos. Você não perde receita."', left + 6, ay);
    y += advBoxH + 6;

    // --- BLOCO 4: Payback da Taxa de Adesão ---
    if (s.paybackMonths && s.paybackMonths > 0) {
      const payBoxH = 22;
      doc.setFillColor(238, 244, 251);
      doc.setDrawColor(191, 219, 254);
      doc.setLineWidth(0.4);
      doc.roundedRect(left, y, width, payBoxH, 2.5, 2.5, "FD");

      let py = y + 7;
      font(9, "bold", BLUE);
      text("4. RETORNO DO INVESTIMENTO INICIAL (PAYBACK)", left + 6, py);
      py += 6.5;
      font(9.5, "normal");
      text(`Com a taxa de adesão única de ${eur(d.setupTotal)}, o investimento inicial recupera-se em:`, left + 6, py);
      font(11, "bold", BLUE);
      text(`~ ${s.paybackMonths.toFixed(1).replace(".", ",")} meses`, right - 6, py, "right");
      y += payBoxH + 6;
    }

    // Nota final transparente
    y += 2;
    font(8, "normal", MUTED);
    const disclaimer =
      "Nota: Este estudo reflete projeções indicativas calculadas com base nas informações facultadas pelo restaurante e estimativas SQV. Não constitui garantia de faturação nem de lucro líquido. Valores sem IVA.";
    for (const line of doc.splitTextToSize(clean(disclaimer), width) as string[]) {
      text(line, left, y);
      y += 4;
    }

    y += 4;
    font(8.5, "bold", BLUE);
    text(`Dúvidas sobre o estudo? Fale com ${CONTACT_NAME} (${CONTACT_PHONE_LABEL}) · ${MEETING_URL}`, left, y);
  }

  doc.save(`Orcamento-SQV-${restaurantSlug(input.restaurant)}.pdf`);
}
