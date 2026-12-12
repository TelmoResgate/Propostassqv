import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LeadNumbersScreen } from "./LeadNumbers";
import { LEAD_NUMBER_KEYS } from "@/lib/sqv";

describe("comissão no ecrã Os seus números", () => {
  it("aceita um valor livre e os atalhos 20, 25, 30 e 33%", () => {
    const onChange = vi.fn();
    render(<LeadNumbersScreen answers={{}} onChange={onChange} />);
    const field = screen.getByLabelText("Comissão média que paga às plataformas (%)");
    fireEvent.change(field, { target: { value: "27,5" } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ [LEAD_NUMBER_KEYS.commission]: 27.5 }));
    const group = screen.getByRole("group", { name: "Atalhos de comissão média" });
    for (const option of [20, 25, 30, 33]) {
      fireEvent.click(within(group).getByRole("button", { name: `${option}%` }));
      expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ [LEAD_NUMBER_KEYS.commission]: option }));
    }
    expect(screen.getByText("Se paga comissões diferentes, indique a média.")).toBeInTheDocument();
  });
});
