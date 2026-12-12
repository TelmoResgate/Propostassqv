import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Answers } from "@/lib/discovery";
import {
  completeLeadNumbers,
  formatLeadNumber,
  LEAD_NUMBER_KEYS,
  LEAD_NUMBERS_AT,
  LEAD_NUMBERS_UNKNOWN,
  leadNumbers,
  PLATFORMS_KEY,
  usesPlatforms,
  type LeadNumberField,
} from "@/lib/sqv";

const QUESTIONS: { field: LeadNumberField; label: string; unit: string; placeholder: string }[] = [
  {
    field: "orders",
    label: "Quantas encomendas recebe por mês nas plataformas?",
    unit: "encomendas",
    placeholder: "Ex.: 800",
  },
  { field: "ticket", label: "Qual o valor médio por encomenda (ticket médio)?", unit: "€", placeholder: "Ex.: 22,50" },
  { field: "commission", label: "Comissão média que paga às plataformas (%)", unit: "%", placeholder: "Ex.: 30" },
  { field: "revenue", label: "Quanto fatura por mês nas plataformas?", unit: "€", placeholder: "Ex.: 18 000" },
  {
    field: "markup",
    label: "Aumenta os preços nas plataformas face à carta do restaurante? (sobrepreço)",
    unit: "%",
    placeholder: "Ex.: 20",
  },
];
const parse = (text: string) => Number(text.replace(/\s/g, "").replace(",", "."));
const plain = (n: number) => String(n).replace(".", ",");

