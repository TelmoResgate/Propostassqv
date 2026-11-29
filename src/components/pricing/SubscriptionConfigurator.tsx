import { Button } from "@/components/ui/button";
import { SETUP_DISCOUNTS } from "@/lib/commercial-discounts";
import { type Calc, normalizeCalc } from "@/lib/sqv";

/** Internal controls; only calculated totals cross into the public presentation. */
export function SubscriptionConfigurator({ calc, onChange }: { calc: Calc; onChange: (calc: Calc) => void }) {
  const change = (patch: Partial<Calc>) => onChange(normalizeCalc({ ...calc, ...patch, structureConfirmed: false }));
  const toggle = (field: "qrLocations" | "reservationLocations", id: string) => change({ [field]: calc[field].includes(id) ? calc[field].filter((v) => v !== id) : [...calc[field], id] });
  return <div className="mt-4 space-y-4 border-t border-border pt-4">
    {calc.nifs.flatMap((n, i) => Array.from({ length: n }, (_, j) => {
      const id = `${i}:${j}`;
      return <fieldset key={id} className="space-y-2 border-b border-border pb-3 text-xs">
        <legend className="mb-2 font-semibold">NIF {i + 1} · Restaurante {j + 1}</legend>
        <label className="flex items-center justify-between gap-3">Marcas virtuais
          <input aria-label={`Marcas virtuais NIF ${i + 1} restaurante ${j + 1}`} type="number" min={0} max={50} value={calc.virtualBrands[i]?.[j] ?? 0} onChange={(e) => change({ virtualBrands: calc.nifs.map((count, ni) => Array.from({ length: count }, (_, li) => ni === i && li === j ? Number(e.target.value) : calc.virtualBrands[ni]?.[li] ?? 0)) })} className="w-16 rounded-md border border-input bg-background px-2 py-1" />
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={calc.qrLocations.includes(id)} onChange={() => toggle("qrLocations", id)} /> QR Code nas mesas</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={calc.reservationLocations.includes(id)} onChange={() => toggle("reservationLocations", id)} /> Sistema de reservas</label>
      </fieldset>;
    }))}
    <label className="block text-xs font-semibold">Desconto de adesão · interno
      <select aria-label="Desconto de adesão interno" value={calc.setupDiscountCode} onChange={(e) => {
        const d = SETUP_DISCOUNTS.find((d) => d.code === e.target.value);
        change({ setupDiscountCode: d?.code ?? "", setupDiscountPct: d?.percent ?? 0 });
      }} className="mt-2 w-full rounded-md border border-input bg-background px-2 py-2 text-foreground">
        <option value="">Sem desconto</option>{SETUP_DISCOUNTS.map((d) => <option key={d.code} value={d.code}>{d.code} · {d.percent}%{d.code === "TR50" ? " · Especial" : ""}</option>)}
      </select>
    </label>
    {calc.setupDiscountCode && <Button variant="ghost" size="sm" onClick={() => change({ setupDiscountCode: "", setupDiscountPct: 0 })}>Remover desconto</Button>}
  </div>;
}