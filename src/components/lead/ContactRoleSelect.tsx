import { useState } from "react";
import { inputCls } from "@/components/kit";

export const LEAD_CONTACT_ROLES = [
  "Dono",
  "Responsável",
  "Gerente",
  "Administrador de Redes",
  "Marketing",
] as const;

export type LeadContactRole = (typeof LEAD_CONTACT_ROLES)[number];

interface ContactRoleSelectProps {
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  className?: string;
}

export function ContactRoleSelect({ value, onChange, className }: ContactRoleSelectProps) {
  const isPredefined = LEAD_CONTACT_ROLES.some(
    (r) => r.toLowerCase() === (value ?? "").trim().toLowerCase()
  );

  // Se o cargo já gravado não estiver na lista pré-definida e não for vazio, ativa o modo custom
  const [isCustom, setIsCustom] = useState(() => Boolean(value && !isPredefined));

  const matchedRole = LEAD_CONTACT_ROLES.find(
    (r) => r.toLowerCase() === (value ?? "").trim().toLowerCase()
  );

  const selectValue = isCustom ? "Outro" : (matchedRole ?? "");

  return (
    <div className={`space-y-2 ${className ?? ""}`}>
      <select
        className={inputCls}
        value={selectValue}
        onChange={(e) => {
          const val = e.target.value;
          if (val === "Outro") {
            setIsCustom(true);
            onChange(null);
          } else {
            setIsCustom(false);
            onChange(val || null);
          }
        }}
      >
        <option value="">Selecionar cargo...</option>
        {LEAD_CONTACT_ROLES.map((role) => (
          <option key={role} value={role}>
            {role}
          </option>
        ))}
        <option value="Outro">Outro (especificar)...</option>
      </select>

      {isCustom && (
        <input
          type="text"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value.trim() ? e.target.value : null)}
          placeholder="Escreva o cargo (ex.: Sócio, Diretor...)"
          className={inputCls}
          autoFocus
        />
      )}
    </div>
  );
}
