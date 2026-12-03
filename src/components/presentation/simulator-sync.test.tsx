import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PresentationViewer } from "./PresentationViewer";
import { computeStrategy, eur, normalizeCalc, withPlatformMarkup } from "@/lib/sqv";

describe("sincronização entre os simuladores", () => {
  it("alterar o sobrepreço no primeiro diapositivo atualiza a diferença de receita no segundo", () => {
    const initial = normalizeCalc({ orderTicket: 20, orders: 600, transfer: 30, lossCommission: 30, commission: 30, platformMarkup: 12.5, markupAdjusted: true });
    const changed = withPlatformMarkup(initial, 25);
    const before = eur(computeStrategy(initial).strat.revenueDiff);
    const after = eur(computeStrategy(changed).strat.revenueDiff);
    expect(after).not.toBe(before);

    render(<PresentationViewer payload={{ modules: ["calculadora", "estrategia"], current_index: 0, calc: initial, module_content: [], plan: null }} />);
    fireEvent.change(screen.getByRole("spinbutton", { name: "Sobrepreço nas plataformas face à carta" }), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Diapositivo seguinte" }));

    const difference = screen.getByText("Diferença de receita").parentElement;
    const plain = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();
    expect(plain(difference?.textContent)).toContain(plain(after));
    expect(plain(difference?.textContent)).not.toContain(plain(before));
  });
});
