export type TaskTrack = "rider" | "telmo" | "geral";
export type TaskChannel = "email" | "whatsapp" | "instagram" | "chamada" | "reuniao" | "interno";
export type TaskStepCode = "fase1" | "email_2_1" | "wa_2_2" | "dm_2_3" | "fl1" | "fl2" | "fl3" | "decisao" | "outro";
export type TaskStatus = "por_fazer" | "em_curso" | "concluida" | "bloqueada" | "cancelada";

export const TRACK_OWNERS = {
  rider: "af08d17f-9653-46f3-95fb-9e5eba81bc55",
  telmo: "94f89a29-7298-4e87-8006-5095ccdfc90b",
} as const;

export const TRACK_LABEL: Record<TaskTrack, string> = {
  rider: "RIDER · Email / DM",
  telmo: "TELMO · WhatsApp",
  geral: "Geral",
};

export const CHANNEL_LABEL: Record<TaskChannel, string> = {
  email: "Email",
  whatsapp: "WhatsApp",
  instagram: "Instagram / DM",
  chamada: "Chamada",
  reuniao: "Reunião",
  interno: "Interno",
};

export const STEP_LABEL: Record<TaskStepCode, string> = {
  fase1: "Fase 1 · Pré-qualificação",
  email_2_1: "2.1 Email",
  wa_2_2: "2.2 WhatsApp",
  dm_2_3: "2.3 DM",
  fl1: "FL1 · Follow-up 1",
  fl2: "FL2 · Follow-up 2",
  fl3: "FL3 · Follow-up 3",
  decisao: "Decisão",
  outro: "Outra tarefa",
};

export const STATUS_LABEL: Record<TaskStatus, string> = {
  por_fazer: "Por fazer",
  em_curso: "Em curso",
  concluida: "Concluída",
  bloqueada: "Bloqueada",
  cancelada: "Cancelada",
};

/** Converte sábado (6) e domingo (0) para a segunda-feira seguinte. */
export function nextBusinessDay(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  if (day === 6) d.setDate(d.getDate() + 2);
  else if (day === 0) d.setDate(d.getDate() + 1);
  return d;
}

/** Soma N dias e devolve YYYY-MM-DD garantindo dia útil (fim de semana → segunda). */
export function addBusinessAdjustedDays(base: Date, days: number): string {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  const adjusted = nextBusinessDay(d);
  const y = adjusted.getFullYear();
  const m = String(adjusted.getMonth() + 1).padStart(2, "0");
  const day = String(adjusted.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function isTaskOverdue(status: TaskStatus, dueAt: string | null, today = addBusinessAdjustedDays(new Date(), 0)): boolean {
  return (status === "por_fazer" || status === "em_curso" || status === "bloqueada") && !!dueAt && dueAt < today;
}

export interface SuggestedNextTask {
  track: TaskTrack;
  channel: TaskChannel;
  step_code: TaskStepCode;
  title: string;
  assigned_to: string | null;
  due_at: string;
}

/**
 * Sugere o próximo passo comercial sem nunca fechar CL nem alterar o outro percurso.
 * Recebe apenas os factos conhecidos da lead (telefone/email/instagram) para respeitar as regras do Tracker.
 */
export function suggestNextTask(
  current: { track: TaskTrack; channel: TaskChannel; step_code: TaskStepCode },
  lead: { phone?: string | null; email?: string | null; social?: string | null },
  outcome: "enviado" | "sem_canal" | "respondeu" = "enviado",
  now = new Date(),
): SuggestedNextTask | null {
  const hasEmail = Boolean(lead.email?.trim());
  const hasSocial = Boolean(lead.social?.trim());

  if (outcome === "respondeu") {
    return null; // Lead quente: equipa responde diretamente e avança para reunião.
  }

  if (current.step_code === "fase1") {
    if (hasEmail) {
      return {
        track: "rider",
        channel: "email",
        step_code: "email_2_1",
        title: "2.1 Enviar email de 1.º contacto",
        assigned_to: TRACK_OWNERS.rider,
        due_at: addBusinessAdjustedDays(now, 0),
      };
    }
    return {
      track: "telmo",
      channel: "whatsapp",
      step_code: "wa_2_2",
      title: "2.2 Enviar WhatsApp de 1.º contacto (sem email)",
      assigned_to: TRACK_OWNERS.telmo,
      due_at: addBusinessAdjustedDays(now, 0),
    };
  }

  if (current.step_code === "email_2_1") {
    return {
      track: "telmo",
      channel: "whatsapp",
      step_code: "wa_2_2",
      title: "2.2 Enviar WhatsApp de 1.º contacto",
      assigned_to: TRACK_OWNERS.telmo,
      due_at: addBusinessAdjustedDays(now, 1),
    };
  }

  if (current.step_code === "wa_2_2") {
    if (hasSocial) {
      return {
        track: "rider",
        channel: "instagram",
        step_code: "dm_2_3",
        title: "2.3 Enviar DM no Instagram",
        assigned_to: TRACK_OWNERS.rider,
        due_at: addBusinessAdjustedDays(now, 1),
      };
    }
    return {
      track: "telmo",
      channel: "whatsapp",
      step_code: "fl1",
      title: "FL1 Follow-up WhatsApp",
      assigned_to: TRACK_OWNERS.telmo,
      due_at: addBusinessAdjustedDays(now, 2),
    };
  }

  if (current.step_code === "dm_2_3") {
    if (outcome === "sem_canal") {
      return {
        track: "geral",
        channel: "interno",
        step_code: "decisao",
        title: "Decisão (sem canal disponível)",
        assigned_to: TRACK_OWNERS.telmo,
        due_at: addBusinessAdjustedDays(now, 1),
      };
    }
    return {
      track: "rider",
      channel: "instagram",
      step_code: "fl1",
      title: "FL1 Follow-up Email / DM",
      assigned_to: TRACK_OWNERS.rider,
      due_at: addBusinessAdjustedDays(now, 2),
    };
  }

  if (current.step_code === "fl1") {
    return {
      track: current.track,
      channel: current.channel,
      step_code: "fl2",
      title: `FL2 Follow-up (${CHANNEL_LABEL[current.channel]})`,
      assigned_to: current.track === "telmo" ? TRACK_OWNERS.telmo : TRACK_OWNERS.rider,
      due_at: addBusinessAdjustedDays(now, 3),
    };
  }

  if (current.step_code === "fl2") {
    return {
      track: current.track,
      channel: current.channel,
      step_code: "fl3",
      title: `FL3 Follow-up (${CHANNEL_LABEL[current.channel]})`,
      assigned_to: current.track === "telmo" ? TRACK_OWNERS.telmo : TRACK_OWNERS.rider,
      due_at: addBusinessAdjustedDays(now, 4),
    };
  }

  if (current.step_code === "fl3") {
    return {
      track: "geral",
      channel: "interno",
      step_code: "decisao",
      title: "Decisão após FL3",
      assigned_to: TRACK_OWNERS.telmo,
      due_at: addBusinessAdjustedDays(now, 2),
    };
  }

  return null;
}
