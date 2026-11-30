import logo from "@/assets/sqv-logo.png.asset.json";
import type { BusinessStructure } from "@/lib/discovery";
import { CONTACT_NAME, CONTACT_PHONE_LABEL, MEETING_URL, restaurantSlug } from "@/lib/presentation-link";
import {
  AVERAGE_LABEL,
  brandRowLabel,
  BUDGET_SUMMARY_TITLE,
  compositionLabel,
  computeConfiguredBudget,
  eur,
  physicalLabel,
  publicConditions,
  storefrontNote,
  type Calc,
} from "@/lib/sqv";

/**
 * Ganhos e poupanças estimados. Os valores vêm SEMPRE do mesmo cálculo que a apresentação
 * (simulador de estratégia + comparações de reservas/QR Code), nunca de números escritos à mão.
 * Quem chama o PDF calcula e passa aqui; o PDF só apresenta.
 */
export type BudgetGains = {
  /** % de pedidos que passam para o canal próprio no cenário do simulador (ex.: 30). */
  migratedPercent: number;
  /** Receita recuperada por mês nos pedidos migrados (= "Diferença de receita" do simulador). */
  recoveredRevenue: number;
  /** Mensalidade SÓ de Delivery e Takeaway (nunca o total do plano, que inclui reservas). */
  deliveryMonthlyFee: number;
  /** Só se o módulo estiver incluído no orçamento e a Lead tiver indicado o valor atual. */
  reservations?: { today: number; sqv: number; detail?: string } | undefined;
  qr?: { today: number; sqv: number; detail?: string } | undefined;
  /** true se algum número base veio de estimativa SQV (e não da Lead). */
  usesEstimates?: boolean | undefined;
  /** Por defeito, linhas com benefício <= 0 não são mostradas nem somadas. */
  showNegative?: boolean | undefined;
};

export type BudgetPdfInput = {
  restaurant: string | null;
  plan: { id: string; name: string; monthly: number | null; setup_fee: number | null; features: string[] };
  extras: { id: string; name: string; price: number | null; unit: string | null }[];
  calc: Calc;
  setupTotal?: number | undefined;
  structure?: BusinessStructure | undefined;
  /** Opcional: se não vier, o quadro de ganhos não aparece (ex.: plano S1 ou desligado pelo comercial). */
  gains?: BudgetGains | undefined;
};

type Row = [label: string, value: string];
type GainRow = { label: string; value: string; strong?: boolean };

export const GAINS_TITLE = "O que ganha com a SQV (estimativa mensal)";

/** Monta as linhas do quadro de ganhos. Devolve null quando não há benefício positivo para mostrar. */
export function gainsDocument(gains: BudgetGains | undefined, setupTotal: number) {
  if (!gains) return null;
  const showNegative = gains.showNegative === true;
  const rows: GainRow[] = [];
  let total = 0;

  // 1) Canal próprio (delivery e takeaway). As comissões evitadas já estão dentro da receita recuperada: não se somam à parte.
  const channelBenefit = gains.recoveredRevenue - gains.deliveryMonthlyFee;
  if (channelBenefit > 0 || showNegative) {
    rows.push({
      label: `Receita recuperada (${Math.round(gains.migratedPercent)}% dos pedidos no canal próprio)`,
      value: `+${eur(gains.recoveredRevenue)}`,
    });
    rows.push({ label: "Mensalidade Delivery e Takeaway", value: `-${eur(gains.deliveryMonthlyFee)}` });
    rows.push({
      label: "Benefício do canal próprio",
      value: `${channelBenefit >= 0 ? "+" : "-"}${eur(Math.abs(channelBenefit))}`,
      strong: true,
    });
    if (channelBenefit > 0) total += channelBenefit;
  }

  // 2) Reservas e QR Code: só com valor atual indicado e módulo incluído (quem chama já filtra).
  const module = (name: string, m: { today: number; sqv: number; detail?: string } | undefined) => {
    if (!m || !(m.today > 0)) return;
    const saving = m.today - m.sqv;
    if (saving <= 0 && !showNegative) return;
    const detail = m.detail ? ` (${m.detail})` : "";
    rows.push({
      label: `${name}: paga hoje ${eur(m.today)}${detail}, com a SQV ${eur(m.sqv)}`,
      value: `${saving >= 0 ? "+" : "-"}${eur(Math.abs(saving))}`,
      strong: true,
    });
    if (saving > 0) total += saving;
  };
  module("Reservas", gains.reservations);
  module("QR Code", gains.qr);

  if (!(total > 0) || rows.length === 0) return null;

  rows.push({ label: "Benefício mensal estimado", value: `${eur(total)} / mês`, strong: true });
  if (setupTotal > 0) {
    const months = setupTotal / total;
    rows.push({
      label: "Recupera a taxa de adesão em cerca de",
      value: `${months.toLocaleString("pt-PT", { maximumFractionDigits: 1 })} meses`,
    });
  }

  const base = gains.usesEstimates
    ? "Estimativa com base nos números que indicou e em estimativas SQV"
    : "Estimativa com base nos números que indicou";
  const note = `${base}, com ${Math.round(gains.migratedPercent)}% dos pedidos a passar para o canal próprio. Não é lucro líquido nem garantia de resultado. Valores sem IVA.`;
  return { title: GAINS_TITLE, rows, note, total };
}

