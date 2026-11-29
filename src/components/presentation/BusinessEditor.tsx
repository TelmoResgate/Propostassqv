import { Button } from "@/components/ui/button";
import { Minus, Plus, X } from "lucide-react";
import { nifComposition, setBrands, setPhysical, setPointsOfSale, type BusinessStructure, type StructureNif } from "@/lib/discovery";
import { compositionLabel, countLabel } from "@/lib/sqv";

function Counter({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return <div className="flex shrink-0 items-center gap-2" role="group" aria-label={label}>
    <Button type="button" variant="outline" size="icon" aria-label={`Menos · ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus /></Button>
    <span className="w-8 text-center font-semibold" aria-live="polite">{value}</span>
    <Button type="button" variant="outline" size="icon" aria-label={`Mais · ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus /></Button>
  </div>;
}

const row = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3";

/** Composition of each NIF by counts only: points of sale, how many are physical and the virtual brands of each one. */
export function BusinessEditor({ structure, onChange }: { structure: BusinessStructure; onChange: (s: BusinessStructure) => void }) {
  const nifs: StructureNif[] = structure.nifs?.length ? structure.nifs : [{ name: "NIF 1", locations: 1 }];
  const replace = (i: number, next: StructureNif) => onChange({ ...structure, nifs: nifs.map((n, j) => j === i ? next : n) });
  return <div className="space-y-5">
    {nifs.map((n, i) => {
      const c = nifComposition(n);
      const nif = `NIF ${i + 1}`;
      return <section key={i} className="space-y-4 border-b border-border pb-5" aria-label={nif}>
        <div className={row}>
          <div className="min-w-0"><p className="font-display text-lg font-bold">{nif}</p><p className="text-sm text-muted-foreground">Pontos de venda</p></div>
          <div className="flex items-center gap-1">
            <Counter label={`Pontos de venda do ${nif}`} value={c.points} min={1} max={c.physical >= 100 ? c.points : c.points + 1} onChange={(v) => replace(i, setPointsOfSale(n, v))} />
            {nifs.length > 1 && <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${nif}`} onClick={() => onChange({ ...structure, nifs: nifs.filter((_, j) => j !== i).map((x, j) => ({ ...x, name: `NIF ${j + 1}` })) })}><X /></Button>}
          </div>
        </div>
        {c.points >= 2 && <div className="space-y-4 rounded-2xl border border-border bg-background/40 p-4">
          <p className="font-semibold">Como se compõe este NIF?</p>
          <div className={row}>
            <p className="min-w-0 text-sm">Quantos são restaurantes físicos?</p>
            <Counter label={`Restaurantes físicos do ${nif}`} value={c.physical} min={1} max={Math.min(100, c.points)} onChange={(v) => replace(i, setPhysical(n, v))} />
          </div>
          {c.brands.map((b, j) => {
            const name = `Restaurante físico ${j + 1}`;
            return <div key={j} className="space-y-3 border-l border-border pl-3">
              <div className={row}>
                <p className="min-w-0 text-sm"><span className="font-semibold">{name}:</span> tem marcas virtuais?</p>
                <div className="flex gap-2" role="group" aria-label={`${nif} · ${name} tem marcas virtuais?`}>
                  <Button type="button" size="sm" variant={b === 0 ? "default" : "outline"} aria-pressed={b === 0} onClick={() => replace(i, setBrands(n, j, 0))}>Não</Button>
                  <Button type="button" size="sm" variant={b > 0 ? "default" : "outline"} aria-pressed={b > 0} onClick={() => { if (b === 0) replace(i, setBrands(n, j, 1)); }}>Sim</Button>
                </div>
              </div>
              {b > 0 && <div className={row}>
                <p className="min-w-0 text-sm text-muted-foreground">Quantas marcas virtuais?</p>
                <Counter label={`Marcas virtuais do ${nif} · ${name}`} value={b} min={1} max={50} onChange={(v) => replace(i, setBrands(n, j, v))} />
              </div>}
            </div>;
          })}
          <p className="text-sm text-muted-foreground">→ {nif} = {compositionLabel(c.physical, c.virtual)} = <span className="font-semibold text-foreground">{countLabel(c.points, "ponto de venda", "pontos de venda")}</span></p>
        </div>}
      </section>;
    })}
    <Button type="button" variant="outline" size="sm" disabled={nifs.length >= 50} onClick={() => onChange({ ...structure, nifs: [...nifs, { name: `NIF ${nifs.length + 1}`, locations: 1, virtualBrands: [0] }] })}><Plus /> Adicionar NIF</Button>
  </div>;
}
