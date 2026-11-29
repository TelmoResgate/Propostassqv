import { BusinessEditor } from "./BusinessEditor";
import { Button } from "@/components/ui/button";
import type { Answers, BusinessStructure } from "@/lib/discovery";
import { BRANDS_KEY, physicalLocations, QR_KEY, QR_LOCS, RES_KEY, RES_LOCS } from "@/lib/journey";

export function QuoteEditor({ structure, answers, onChange, onClose, onConfirm }: { structure: BusinessStructure; answers: Answers; onChange: (a: Answers, s: BusinessStructure) => void; onClose: () => void; onConfirm: () => void }) {
  const locations = physicalLocations(structure);
  return <section className="mx-auto max-w-2xl px-5 py-8">
    <h1 className="mb-6 font-display text-3xl font-bold">O seu negócio</h1>
    <BusinessEditor structure={structure} brands onChange={(s) => onChange({ [BRANDS_KEY]: "sim" }, s)} />
    {[{ title: "Reservas", topic: "reservas", key: RES_KEY, locs: RES_LOCS }, { title: "QR Code nas mesas", topic: "mesa", key: QR_KEY, locs: QR_LOCS }].map((service) => <fieldset key={service.key} className="mt-6 space-y-3 border-t border-border pt-5">
      <legend className="font-semibold">{service.title}</legend>
      {locations.map((l) => {
        const values = answers[service.locs];
        const picked = Array.isArray(values) ? values : answers[service.key] === "sim" ? locations.map((x) => x.id) : [];
        return <label key={l.id} className="flex items-center gap-3 text-sm"><input type="checkbox" checked={picked.includes(l.id)} onChange={() => { const next = picked.includes(l.id) ? picked.filter((id) => id !== l.id) : [...picked, l.id]; onChange({ [service.key]: next.length ? "sim" : "nao", [`${service.topic}.servico_ativo`]: next.length ? "sim" : "nao", [service.locs]: next }, structure); }} />{l.label}</label>;
      })}
    </fieldset>)}
    <div className="mt-8 flex flex-wrap gap-3"><Button onClick={onConfirm}>Confirmar respostas</Button><Button variant="outline" onClick={onClose}>Voltar à proposta</Button></div>
  </section>;
}