import { LogoField } from "@/components/LogoField";
import { useLeadDraft } from "@/lib/useLeadDraft";

export function MeetingLogo({ leadId }: { leadId: string }) {
  const { lead, update, saving } = useLeadDraft(leadId);
  if (!lead) return null;
  return <div className="mb-5 max-w-xl">
    <LogoField value={lead.logo_url} onChange={(value) => update("logo_url", value)} />
    <p className="mt-1 text-xs text-muted-foreground">{saving === "saving" ? "A guardar…" : "Guardado automaticamente"}</p>
  </div>;
}