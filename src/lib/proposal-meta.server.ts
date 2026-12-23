import { openProposal } from "@/lib/clone.server";
import { RESEARCH_KEY, type LeadResearch } from "@/lib/research";

export interface ProposalPublicMeta {
  restaurant: string | null;
  image: string;
  imageType: string;
  imageWidth: number | null;
  imageHeight: number | null;
  opportunity: string | null;
}

const DEFAULT_OG_IMAGE =
  "https://propostassqv.lovable.app/__l5e/assets-v1/c9526d6c-d4fc-4f4b-9785-9365e08c6893/sqv-logo.png";

function toAbsoluteUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/")) return `https://propostassqv.lovable.app${url}`;
  return url;
}

export async function fetchProposalPublicMeta(token: string): Promise<ProposalPublicMeta | null> {
  const proposal = await openProposal(token);
  if (!proposal) return null;

  const payload = proposal.payload;
  const restaurant = (payload["restaurant"] as string) || null;
  const logoUrl = (payload["logo_url"] as string) || null;

  const answers = (payload["answers"] as Record<string, unknown> | undefined) ?? {};
  const research = answers[RESEARCH_KEY] as LeadResearch | undefined;

  const ogImage = toAbsoluteUrl(research?.og_image_url);
  const resolvedImage = ogImage || toAbsoluteUrl(research?.photo_url) || toAbsoluteUrl(logoUrl) || DEFAULT_OG_IMAGE;

  return {
    restaurant,
    image: resolvedImage,
    imageType: resolvedImage.toLowerCase().includes(".png")
      ? "image/png"
      : resolvedImage.toLowerCase().includes(".webp")
        ? "image/webp"
        : "image/jpeg",
    imageWidth: ogImage ? 1200 : null,
    imageHeight: ogImage ? 630 : null,
    opportunity: research?.opportunity || null,
  };
}