/** Budget-only content of the PDF, taken from the same calculation the budget slide shows. */
export function budgetDocument({ restaurant, plan, extras, calc, setupTotal, structure, gains }: BudgetPdfInput) {
  const computed = computeConfiguredBudget(calc, plan, extras);
  const b = { ...computed, setupTotal: setupTotal ?? computed.setupTotal };
  const groups = b.groups.map((g, i) => {
    const nif = structure?.nifs?.[i];
    const rows: Row[] = [["Plano + restaurantes físicos", eur(g.base)]];
    if (g.brands > 0) rows.push([brandRowLabel(g.brands), eur(g.brandCost)]);
    if (g.qr > 0) rows.push([`QR Code · ${physicalLabel(g.qr)}`, eur(g.qrCost)]);
    if (g.reservations > 0)
      rows.push([
        `Reservas · ${physicalLabel(g.reservations)}`,
        g.reservationCost > 0 ? eur(g.reservationCost) : "Incluído no plano",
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
    ["Taxa de Adesão única", eur(b.setupTotal)],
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
    gains: gainsDocument(gains, b.setupTotal),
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
const INK: [number, number, number] = [20, 28, 40];
const MUTED: [number, number, number] = [100, 112, 128];
const LOGO_RATIO = 314 / 975;

/** Build and download the budget PDF in the browser, with the official SQV logo. */
export async function downloadBudgetPdf(input: BudgetPdfInput) {
  const [{ jsPDF }, image] = await Promise.all([import("jspdf"), logoData()]);
  const d = budgetDocument(input);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = 18;
  const right = 192;
  const width = right - left;
  const bottom = 286;
  let y = 16;
  // The built-in fonts only cover Western characters, so non-breaking spaces become plain ones.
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
  text("PLANO", left, y);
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
  y += summaryHeight + 6;

  // Quadro de ganhos e poupanças (só aparece quando existe benefício positivo).
  if (d.gains) {
    const g = d.gains;
    const gainNote = doc.setFontSize(8.5).splitTextToSize(clean(g.note), width - 12) as string[];
    const gainHeight = 13 + g.rows.length * 7.5 + gainNote.length * 4.2 + 5;
    need(gainHeight + 6);
    doc.setFillColor(232, 246, 238);
    doc.roundedRect(left, y, width, gainHeight, 2.5, 2.5, "F");
    let gr = y + 8;
    font(9, "bold", GREEN);
    text(g.title.toUpperCase(), left + 6, gr);
    gr += 8;
    for (const r of g.rows) {
      font(r.strong ? 10.5 : 10, r.strong ? "bold" : "normal");
      const label = (doc.splitTextToSize(clean(r.label), width - 50) as string[])[0] ?? r.label;
      text(label, left + 6, gr);
      font(r.strong ? 11.5 : 10.5, "bold", r.strong ? GREEN : INK);
      text(r.value, right - 6, gr, "right");
      gr += 7.5;
    }
    font(8.5, "normal", MUTED);
    for (const line of gainNote) {
      text(line, left + 6, gr);
      gr += 4.2;
    }
    y += gainHeight + 6;
  }

  if (d.warning) {
    need(8);
    font(9.5, "bold", [180, 40, 40]);
    text(d.warning, left, y);
    y += 8;
  }

  if (y + 22 > 293) {
    doc.addPage();
    y = 20;
  }
  y += 2;
  font(12, "bold");
  text("Quer uma reunião de apresentação por Google Meet?", left, y);
  y += 6;
  font(10, "normal");
  text(`Agende diretamente na agenda de ${CONTACT_NAME}:`, left, y);
  y += 5.5;
  font(10, "bold", BLUE);
  doc.textWithLink(MEETING_URL, left, y, { url: MEETING_URL });
  y += 8;
  font(10, "normal", MUTED);
  text(`${CONTACT_NAME} · ${CONTACT_PHONE_LABEL}`, left, y);

  doc.save(`Orcamento-SQV-${restaurantSlug(input.restaurant)}.pdf`);
}
