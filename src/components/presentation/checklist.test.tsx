import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Slide, type DeckData } from "./Slide";
import { normalizeCalc } from "@/lib/sqv";

const data: DeckData = {
  restaurant: "Restaurante de teste",
  needs: [],
  modules: [
    { id: "a", title: "Primeiro desafio", benefits: [] },
    { id: "b", title: "Segundo desafio", benefits: [] },
  ],
  calc: normalizeCalc({}),
  plan: null,
  planReason: null,
  extras: [],
  registerUrl: "",
  demoUrl: null,
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("gravação da checklist", () => {
  it("preserva as duas escolhas feitas antes de gravar", () => {
    vi.useFakeTimers();
    const save = vi.fn();
    render(<Slide id="intro" data={data} onAnswers={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Primeiro desafio" }));
    fireEvent.click(screen.getByRole("button", { name: "Segundo desafio" }));
    act(() => vi.advanceTimersByTime(400));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ "modulo.a.ver": "sim", "modulo.b.ver": "sim" });
  });

  it("grava as escolhas pendentes antes de avançar", () => {
    vi.useFakeTimers();
    const calls: string[] = [];
    const save = vi.fn(() => calls.push("guardar"));
    render(<Slide id="intro" data={data} onAnswers={save} onNext={() => calls.push("avançar")} />);
    fireEvent.click(screen.getByRole("button", { name: "Primeiro desafio" }));
    fireEvent.click(screen.getByRole("button", { name: "Ver apresentação personalizada" }));
    expect(save).toHaveBeenCalledWith({ "modulo.a.ver": "sim" });
    expect(calls).toEqual(["guardar", "avançar"]);
    act(() => vi.advanceTimersByTime(400));
    expect(save).toHaveBeenCalledTimes(1);
  });
});