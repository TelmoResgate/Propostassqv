import { describe, expect, it } from "vitest";
import { renderProposalEmailHtml } from "./email-template";

describe("renderProposalEmailHtml", () => {
  it("neutraliza marcação escrita na mensagem, no nome e no restaurante", () => {
    const html = renderProposalEmailHtml({
      restaurant: "<b>Casa</b>",
      contactName: "<img src=x onerror=alert(1)>",
      proposalUrl: 'https://exemplo.pt/p/abc"><script>alert(1)</script>',
      customMessage: '<a href="https://mau.example">clique</a>\nsegunda linha',
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain('<a href="https://mau.example">');
    expect(html).not.toContain("<b>Casa</b>");
    expect(html).toContain("&lt;b&gt;Casa&lt;/b&gt;");
    expect(html).toContain("clique&lt;/a&gt;<br/>segunda linha");
  });
});
