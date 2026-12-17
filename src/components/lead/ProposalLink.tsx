import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, MessageCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { logActivity, presentationSent, type Meeting } from "@/lib/queries";
import { LINK_DAYS, leadWhatsAppUrl, linkExpiry, linkStatus, presentationPath } from "@/lib/presentation-link";
import { normalizeCalc, type Calc } from "@/lib/sqv";
import { btn, Card } from "@/components/kit";
import { cn } from "@/lib/utils";
import { SendProposalEmailModal } from "./SendProposalEmailModal";

/** The lead's proposal link in the consultant's lead screen: share it or extend its validity, always the same link. */
export function ProposalLink({
  leadId,
  restaurant,
  contactName,
  email,
  meeting,
  status,
  phone,
  onSent,
}: {
  leadId: string;
  restaurant: string | null;
  contactName?: string | null;
  email?: string | null;
  meeting: Meeting;
  status: string;
  phone: string | null;
  onSent: (status: string) => void;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (!meeting.public_token) return null;
  const path = presentationPath(meeting.public_token, restaurant);
  const url = `${window.location.origin}${path}`;
  const state = linkStatus(meeting.token_expires_at);
  const unconfirmed = !!meeting.selected_plan && !normalizeCalc(meeting.calc as Partial<Calc>).structureConfirmed;

  const copy = async () => {
    if (state.expired) {
      toast.error("Reative a proposta antes de partilhar.");
      return;
    }
    if (unconfirmed) {
      toast.error("Confirme o orçamento na apresentação antes de partilhar.");
      return;
    }
    await navigator.clipboard.writeText(url);
    await sent();
    toast.success("Link da proposta copiado.");
  };

  const sent = async () => {
    onSent(await presentationSent(leadId, status, meeting.id));
    void qc.invalidateQueries({ queryKey: ["activities", leadId] });
  };

  const whatsapp = leadWhatsAppUrl(
    phone,
    `Olá! Preparei uma proposta rápida para ${restaurant?.trim() || "o seu restaurante"}: ${url}`,
  );
  const sendWhatsApp = async () => {
    if (state.expired) {
      toast.error("Reative a proposta antes de partilhar.");
      return;
    }
    if (unconfirmed) {
      toast.error("Confirme o orçamento na apresentação antes de partilhar.");
      return;
    }
    if (!whatsapp) return;
    window.open(whatsapp, "_blank", "noopener");
    await sent();
  };

    const reactivate = async () => {
    setBusy(true);
    const { error } = await supabase.from("meetings").update({ token_expires_at: linkExpiry() }).eq("id", meeting.id);
    if (!error) {
      // Ativa a oferta na lead ao reativar
      const { data: leadData } = await supabase.from("leads").select("discovery_answers").eq("id", leadId).maybeSingle();
      const current = (leadData?.discovery_answers as Record<string, string> | null) ?? {};
      if (current["extra.oferta_ativa"] !== "sim") {
        await supabase.from("leads").update({
          discovery_answers: { ...current, "extra.oferta_ativa": "sim" },
        }).eq("id", leadId);
      }
    }
    setBusy(false);
    if (error) {
      toast.error("Não foi possível reativar a proposta.");
      return;
    }
    await logActivity(
      leadId,
      "link_reativado",
      `Proposta ${state.expired ? "reativada" : "prolongada"} pelo comercial por ${LINK_DAYS} dias · mesmo link`,
      meeting.id,
    );
    qc.removeQueries({ queryKey: ["meeting", meeting.id] });
    for (const key of [["lead-meetings", leadId], ["meetings"], ["activities", leadId], ["lead", leadId]])
      void qc.invalidateQueries({ queryKey: key });
    toast.success(`Proposta ativa durante ${LINK_DAYS} dias. O link é o mesmo.`);
  };

    await logActivity(
      leadId,
      "link_reativado",
      `Proposta ${state.expired ? "reativada" : "prolongada"} pelo comercial por ${LINK_DAYS} dias · mesmo link`,
      meeting.id,
    );
    qc.removeQueries({ queryKey: ["meeting", meeting.id] });
    for (const key of [["lead-meetings", leadId], ["meetings"], ["activities", leadId]])
      void qc.invalidateQueries({ queryKey: key });
    toast.success(`Proposta ativa durante ${LINK_DAYS} dias. O link é o mesmo.`);
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display font-bold">Link da proposta</h2>
        <span
          className={cn(
            "rounded-full px-3 py-1 text-xs font-semibold",
            state.expired ? "bg-destructive/15 text-destructive" : "bg-primary/15 text-primary",
          )}
        >
          {state.label}
        </span>
      </div>
      <p className="mt-3 break-all rounded-xl border border-border bg-background/40 px-3 py-2 text-sm text-muted-foreground">
        {url}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Este link é sempre o mesmo: alterar o plano, o diagnóstico ou a apresentação nunca cria outro.
      </p>
      {unconfirmed && !state.expired && (
        <p className="mt-2 text-xs text-warning">
          Orçamento por confirmar: abra a apresentação e confirme-o antes de partilhar o link.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className={btn.ghost} onClick={() => void copy()}>
          <Copy className="h-4 w-4" /> Copiar link
        </button>
        {whatsapp && (
          <button className={btn.ghost} onClick={() => void sendWhatsApp()}>
            <MessageCircle className="h-4 w-4" /> Enviar por WhatsApp
          </button>
        )}

        {/* Envio por E-mail Oficial */}
        <SendProposalEmailModal
          leadId={leadId}
          meetingId={meeting.id}
          restaurant={restaurant}
          contactName={contactName ?? null}
          initialEmail={email ?? null}
          proposalUrl={url}
          status={status}
          onSent={onSent}
          disabled={state.expired || unconfirmed}
        />

        {!state.expired && (
          <a className={btn.ghost} href={path} target="_blank" rel="noreferrer">
            <ExternalLink className="h-4 w-4" /> Abrir proposta
          </a>
        )}
        <button disabled={busy} className={state.expired ? btn.primary : btn.ghost} onClick={() => void reactivate()}>
          <RefreshCw className="h-4 w-4" />{" "}
          {state.expired ? `Reativar proposta (+${LINK_DAYS} dias)` : `Prolongar por ${LINK_DAYS} dias`}
        </button>
      </div>
    </Card>
  );
}
