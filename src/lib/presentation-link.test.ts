import { describe, expect, it } from "vitest";
import { leadWhatsAppUrl, linkExpired, linkExpiry, linkStatus, presentationPath, reactivationUrl } from "./presentation-link";

describe("ligações da reunião", () => {
  it("termina no nome do restaurante e conserva o token privado", () => {
    expect(presentationPath("segredo-unico", "Restaurante São João!")).toBe("/p/segredo-unico/restaurante-sao-joao");
  });
  it("dura exatamente uma semana desde a conclusão ou reativação", () => {
    expect(linkExpiry(new Date("2026-11-29T01:54:00Z"))).toBe("2026-12-06T01:54:00.000Z");
  });
  it("expira no instante limite e não antes", () => {
    expect(linkExpired("2026-12-06T01:54:00Z", new Date("2026-12-06T01:53:59Z"))).toBe(false);
    expect(linkExpired("2026-12-06T01:54:00Z", new Date("2026-12-06T01:54:00Z"))).toBe(true);
  });
  it("expõe a validade como booleano para os cartões da proposta", () => {
    const now = new Date("2026-12-06T01:54:00Z");
    expect(linkStatus("2026-12-06T01:54:01Z", now).expired).toBe(false);
    expect(linkStatus("2026-12-06T01:54:00Z", now).expired).toBe(true);
    expect(linkStatus(null, now).expired).toBe(true);
  });
  it("o WhatsApp dirige o pedido ao 916491770 com o link para reativar", () => {
    const url = new URL(reactivationUrl("https://exemplo.pt/p/segredo/restaurante"));
    expect(url.pathname).toBe("/351916491770");
    expect(url.searchParams.get("text")).toContain("https://exemplo.pt/p/segredo/restaurante");
  });
  it("o WhatsApp da lead abre no WhatsApp Web, aceita números com e sem indicativo e recusa números incompletos", () => {
    expect(leadWhatsAppUrl("+351 933 152 238")).toBe("https://web.whatsapp.com/send?phone=351933152238");
    expect(leadWhatsAppUrl("933 152 238")).toBe("https://web.whatsapp.com/send?phone=351933152238");
    expect(leadWhatsAppUrl("+351 936 477 09")).toBeNull();
    expect(leadWhatsAppUrl(null)).toBeNull();
  });
});
