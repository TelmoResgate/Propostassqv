export type LeadResearch = {
  photo_url?: string | null;
  og_image_url?: string | null;
  photo_focus?: { x: number; y: number } | null;
  liked?: string | null;
  seen?: string[];
  opportunity?: string | null;
};

export const RESEARCH_KEY = "research";

const CHANNEL_LABELS: Record<string, string> = {
  ubereats: "Uber Eats",
  glovo: "Glovo",
  takeaway: "Takeaway próprio",
  whatsapp: "Pedidos WhatsApp",
  ifood: "iFood",
  bolt: "Bolt Food",
};

/** Deriva no máximo 4 etiquetas factuais estritamente a partir dos campos preenchidos na lead. */
export function deriveSeenTags(info: {
  services?: string[];
  channels?: string[];
  num_locations?: number | null;
  location?: string | null;
  website?: string | null;
}): string[] {
  const tags: string[] = [];

  // Canais existentes na lead
  const allChannels = [...(info.channels ?? []), ...(info.services ?? [])];
  for (const ch of allChannels) {
    const norm = ch.toLowerCase().replace(/[\s_-]/g, "");
    const label = CHANNEL_LABELS[norm] || ch;
    if (!tags.includes(label)) tags.push(label);
  }

  // Estabelecimentos e localização
  if (info.num_locations && info.num_locations > 0) {
    const loc = info.location?.trim();
    const countText = `${info.num_locations} ${info.num_locations === 1 ? "estabelecimento" : "estabelecimentos"}`;
    tags.push(loc ? `${countText} em ${loc}` : countText);
  } else if (info.location?.trim()) {
    tags.push(info.location.trim());
  }

  // Website existente
  if (info.website?.trim()) {
    tags.push("Website ativo");
  }

  return tags.slice(0, 4).map((t) => (t.length > 40 ? t.slice(0, 37) + "…" : t));
}
