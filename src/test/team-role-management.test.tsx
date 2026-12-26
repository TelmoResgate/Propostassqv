import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentType } from "react";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  remove: vi.fn(),
  neq: vi.fn(),
  invalidateQueries: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }) }));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
  useQuery: (options: { queryKey: string[] }) => ({
    data: options.queryKey[0] === "users" ? [{
      id: "member", full_name: "Comercial de teste", email: "test@example.com",
      role: "team_leader", isTeamLeader: true, isAdmin: false, isPending: false,
    }] : undefined,
  }),
}));
vi.mock("@/lib/queries", () => ({
  settingsQ: { queryKey: ["settings"] },
  useMe: () => ({ data: { isAdmin: true, user: { id: "admin", email: "admin@example.com" } } }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: mocks.error } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ insert: mocks.insert, delete: mocks.remove }) },
}));

import { Route } from "@/routes/_authenticated/configuracoes";
const Config = (Route as unknown as { options: { component: ComponentType } }).options.component;

describe("Gestão de cargos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.neq.mockResolvedValue({ error: null });
    mocks.remove.mockReturnValue({ eq: () => ({ neq: mocks.neq }) });
  });

  it("permite escolher Team Leader e só remove o cargo anterior após gravar o novo", async () => {
    mocks.insert.mockResolvedValue({ error: null });
    render(<Config />);
    const select = screen.getByRole("combobox");
    expect((select as HTMLSelectElement).value).toBe("team_leader");
    fireEvent.change(select, { target: { value: "consultor" } });
    await waitFor(() => expect(mocks.neq).toHaveBeenCalledWith("role", "consultor"));
    expect(mocks.insert).toHaveBeenCalledWith({ user_id: "member", role: "consultor" });
    expect(mocks.insert.mock.invocationCallOrder[0]).toBeLessThan(mocks.remove.mock.invocationCallOrder[0]!);
  });

  it("preserva o cargo anterior quando não consegue gravar o novo", async () => {
    mocks.insert.mockResolvedValue({ error: { message: "Sem permissão" } });
    render(<Config />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "consultor" } });
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Erro ao alterar cargo: Sem permissão"));
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});