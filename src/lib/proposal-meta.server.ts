import { openProposal } from "@/lib/clone.server";
import { RESEARCH_KEY, type LeadResearch } from "@/lib/research";

export interface ProposalPublicMeta {
  restaurant: string | null;
  image: string | null;
  opportunity: string | null;
}

export async function fetchProposalPublicMeta(token: string): Promise<ProposalPublicMeta | null> {
  const proposal = await openProposal(token);
  if (!proposal) return null;

  const payload = proposal.payload;
  const restaurant = (payload["restaurant"] as string) || null;
  const logoUrl = (payload["logo_url"] as string) || null;
  
  const answers = (payload["answers"] as Record<string, unknown> | undefined) ?? {};
  const research = answers[RESEARCH_KEY] as LeadResearch | undefined;

  const image = research?.photo_url || logoUrl || null;
  const opportunity = research?.opportunity || null;

  return {
    restaurant,
    image,
    opportunity,
  };
}