/** Optional numbers the lead gives before the simulators; nothing here ever blocks the presentation. */
export function LeadNumbersScreen({
  answers,
  onChange,
  onContinue,
}: {
  answers: Answers;
  onChange?: ((patch: Answers) => void) | undefined;
  onContinue?: (() => void) | undefined;
}) {
  const [text, setText] = useState<Partial<Record<LeadNumberField, string>>>({});
  const given = leadNumbers(answers);
  const { values, calculated, mismatch } = completeLeadNumbers(given);
  const stored = answers[LEAD_NUMBERS_UNKNOWN];
  const unknown = Array.isArray(stored) ? stored : [];
  const save = (field: LeadNumberField, value: number | "", unknownFields: string[]) =>
    onChange?.({
      [LEAD_NUMBER_KEYS[field]]: value,
      [LEAD_NUMBERS_UNKNOWN]: unknownFields,
      [LEAD_NUMBERS_AT]: new Date().toISOString(),
    });
  const type = (field: LeadNumberField, raw: string) => {
    setText((t) => ({ ...t, [field]: raw }));
    const n = parse(raw);
    const valid = Number.isFinite(n) && (field === "markup" ? n >= 0 : n > 0);
    save(
      field,
      valid ? n : "",
      unknown.filter((f) => f !== field),
    );
  };
  const toggleUnknown = (field: LeadNumberField) => {
    const on = !unknown.includes(field);
    setText((t) => ({ ...t, [field]: "" }));
    save(field, "", on ? [...unknown, field] : unknown.filter((f) => f !== field));
  };
  const platforms = usesPlatforms(answers);
  const noPlatforms = platforms === "nao";
  return (
    <section className="mx-auto w-full max-w-2xl space-y-6" aria-label="Os seus números">
      <div>
        <h2 className="font-display text-2xl font-bold sm:text-3xl">Vamos usar os seus números</h2>
        {!onChange && (
          <p className="mt-2 text-sm text-muted-foreground">Este ecrã é preenchido pela lead na ligação dela.</p>
        )}
      </div>
      <div className="rounded-2xl border border-primary/40 bg-primary/5 p-4">
        <p id="pergunta-plataformas" className="font-semibold">
          Trabalha com plataformas de delivery (Uber Eats, Glovo, Bolt Food)?
        </p>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-labelledby="pergunta-plataformas">
          {(
            [
              ["sim", "Sim"],
              ["nao", "Não"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              variant={platforms === value ? "default" : "outline"}
              aria-pressed={platforms === value}
              disabled={!onChange}
              onClick={() => onChange?.({ [PLATFORMS_KEY]: value })}
            >
              {label}
            </Button>
          ))}
        </div>
        {noPlatforms && (
          <p className="mt-3 text-sm text-muted-foreground">
            Sem problema. Em vez das contas com as plataformas, mostramos-lhe como abrir o seu próprio canal de takeaway
            e delivery, sem comissões.
          </p>
        )}
      </div>
      {!noPlatforms && (
        <p className="text-sm text-muted-foreground">
          Responda só ao que souber. O que não souber, usamos a média de mercado SQV e pode ajustar depois.
        </p>
      )}
      {!noPlatforms && (
        <div className="space-y-4">
          {QUESTIONS.map(({ field, label, unit, placeholder }, i) => {
            const isCalculated = calculated === field;
            const dontKnow = unknown.includes(field);
            const typed = text[field] ?? (given[field] != null ? plain(given[field]) : "");
            const shown = typed !== "" ? typed : isCalculated && values[field] != null ? plain(values[field]) : "";
            return (
              <div key={field} className="rounded-2xl border border-border bg-card/70 p-4">
                <p className="font-semibold">
                  <span className="text-muted-foreground" aria-hidden="true">
                    {i + 1}.{" "}
                  </span>
                  <label htmlFor={`numero-${field}`}>{label}</label>
                </p>
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <input
                      id={`numero-${field}`}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      disabled={!onChange || dontKnow}
                      value={shown}
                      placeholder={dontKnow ? "Estimamos nós" : placeholder}
                      onChange={(e) => type(field, e.target.value)}
                      className="w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-foreground disabled:opacity-60"
                    />
                    <span className="shrink-0 text-sm text-muted-foreground">{unit}</span>
                  </div>
                  {onChange && (
                    <Button
                      type="button"
                      size="sm"
                      variant={dontKnow ? "default" : "outline"}
                      aria-pressed={dontKnow}
                      aria-label={`Não sei · ${label}`}
                      onClick={() => toggleUnknown(field)}
                    >
                      Não sei
                    </Button>
                  )}
                </div>
                {field === "commission" && onChange && (
                  <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Atalhos de comissão média">
                    {[20, 25, 30, 33].map((option) => (
                      <Button
                        key={option}
                        type="button"
                        size="sm"
                        variant={given.commission === option ? "default" : "outline"}
                        aria-pressed={given.commission === option}
                        onClick={() => type(field, String(option))}
                      >
                        {option}%
                      </Button>
                    ))}
                  </div>
                )}
                {field === "commission" && (
                  <p className="mt-2 text-xs text-muted-foreground">Se paga comissões diferentes, indique a média.</p>
                )}
                {field === "markup" && onChange && (
                  <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Atalhos de sobrepreço">
                    {[
                      { value: 0, label: "0% (Igual à carta)" },
                      { value: 15, label: "15%" },
                      { value: 20, label: "20%" },
                      { value: 25, label: "25%" },
                      { value: 30, label: "30%" },
                    ].map((option) => (
                      <Button
                        key={option.value}
                        type="button"
                        size="sm"
                        variant={given.markup === option.value ? "default" : "outline"}
                        aria-pressed={given.markup === option.value}
                        onClick={() => type(field, String(option.value))}
                      >
                        {option.label}
                      </Button>
                    ))}
                  </div>
                )}
                {field === "markup" && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Se tem os mesmos preços da carta nas plataformas, escolha 0%. Se não souber, assumimos a estimativa
                    média de 12,5%.
                  </p>
                )}
                {isCalculated && typed === "" && values[field] != null && (
                  <p className="mt-2 text-xs font-semibold text-primary">
                    Calculado: {formatLeadNumber(field, values[field])} · pode corrigir se souber o valor exato.
                  </p>
                )}
                {dontKnow && !isCalculated && (
                  <p className="mt-2 text-xs text-muted-foreground">Sem problema: usamos uma estimativa SQV.</p>
                )}
              </div>
            );
          })}
        </div>
      )}
      {!noPlatforms && mismatch && (
        <p role="status" className="rounded-2xl border border-warning/60 bg-warning/10 p-4 text-sm">
          Estes valores não batem certo entre si. Quer rever? Entretanto usamos a faturação que indicou.
        </p>
      )}
      {onContinue && (
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={onContinue}>Continuar</Button>
          {!noPlatforms && (
            <Button variant="link" className="text-muted-foreground" onClick={onContinue}>
              Saltar, usar estimativa SQV
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
