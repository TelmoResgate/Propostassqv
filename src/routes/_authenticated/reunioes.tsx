import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { meetingsQ } from "@/lib/queries";
import { Card, fmtDate, PageHeader, StatusPill } from "@/components/kit";

export const Route = createFileRoute("/_authenticated/reunioes")({
  head: () => ({ meta: [{ title: "Histórico de Reuniões — SQV Sales Studio" }, { name: "description", content: "Histórico e acompanhamento das reuniões comerciais SQV." }, { property: "og:title", content: "Histórico de Reuniões — SQV Sales Studio" }, { property: "og:description", content: "Histórico e acompanhamento das reuniões comerciais SQV." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Reunioes,
});

function Reunioes() {
  const qc = useQueryClient();
  const list = useQuery(meetingsQ).data ?? [];
  const del = async (id: string) => { if (!confirm("Eliminar esta reunião?")) return; await supabase.from("meetings").delete().eq("id", id); qc.invalidateQueries({ queryKey: ["meetings"] }); };
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Histórico de Reuniões" sub="Retome qualquer reunião onde a deixou." />
      <Card className="p-0">
        {list.length === 0 && <p className="p-6 text-muted-foreground">Ainda não há reuniões.</p>}
        {list.map((m) => (
          <div key={m.id} className="flex items-center gap-4 border-b border-border/60 px-5 py-4">
            <Link to="/reuniao/$meetingId" params={{ meetingId: m.id }} className="flex-1 hover:text-primary">
              <p className="font-medium">{m.leads?.restaurant || "Sem nome"}</p>
              <p className="text-xs text-muted-foreground">{fmtDate(m.created_at)} · {m.modules.length} diapositivos · plano {m.selected_plan ?? "—"}</p>
            </Link>
            {m.join_clicked_at && <StatusPill label="Clique em adesão" tone="primary" />}
            <StatusPill label={m.status === "concluida" ? "Concluída" : "Em curso"} />
            <button onClick={() => del(m.id)} className="text-muted-foreground hover:text-destructive" aria-label="Eliminar"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </Card>
    </div>
  );
}
