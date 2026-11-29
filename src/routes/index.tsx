import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowRight, Presentation } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { btn } from "@/components/kit";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SQV Sales Studio — Apresentações comerciais à medida" },
      { name: "description", content: "Ferramenta interna da equipa comercial do Sistema Que Vende para reuniões com restaurantes." },
      { property: "og:title", content: "SQV Sales Studio" },
      { property: "og:description", content: "Apresentações comerciais interativas e personalizadas para cada restaurante." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { if (data.session) navigate({ to: "/dashboard", replace: true }); });
  }, [navigate]);
  return (
    <div className="grid min-h-screen place-items-center bg-[image:var(--gradient-stage)] px-6">
      <div className="max-w-2xl text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground"><Presentation className="h-7 w-7" /></div>
        <h1 className="mt-6 font-display text-5xl font-bold tracking-tight">SQV <span className="text-primary">Sales Studio</span></h1>
        <p className="mt-4 text-lg text-muted-foreground">Diagnóstico, apresentação personalizada e adesão — numa só reunião.</p>
        <Link to="/auth" className={`${btn.primary} mt-8 px-8 py-3 text-base`}>Entrar <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </div>
  );
}
