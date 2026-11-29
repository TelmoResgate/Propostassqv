import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { NEEDS } from "@/lib/sqv";
import { logActivity } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/nova")({
  head: () => ({ meta: [{ title: "Nova Apresentação — SQV Sales Studio" }, { name: "description", content: "Criar uma apresentação comercial personalizada do SQV." }, { property: "og:title", content: "Nova Apresentação — SQV Sales Studio" }, { property: "og:description", content: "Criar uma apresentação comercial personalizada do SQV." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Nova,
});

function Nova() {
  const navigate = useNavigate();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    (async () => {
      const { data, error } = await supabase.from("leads").insert({ needs: NEEDS.map((n) => n.id) }).select("id").single();
      if (error || !data) { toast.error("Não foi possível criar a lead."); navigate({ to: "/dashboard" }); return; }
      await logActivity(data.id, "lead_criada", "Lead criada a partir de Nova Apresentação");
      navigate({ to: "/preparar/$leadId", params: { leadId: data.id }, search: { step: 0 }, replace: true });
    })();
  }, [navigate]);
  return <p className="text-muted-foreground">A preparar nova apresentação…</p>;
}
