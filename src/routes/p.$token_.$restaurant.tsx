import { createFileRoute } from "@tanstack/react-router";
import { PublicPresentation } from "@/components/presentation/PublicPresentation";
import { getPublicProposalMeta } from "@/lib/proposal-meta.functions";

const CANONICAL_ORIGIN = "https://propostassqv.lovable.app";

export const Route = createFileRoute("/p/$token_/$restaurant")({
  ssr: "data-only",
  loader: async ({ params }) => {
    return getPublicProposalMeta({ data: { token: params.token } });
  },
  head: ({ loaderData, params }) => {
    const restaurant = loaderData?.restaurant;
    const title = restaurant ? `${restaurant} — proposta de canal próprio | SQV` : "Proposta de canal próprio | SQV";
    const desc = restaurant
      ? `Loja online e app com a marca do ${restaurant}, 0% de comissão por pedido. Veja a proposta preparada para si.`
      : "Loja online e app de canal próprio, 0% de comissão por pedido. Veja a proposta preparada para si.";

    const canonicalUrl = `${CANONICAL_ORIGIN}/p/${encodeURIComponent(params.token)}/${encodeURIComponent(params.restaurant)}`;
    const image = loaderData?.image;

    const meta: Array<{ title: string } | { name?: string; property?: string; content: string }> = [
      { title },
      { name: "description", content: desc },
      { name: "googlebot", content: "noindex, nofollow" },
      { name: "bingbot", content: "noindex, nofollow" },
      { property: "og:site_name", content: "SQV · Sistema Que Vende" },
      { property: "og:title", content: title },
      { property: "og:description", content: desc },
      { property: "og:url", content: canonicalUrl },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: desc },
    ];

    if (image) {
      meta.push({ property: "og:image", content: image }, { name: "twitter:image", content: image });
      if (loaderData?.imageType) meta.push({ property: "og:image:type", content: loaderData.imageType });
      if (loaderData?.imageWidth) meta.push({ property: "og:image:width", content: String(loaderData.imageWidth) });
      if (loaderData?.imageHeight) meta.push({ property: "og:image:height", content: String(loaderData.imageHeight) });
    }

    return { meta };
  },
  component: RestaurantPresentation,
});

function RestaurantPresentation() {
  const { token } = Route.useParams();
  return <PublicPresentation token={token} />;
}
