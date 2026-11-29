import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { leadsQ } from "@/lib/queries";
import { LEAD_STATUSES, statusLabel } from "@/lib/sqv";
import { Card, inputCls, PageHeader, StatusPill, fmtDate } from "@/components/kit";

export const Route = createFileRoute("/_authenticated/leads/")({
  head: () => ({ meta: [{ title: "Leads — SQV Sales Studio" }, { name: "description", content: "Lista e acompanhamento das leads comerciais do SQV." }, { property: "og:title", content: "Leads — SQV Sales Studio" }, { property: "og:description", content: "Lista e acompanhamento das leads comerciais do SQV." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Leads,
});

function Leads() {
  const leads = useQuery(leadsQ).data ?? [];
  const [q, setQ] = useState("");
  const [st, setSt] = useState("");
  const list = leads.filter((l) => (!st || l.status === st) &&
    [l.restaurant, l.contact_name, l.email, l.phone, l.location].join(" ").toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader title="Leads" sub={`${leads.length} leads registadas`} />
      <div className="mb-4 flex gap-3">
        <input className={inputCls} placeholder="Pesquisar restaurante, contacto, email…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={`${inputCls} max-w-xs`} value={st} onChange={(e) => setSt(e.target.value)}>
          <option value="">Todos os estados</option>
          {LEAD_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      <Card className="p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground"><tr className="border-b border-border">
            <th className="p-4">Restaurante</th><th>Contacto</th><th>Localização</th><th>Plano</th><th>Estado</th><th>Atualizado</th></tr></thead>
          <tbody>
            {list.map((l) => (
              <tr key={l.id} className="border-b border-border/60 hover:bg-muted/30">
                <td className="p-4"><Link to="/leads/$leadId" params={{ leadId: l.id }} className="font-medium hover:text-primary">{l.restaurant || "Sem nome"}</Link></td>
                <td>{l.contact_name}</td><td>{l.location}</td><td>{l.recommended_plan}</td>
                <td><StatusPill label={statusLabel(l.status)} tone={l.status === "confirmada" ? "primary" : l.status === "nao_avancou" ? "danger" : "default"} /></td>
                <td className="text-muted-foreground">{fmtDate(l.updated_at)}</td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Nenhuma lead encontrada.</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
