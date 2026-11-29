import { createFileRoute } from "@tanstack/react-router";
import { PublicPresentation } from "@/components/presentation/PublicPresentation";

export const Route = createFileRoute("/p/$token_/$restaurant")({
  ssr: false,
  head: () => ({ meta: [
    { title: "Reunião do restaurante — SQV Sales Studio" },
    { name: "description", content: "Proposta SQV personalizada para o seu restaurante." },
    { property: "og:title", content: "Reunião do restaurante — SQV Sales Studio" },
    { property: "og:description", content: "Proposta SQV personalizada para o seu restaurante." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: RestaurantPresentation,
});

function RestaurantPresentation() {
  const { token } = Route.useParams();
  return <PublicPresentation token={token} />;
}