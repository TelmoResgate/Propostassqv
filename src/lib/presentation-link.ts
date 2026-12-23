export const LINK_DAYS = 7;
export const REACTIVATION_PHONE = "351916491770";
export const CONTACT_NAME = "Telmo Resgate";
export const CONTACT_PHONE_LABEL = "916 491 770";
/** How the consultant signs the proposal: one line per role. */
export const CONTACT_ROLES = ["Head of Growth and Sales · SQV", "CEO · Delivery Masters Portugal"] as const;
/** WhatsApp chat with the consultant, optionally with a first message. */
export const consultantWhatsAppUrl = (text = "") =>
  `https://wa.me/${REACTIVATION_PHONE}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
/** Consultant's public booking page for a Google Meet presentation. */
export const MEETING_URL = "https://calendar.app.google/F7ZtiUgBWBYGk5q68";

export function restaurantSlug(name: string | null | undefined) {
  return (
    (name ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 100)
      .replace(/-$/, "") || "restaurante"
  );
}

export function presentationPath(token: string, restaurant: string | null | undefined) {
  return `/p/${encodeURIComponent(token)}/${restaurantSlug(restaurant)}`;
}

export function linkExpiry(now = new Date()) {
  return new Date(now.getTime() + LINK_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export function linkExpired(expires: string | null, now = new Date()) {
  return !expires || !Number.isFinite(Date.parse(expires)) || Date.parse(expires) <= now.getTime();
}

export function reactivationUrl(link: string) {
  const text = `Olá Telmo Resgate, gostaria de pedir a reativação do link da reunião: ${link}`;
  return `https://wa.me/${REACTIVATION_PHONE}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp link to a lead's own number; opens WhatsApp Web directly in the browser so it uses your active web session (916491770) instead of launching the desktop app. */
export function leadWhatsAppUrl(phone: string | null | undefined, text = "", target: "web" | "wa.me" = "web") {
  let digits = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (digits.length === 9) digits = `351${digits}`;
  // A Portuguese country code without all nine local digits is incomplete, not an international number.
  if (digits.startsWith("351") && digits.length !== 12) return null;
  if (digits.length < 11 || digits.length > 15) return null;
  if (target === "web") {
    return `https://web.whatsapp.com/send?phone=${digits}${text ? `&text=${encodeURIComponent(text)}` : ""}`;
  }
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export const toPtDigits = (raw: string): string => {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  return d.length === 9 ? `351${d}` : d;
};

/** Validity shown to the consultant next to a proposal link. */
export function linkStatus(expires: string | null, now = new Date()) {
  if (!linkExpired(expires, now))
    return { expired: false, label: `Ativo até ${new Date(expires as string).toLocaleDateString("pt-PT")}` };
  const days =
    expires && Number.isFinite(Date.parse(expires))
      ? Math.floor((now.getTime() - Date.parse(expires)) / 86_400_000)
      : null;
  return {
    expired: true,
    label:
      days == null
        ? "Sem validade definida"
        : days < 1
          ? "Expirou hoje"
          : `Expirado há ${days} ${days === 1 ? "dia" : "dias"}`,
  };
}

export const CANONICAL_ORIGIN = "https://propostassqv.lovable.app";

export function publicProposalUrl(token: string, restaurant: string | null | undefined) {
  return `${CANONICAL_ORIGIN}${presentationPath(token, restaurant)}`;
}

export async function reactivateProposalLink(meetingId: string): Promise<string> {
  const { supabase } = await import("@/integrations/supabase/client");
  const expires = new Date(Date.now() + 7 * 86_400_000).toISOString();
  const { error } = await supabase.from("meetings").update({ token_expires_at: expires }).eq("id", meetingId);
  if (error) throw error;
  return expires;
}
