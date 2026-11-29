import { useState } from "react";
import { Minus, Plus, Building2, Layers, CalendarDays, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRANDS_KEY, physicalLocations, QR_KEY, QR_LOCS, RES_KEY, RES_LOCS, type Topic } from "@/lib/journey";
import type { Answers, BusinessStructure } from "@/lib/discovery";

export function DiscoveryGate({ topic, structure, onAnswer }: {
  topic: Topic; structure: BusinessStructure; onAnswer: (answers: Answers, structure: BusinessStructure | null) => void;
}) {
  const locations = physicalLocations(structure);
  const [step, setStep] = useState<"question" | "locations" | "brands">("question");
  const [picked, setPicked] = useState<string[]>(locations.map((l) => l.id));
  const [brands, setBrands] = useState<Record<string, number>>(Object.fromEntries(locations.map((l) => [l.id, l.brands])));
  const multiple = locations.length > 1;
  const Icon = topic === "multi" ? Layers : topic === "reservas" ? CalendarDays : QrCode;
  const question = topic === "multi" ? (multiple ? "Tem marcas virtuais nos seus restaurantes?" : "Tem marcas virtuais no seu restaurante?")
    : topic === "reservas" ? (multiple ? "Os seus restaurantes aceitam reservas?" : "O seu restaurante aceita reservas?")
    : multiple ? "Pretende pedidos e pagamentos por QR Code nas mesas?" : "Pretende pedidos e pagamentos por QR Code nas mesas do seu restaurante?";
  const key = topic === "reservas" ? RES_KEY : QR_KEY;
  const locKey = topic === "reservas" ? RES_LOCS : QR_LOCS;
  const finishBrands = (hasBrands: boolean) => {
    const nifs = structure.nifs?.length ? structure.nifs : [{ name: "NIF 1", locations: 1 }];
    onAnswer({ [BRANDS_KEY]: "sim" }, { ...structure, nifs: nifs.map((n, i) => ({ ...n,
      virtualBrands: Array.from({ length: n.locations }, (_, j) => hasBrands ? brands[`${i}:${j}`] ?? 0 : 0),
    })) });
  };
  return <section className="mx-auto max-w-xl py-8" aria-label={`Configurar ${topic}`}>
    <Icon className="h-8 w-8 text-primary" />
    <h2 className="mt-5 font-display text-2xl font-bold sm:text-3xl">{step === "question" ? question : step === "brands" ? "Quantas marcas virtuais tem em cada restaurante?" : topic === "reservas" ? "Em quais aceita reservas?" : "Em quais pretende QR Code nas mesas?"}</h2>
    {step === "question" ? <div className="mt-6 flex flex-wrap gap-3">
      <Button onClick={() => topic === "multi" ? setStep("brands") : multiple ? setStep("locations") : onAnswer({ [key]: "sim", [locKey]: locations.map((l) => l.id) }, null)}>Sim</Button>
      <Button variant="outline" onClick={() => topic === "multi" ? finishBrands(false) : onAnswer({ [key]: "nao", [locKey]: [] }, null)}>Não</Button>
    </div> : step === "brands" ? <>
      <div className="mt-6 space-y-3">{locations.map((l) => <div key={l.id} className="flex items-center justify-between gap-3 border-b border-border py-3">
        <span className="min-w-0 break-words text-sm">{l.label}</span>
        <div className="flex shrink-0 items-center gap-2">
          <Button size="icon" variant="outline" aria-label={`Menos marcas em ${l.label}`} disabled={(brands[l.id] ?? 0) === 0} onClick={() => setBrands({ ...brands, [l.id]: Math.max(0, (brands[l.id] ?? 0) - 1) })}><Minus /></Button>
          <span className="w-8 text-center font-display text-xl font-bold" aria-label={`Marcas em ${l.label}`}>{brands[l.id] ?? 0}</span>
          <Button size="icon" variant="outline" aria-label={`Mais marcas em ${l.label}`} disabled={(brands[l.id] ?? 0) >= 50} onClick={() => setBrands({ ...brands, [l.id]: Math.min(50, (brands[l.id] ?? 0) + 1) })}><Plus /></Button>
        </div>
      </div>)}</div>
      <Button className="mt-6" disabled={!Object.values(brands).some((n) => n > 0)} onClick={() => finishBrands(true)}>Continuar</Button>
    </> : <>
      <Button variant="link" className="mt-4 px-0" onClick={() => setPicked(picked.length === locations.length ? [] : locations.map((l) => l.id))}>{picked.length === locations.length ? "Limpar seleção" : "Selecionar todos"}</Button>
      <div className="mt-2 space-y-2">{locations.map((l) => <label key={l.id} className="flex items-center gap-3 rounded-lg border border-border p-4 text-sm">
        <input type="checkbox" checked={picked.includes(l.id)} onChange={() => setPicked(picked.includes(l.id) ? picked.filter((id) => id !== l.id) : [...picked, l.id])} />
        <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 break-words">{l.label}</span>
      </label>)}</div>
      <Button className="mt-6" disabled={!picked.length} onClick={() => onAnswer({ [key]: "sim", [locKey]: picked }, null)}>Continuar</Button>
    </>}
  </section>;
}