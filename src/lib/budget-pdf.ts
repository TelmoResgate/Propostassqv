import logo from "@/assets/sqv-logo.png.asset.json";
import type { BusinessStructure } from "@/lib/discovery";
import { CONTACT_NAME, CONTACT_PHONE_LABEL, MEETING_URL, restaurantSlug } from "@/lib/presentation-link";
import { computeConfiguredBudget, eur, publicConditions, type Calc } from "@/lib/sqv";

export type BudgetPdfInput = {
  restaurant: string | null;
  plan: { id: string; name: string; monthly: number | null; setup_fee: number | null; features: string[] };
  extras: { id: string; name: string; price: number | null; unit: string | null }[];
  calc: Calc;
  setupTotal?: number | undefined;
  structure?: BusinessStructure | undefined;
};

type Row = [label: string, value: string];
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Budget-only content of the PDF, taken from the same calculation the budget slide shows. */
export function budgetDocument({ restaurant, plan, extras, calc, setupTotal, structure }: BudgetPdfInput) {
  const computed = computeConfiguredBudget(calc, plan, extras);
  const b = { ...computed, setupTotal: setupTotal ?? computed.setupTotal };
  const groups = b.groups.map((g, i) => {
    const nif = structure?.nifs?.[i];
    const rows: Row[] = [["Plano + restaurantes físicos", eur(g.base)]];
    if (g.brands > 0) rows.push([`${g.brands === 1 ? "Marca virtual" : "Marcas virtuais"} (${g.brands})`, eur(g.brandCost)]);
    if (g.qr > 0) rows.push([`QR Code · ${plural(g.qr, "restaurante", "restaurantes")}`, eur(g.qrCost)]);
    if (g.reservations > 0) rows.push([`Reservas · ${plural(g.reservations, "restaurante", "restaurantes")}`, g.reservationCost > 0 ? eur(g.reservationCost) : "Incluído no plano"]);
    return {
      title: `${nif?.name?.trim() || `NIF ${g.nif}`} · ${plural(g.locations, "restaurante físico", "restaurantes físicos")}`,
      names: (nif?.locationNames ?? []).slice(0, g.locations).map((n) => n.trim()).filter(Boolean).join(" · "),
      rows, total: `${eur(g.total)} / mês`,
    };
  });
  const summary: Row[] = [
    ["Taxa de Adesão única", eur(b.setupTotal)],
    ["Investimento mensal global", `${eur(b.monthlyTotal)} / mês (+ IVA)`],
    ["Custo médio por localização física", `${eur(b.averagePerLocation)} / mês`],
  ];
  const note = `Inclui ${b.storefronts} localizações${b.brands > 0 ? `/marcas virtuais no total (${b.locations} físicas + ${plural(b.brands, "marca virtual", "marcas virtuais")})` : " físicas no total"} · fica por menos de ${eur(b.dailyPerStorefront)} por dia por restaurante${b.brands > 0 ? "/marca" : ""}. Valores sem IVA.`;
  return {
    restaurant: restaurant?.trim() || "o seu restaurante",
    plan: `${plan.id} · ${plan.name}`,
    features: [...plan.features.map(publicConditions).filter(Boolean), "0% por pedido e por reserva"],
    groups, summary, note,
    warning: b.missingPrices.length ? `Orçamento incompleto: preços por confirmar para ${b.missingPrices.join(", ")}.` : "",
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
  } catch { return null; }
}

const BLUE: [number, number, number] = [3, 88, 166];
const INK: [number, number, number] = [20, 28, 40];
const MUTED: [number, number, number] = [100, 112, 128];
const LOGO_RATIO = 314 / 975;

