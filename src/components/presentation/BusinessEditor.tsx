import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Minus, Plus, X } from "lucide-react";
import type { BusinessStructure, StructureNif } from "@/lib/discovery";

export function BusinessEditor({ structure, onChange, brands = false }: { structure: BusinessStructure; onChange: (s: BusinessStructure) => void; brands?: boolean }) {
  const nifs = structure.nifs?.length ? structure.nifs : [{ name: "NIF 1", locations: 1 }];
  const update = (i: number, patch: Partial<StructureNif>) => onChange({ ...structure, nifs: nifs.map((n, j) => j === i ? { ...n, ...patch } : n) });
  return <div className="space-y-5">
    {nifs.map((n, i) => <section key={i} className="space-y-3 border-b border-border pb-5">
      <div className="flex flex-wrap items-center gap-2">
        <Input className="min-w-0 flex-1" aria-label={`Nome do NIF ${i + 1}`} value={n.name} onChange={(e) => update(i, { name: e.target.value })} />
        <Button variant="outline" size="icon" aria-label={`Menos restaurantes no NIF ${i + 1}`} disabled={n.locations <= 1} onClick={() => update(i, { locations: n.locations - 1 })}><Minus /></Button>
        <span className="w-8 text-center">{n.locations}</span>
        <Button variant="outline" size="icon" aria-label={`Mais restaurantes no NIF ${i + 1}`} disabled={n.locations >= 100} onClick={() => update(i, { locations: n.locations + 1 })}><Plus /></Button>
        {nifs.length > 1 && <Button variant="ghost" size="icon" aria-label={`Remover NIF ${i + 1}`} onClick={() => onChange({ ...structure, nifs: nifs.filter((_, j) => j !== i) })}><X /></Button>}
      </div>
      {Array.from({ length: n.locations }, (_, j) => <div key={j} className="space-y-2 pl-3 border-l border-border">
        <p className="text-sm font-semibold">Restaurante {j + 1}</p>
        <Input aria-label={`Nome do restaurante ${i + 1}:${j + 1}`} placeholder="Nome do restaurante" value={n.locationNames?.[j] ?? ""} onChange={(e) => update(i, { locationNames: Array.from({ length: n.locations }, (_, k) => k === j ? e.target.value : n.locationNames?.[k] ?? "") })} />
        <Input aria-label={`Morada do restaurante ${i + 1}:${j + 1}`} placeholder="Morada" value={n.locationAddresses?.[j] ?? ""} onChange={(e) => update(i, { locationAddresses: Array.from({ length: n.locations }, (_, k) => k === j ? e.target.value : n.locationAddresses?.[k] ?? "") })} />
        {brands && <>
          <label className="flex items-center justify-between gap-3 text-sm">Marcas virtuais
            <Input className="w-20" type="number" min={0} max={50} aria-label={`Marcas virtuais ${i + 1}:${j + 1}`} value={n.virtualBrands?.[j] ?? 0} onChange={(e) => update(i, { virtualBrands: Array.from({ length: n.locations }, (_, k) => k === j ? Math.max(0, Math.min(50, Number(e.target.value) || 0)) : n.virtualBrands?.[k] ?? 0) })} />
          </label>
          {Array.from({ length: n.virtualBrands?.[j] ?? 0 }, (_, b) => <Input key={b} aria-label={`Nome da marca ${i + 1}:${j + 1}:${b + 1}`} placeholder={`Nome da marca virtual ${b + 1}`} value={n.virtualBrandNames?.[j]?.[b] ?? ""} onChange={(e) => update(i, { virtualBrandNames: Array.from({ length: n.locations }, (_, k) => k === j ? Array.from({ length: n.virtualBrands?.[j] ?? 0 }, (_, a) => a === b ? e.target.value : n.virtualBrandNames?.[j]?.[a] ?? "") : n.virtualBrandNames?.[k] ?? []) })} />)}
        </>}
      </div>)}
    </section>)}
    <Button variant="outline" size="sm" disabled={nifs.length >= 50} onClick={() => onChange({ ...structure, nifs: [...nifs, { name: `NIF ${nifs.length + 1}`, locations: 1 }] })}><Plus /> Adicionar NIF</Button>
  </div>;
}