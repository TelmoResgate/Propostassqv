import { useState } from "react";
import { CalendarDays, FileDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MEETING_URL } from "@/lib/presentation-link";
import type { BudgetPdfInput } from "@/lib/budget-pdf";

/** Next steps under the final budget: book a Google Meet with the consultant or keep the budget as a PDF. */
export function BudgetActions(props: BudgetPdfInput) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      // Loaded on demand: the PDF library is browser-only and large.
      const { downloadBudgetPdf } = await import("@/lib/budget-pdf");
      await downloadBudgetPdf(props);
    } catch {
      toast.error("Não foi possível gerar o PDF. Tente novamente.");
    } finally { setBusy(false); }
  };
  return (
    <section className="rounded-3xl border border-primary/40 bg-card/80 p-6" aria-label="Próximos passos">
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          <h3 className="font-display text-xl font-semibold">Quer uma reunião de apresentação por Google Meet com o Telmo?</h3>
          <p className="mt-2 text-sm text-muted-foreground">Escolha o dia e a hora que lhe dão mais jeito e esclarecemos todas as dúvidas sobre este orçamento.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg"><a href={MEETING_URL} target="_blank" rel="noreferrer"><CalendarDays /> Agendar uma reunião</a></Button>
          <Button variant="outline" size="lg" disabled={busy} onClick={() => void download()}><FileDown /> {busy ? "A gerar PDF…" : "Descarregar orçamento em PDF"}</Button>
        </div>
      </div>
    </section>
  );
}
