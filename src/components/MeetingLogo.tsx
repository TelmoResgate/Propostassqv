import { Field, TextInput } from "@/components/kit";
import { useLeadDraft } from "@/lib/useLeadDraft";

export function MeetingLogo({ leadId }: { leadId: string }) {
  const { lead, update, saving } = useLeadDraft(leadId);
  if (!lead) return null;
  return <div className="mb-5 max-w-xl">
    <Field label="Logótipo do restaurante (URL)">
      <TextInput type="url" placeholder="https://" value={lead.logo_url} onChange={(value) => update("logo_url", value || null)} />
    </Field>
    <p className="mt-1 text-xs text-muted-foreground">{saving === "saving" ? "A guardar…" : "Guardado automaticamente"}</p>
  </div>;
}