/** Build and download the budget PDF in the browser, with the official SQV logo. */
export async function downloadBudgetPdf(input: BudgetPdfInput) {
  const [{ jsPDF }, image] = await Promise.all([import("jspdf"), logoData()]);
  const d = budgetDocument(input);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = 18; const right = 192; const width = right - left; const bottom = 286;
  let y = 16;
  // The built-in fonts only cover Western characters, so non-breaking spaces become plain ones.
  const clean = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
  const text = (s: string, x: number, at: number, align: "left" | "right" = "left") => doc.text(clean(s), x, at, { align });
  const font = (size: number, style: "normal" | "bold", color = INK) => { doc.setFont("helvetica", style); doc.setFontSize(size); doc.setTextColor(...color); };
  const need = (h: number) => { if (y + h > bottom) { doc.addPage(); y = 20; } };

  if (image) doc.addImage(image, "PNG", left, y, 46, 46 * LOGO_RATIO);
  else { font(26, "bold", BLUE); text("SQV", left, y + 11); }
  font(13, "bold"); text("Proposta de orçamento", right, y + 6, "right");
  font(9, "normal", MUTED); text(new Date().toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" }), right, y + 11.5, "right");
  y += 19; doc.setDrawColor(...BLUE); doc.setLineWidth(0.6); doc.line(left, y, right, y); y += 9;

  font(9, "normal", MUTED); text("PREPARADO PARA", left, y); y += 8;
  font(20, "bold");
  for (const line of doc.splitTextToSize(clean(d.restaurant), width) as string[]) { text(line, left, y); y += 8.5; }
  y += 3;
  font(9, "normal", MUTED); text("PLANO", left, y); y += 6;
  font(14, "bold", BLUE); text(d.plan, left, y); y += 7;
  font(10, "normal");
  for (const f of d.features) for (const [i, line] of (doc.splitTextToSize(clean(f), width - 5) as string[]).entries()) {
    need(5.5); if (i === 0) { doc.setFillColor(...BLUE); doc.circle(left + 1, y - 1.2, 0.8, "F"); }
    text(line, left + 5, y); y += 5.2;
  }
  y += 3;

  for (const g of d.groups) {
    const h = 15 + (g.names ? 5 : 0) + g.rows.length * 6 + 10;
    need(h + 5);
    doc.setDrawColor(210, 218, 228); doc.setLineWidth(0.3); doc.roundedRect(left, y, width, h, 2.5, 2.5);
    let row = y + 8;
    font(11, "bold"); text(g.title, left + 6, row);
    if (g.names) { row += 5; font(9, "normal", MUTED); text((doc.splitTextToSize(clean(g.names), width - 12) as string[])[0] ?? "", left + 6, row); }
    row += 8;
    font(10, "normal");
    for (const [label, value] of g.rows) { text(label, left + 6, row); text(value, right - 6, row, "right"); row += 6; }
    doc.setDrawColor(225, 230, 238); doc.line(left + 6, row - 3, right - 6, row - 3);
    font(11, "bold"); text("Total mensal", left + 6, row + 3); font(12, "bold", BLUE); text(g.total, right - 6, row + 3, "right");
    y += h + 4;
  }

  const noteLines = doc.setFontSize(8.5).splitTextToSize(clean(d.note), width - 12) as string[];
  const summaryHeight = 13 + d.summary.length * 7.5 + noteLines.length * 4.2 + 5;
  need(summaryHeight + 6);
  doc.setFillColor(238, 244, 251); doc.roundedRect(left, y, width, summaryHeight, 2.5, 2.5, "F");
  let row = y + 8;
  font(9, "bold", BLUE); text(d.groups.length > 1 ? "RESUMO GLOBAL DO GRUPO" : "RESUMO GLOBAL", left + 6, row); row += 8;
  for (const [label, value] of d.summary) { font(10.5, "normal"); text(label, left + 6, row); font(11.5, "bold"); text(value, right - 6, row, "right"); row += 7.5; }
  font(8.5, "normal", MUTED);
  for (const line of noteLines) { text(line, left + 6, row); row += 4.2; }
  y += summaryHeight + 6;
  if (d.warning) { need(8); font(9.5, "bold", [180, 40, 40]); text(d.warning, left, y); y += 8; }

  if (y + 22 > 293) { doc.addPage(); y = 20; }
  y += 2;
  font(12, "bold"); text("Quer uma reunião de apresentação por Google Meet?", left, y); y += 6;
  font(10, "normal"); text(`Agende diretamente na agenda de ${CONTACT_NAME}:`, left, y); y += 5.5;
  font(10, "bold", BLUE); doc.textWithLink(MEETING_URL, left, y, { url: MEETING_URL }); y += 8;
  font(10, "normal", MUTED); text(`${CONTACT_NAME} · ${CONTACT_PHONE_LABEL}`, left, y);

  doc.save(`Orcamento-SQV-${restaurantSlug(input.restaurant)}.pdf`);
}
