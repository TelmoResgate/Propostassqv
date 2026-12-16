import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PresentationViewer } from "./PresentationViewer";

vi.mock("./Slide", async (importOriginal) => ({
  ...await importOriginal<typeof import("./Slide")>(),
  Slide: ({ id }: { id: string }) => <output data-testid="slide">{id}</output>,
}));
afterEach(cleanup);
const payload = { modules: ["intro", "calculadora", "plano", "fim"], current_index: 0, notes: "privado" };
const current = () => screen.getByTestId("slide").textContent;

describe("navegação independente da lead", () => {
  it("reabrir recupera o diapositivo local sem escrever na reunião", () => {
    sessionStorage.setItem("slide-test", "plano");
    render(<PresentationViewer payload={payload} storageKey="slide-test" />);
    expect(current()).toBe("plano");
    fireEvent.click(screen.getByRole("button", { name: "Diapositivo seguinte" }));
    expect(sessionStorage.getItem("slide-test")).toBe("fim");
    sessionStorage.removeItem("slide-test");
  });
  it("navega de um slide sem gate para um slide com gate sem erros de render", () => {
    const p = { ...payload, modules: ["intro", "m_reservas", "plano", "fim"] };
    render(
      <PresentationViewer
        payload={p}
        gate={(id) => (id === "m_reservas" ? <div data-testid="gate-active">Pergunta obrigatória</div> : null)}
      />,
    );
    expect(screen.queryByTestId("gate-active")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Diapositivo seguinte" }));
    expect(screen.getByTestId("gate-active")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Diapositivo seguinte" })).toBeDisabled();
  });
  it("setas e teclado respeitam os limites", () => {
    render(<PresentationViewer payload={payload} />);
    expect(screen.getByRole("button", { name: "Diapositivo anterior" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Diapositivo seguinte" }));
    expect(current()).toBe("calculadora");
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(current()).toBe("plano");
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(current()).toBe("calculadora");
    fireEvent.click(screen.getByRole("button", { name: /Ir para diapositivo 4/ }));
    expect(current()).toBe("fim");
    expect(screen.getByRole("button", { name: "Diapositivo seguinte" })).toBeDisabled();
  });
  it("alterações do consultor não substituem a escolha da lead", () => {
    const { rerender } = render(<PresentationViewer payload={payload} />);
    fireEvent.click(screen.getByRole("button", { name: /Ir para diapositivo 2/ }));
    rerender(<PresentationViewer payload={{ ...payload, current_index: 3 }} />);
    expect(current()).toBe("calculadora");
    rerender(
      <PresentationViewer
        payload={{ ...payload, modules: ["intro", "plano", "calculadora", "fim"], current_index: 1 }}
      />,
    );
    expect(current()).toBe("calculadora");
  });
  it("recusar um módulo continua no próximo, sem regressar ao início", () => {
    const p = { ...payload, modules: ["intro", "reservas", "plano", "fim"] };
    const { rerender } = render(<PresentationViewer payload={p} />);
    fireEvent.click(screen.getByRole("button", { name: "Diapositivo seguinte" }));
    expect(current()).toBe("reservas");
    rerender(<PresentationViewer payload={p} hidden={["reservas"]} />);
    expect(current()).toBe("plano");
  });
  it("não avança por teclado antes de responder à pergunta do módulo", () => {
    render(
      <PresentationViewer payload={payload} gate={(id) => (id === "intro" ? <input aria-label="Resposta" /> : null)} />,
    );
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("button", { name: "Diapositivo seguinte" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Resposta" })).toBeInTheDocument();
  });
});
