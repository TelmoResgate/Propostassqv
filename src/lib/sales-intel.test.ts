import { describe, expect, it } from "vitest";
import type { Lead, Meeting } from "./queries";
import { computeSalesIntel } from "./sales-intel";

const lead = {
  restaurant: "Vegan Sushi House",
  contact_name: "Telmo Resgate",
  phone: "933152238",
} as Lead;

describe("ligações do Sales Intelligence", () => {
  it("inclui o token e o restaurante nos cinco guiões e nas mensagens do WhatsApp Web", () => {
    const meeting = { public_token: "token-privado" } as Meeting;
    const scripts = computeSalesIntel(lead, meeting).scripts;
    expect(scripts).toHaveLength(5);
    const scriptsWithProposalLink = scripts.filter(
      (s) => s.id === "cold" || s.id === "fu1" || s.id === "fu3" || s.id === "closing",
    );
    for (const script of scriptsWithProposalLink) {
      expect(script.text).toContain("/p/token-privado/vegan-sushi-house");
      const url = new URL(script.waUrl!);
      expect(url.origin).toBe("https://web.whatsapp.com");
      const expectedText = script.id === "cold" ? (script.parts?.[0]?.text ?? script.text) : script.text;
      expect(url.searchParams.get("text")).toBe(expectedText);
    }
  });

  it("não inclui ligações de propostas quando não existe reunião", () => {
    for (const script of computeSalesIntel(lead, null).scripts) {
      expect(script.text).not.toContain("/p/");
      expect(script.text).not.toContain("undefined");
    }
  });
});