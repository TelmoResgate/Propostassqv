import { createFileRoute } from "@tanstack/react-router";
import { PublicPresentation } from "@/components/presentation/PublicPresentation";

export const Route = createFileRoute("/p/$token")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Apresentação SQV — Sistema Que Vende" },
      { name: "description", content: "Apresentação personalizada do Sistema Que Vende." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Apresentação SQV" },
      { property: "og:description", content: "Apresentação personalizada do Sistema Que Vende." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Public,
});

function Public() {
  const { token } = Route.useParams();
  return <PublicPresentation token={token} />;
}
