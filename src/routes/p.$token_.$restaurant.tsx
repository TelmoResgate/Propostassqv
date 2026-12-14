import { createFileRoute } from "@tanstack/react-router";
import { PublicPresentation } from "@/components/presentation/PublicPresentation";
import { getPublicProposalMeta } from "@/lib/proposal-meta.functions";

export const Route = createFileRoute("/p/$token_/$restaurant")({
  ssr: "data-only",
  loader: async ({ params }) => {
    return getPublicProposalMeta({ data: { token: params.token } });
  },
  head: ({ loaderData }) => {
    const restaurant = loaderData?.restaurant;
    const title = restaurant ? `Proposta preparada para ${restaurant} · SQV` : "Apresentação SQV — Sistema Que Vende";
    const desc = loaderData?.opportunity || "Proposta SQV personalizada para canal próprio sem comissões.";

    const meta: Array<{ title: string } | { name?: string; property?: string; content: string }> = [
      { title },
      { name: "description", content: desc },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: title },
      { property: "og:description", content: desc },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: loaderData?.image ? "summary_large_image" : "summary" },
    ];

    if (loaderData?.image) {
      meta.push(
        { property: "og:image", content: loaderData.image },
        { name: "twitter:image", content: loaderData.image },
      );
    }

    return { meta };
  },
  component: RestaurantPresentation,
});

function RestaurantPresentation() {
  const { token } = Route.useParams();
  return <PublicPresentation token={token} />;
}
