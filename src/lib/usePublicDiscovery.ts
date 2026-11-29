import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Answers, BusinessStructure } from "./discovery";
import { consultantOnlyAnswer } from "./journey";

/** Debounced writes are serialized so an older request cannot overwrite a newer draft. */
export function usePublicDiscovery(token: string, initial: { answers: Answers; structure: BusinessStructure } | null) {
  const [draft, setDraft] = useState<typeof initial>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const current = useRef<typeof initial>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const queue = useRef(Promise.resolve(true));
  const version = useRef(0);
  useEffect(() => {
    if (!initial || current.current) return;
    current.current = initial; setDraft(initial); setSavedAt(initial.structure.savedAt ?? null);
  }, [initial]);
  const flush = () => {
    clearTimeout(timer.current);
    const value = current.current;
    const revision = version.current;
    if (!value) return Promise.resolve(false);
    const job = queue.current.then(async () => {
      const { error } = await supabase.rpc("save_public_discovery", { _token: token, _answers: Object.fromEntries(Object.entries(value.answers).filter(([key]) => !consultantOnlyAnswer(key))) as never, _structure: value.structure as never });
      if (revision === version.current) {
        setStatus(error ? "error" : "saved");
        if (!error) setSavedAt(new Date().toISOString());
      }
      return !error;
    }).catch(() => { if (revision === version.current) setStatus("error"); return false; });
    queue.current = job;
    return job;
  };
  const update = (answers: Answers, structure: BusinessStructure | null, validated = false) => {
    const previous = current.current;
    if (!previous) return;
    const next = { answers: { ...previous.answers, ...answers }, structure: { ...(structure ?? previous.structure), responseStatus: validated ? "validated" as const : "draft" as const } };
    current.current = next; version.current += 1; setDraft(next); setStatus("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 800);
  };
  useEffect(() => () => { clearTimeout(timer.current); }, []);
  return { draft, update, flush, status, savedAt };
}