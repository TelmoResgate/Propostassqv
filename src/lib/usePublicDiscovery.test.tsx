import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { usePublicDiscovery } from "./usePublicDiscovery";
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
afterEach(() => { cleanup(); vi.useRealTimers(); rpc.mockReset(); });
it("guarda após 800 ms e recupera nomes, moradas e marcas sem perder respostas", async () => {
  vi.useFakeTimers(); rpc.mockResolvedValue({ error: null });
  const initial = { answers: { "mesa.jornada": "sim" }, structure: { nifs: [{ name: "NIF 1", locations: 1, locationNames: ["Lisboa"], locationAddresses: ["Rua da Prata"], virtualBrands: [1], virtualBrandNames: [["Burger"]] }] } };
  const { result } = renderHook(() => usePublicDiscovery("token-privado-longo-123456789", initial));
  expect(result.current.draft).toEqual(initial);
  act(() => result.current.update({ "reservas.jornada": "nao" }, null));
  await act(() => vi.advanceTimersByTimeAsync(799));
  expect(rpc).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(rpc).toHaveBeenCalledWith("save_public_discovery", expect.objectContaining({ _answers: { "mesa.jornada": "sim", "reservas.jornada": "nao" }, _structure: expect.objectContaining({ nifs: initial.structure.nifs, responseStatus: "draft" }) }));
  expect(result.current.status).toBe("saved");
});
it("a confirmação fica editável e uma alteração regressa a rascunho", async () => {
  vi.useFakeTimers(); rpc.mockResolvedValue({ error: null });
  const { result } = renderHook(() => usePublicDiscovery("token-privado-longo-123456789", { answers: {}, structure: {} }));
  act(() => result.current.update({}, null, true));
  await act(async () => { await result.current.flush(); });
  expect(result.current.draft?.structure.responseStatus).toBe("validated");
  act(() => result.current.update({ "mesa.jornada": "nao" }, null));
  expect(result.current.draft?.structure.responseStatus).toBe("draft");
});
it("não declara sucesso quando a gravação falha", async () => {
  vi.useFakeTimers(); rpc.mockResolvedValue({ error: { message: "Ligação expirada" } });
  const { result } = renderHook(() => usePublicDiscovery("token-privado-longo-123456789", { answers: {}, structure: {} }));
  act(() => result.current.update({ x: 1 }, null));
  await act(async () => { expect(await result.current.flush()).toBe(false); });
  expect(result.current.status).toBe("error");
  expect(result.current.savedAt).toBeNull();
});