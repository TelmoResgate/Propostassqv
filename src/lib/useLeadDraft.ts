import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { leadQ, type Lead } from "@/lib/queries";

// Loads a lead into local state and autosaves every change (debounced).
export function useLeadDraft(leadId: string) {
  const qc = useQueryClient();
  const { data } = useQuery(leadQ(leadId));
  const [lead, setLead] = useState<Lead | null>(null);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const dirty = useRef(false);

  useEffect(() => { if (data && !lead) setLead(data); }, [data, lead]);

  useEffect(() => {
    if (!lead || !dirty.current) return;
    setSaving("saving");
    const t = setTimeout(async () => {
      // The database owns the stage date: sending the copy held here would undo a change made elsewhere.
      const { id, created_at, updated_at, owner_id, stage_changed_at, ...rest } = lead;
      void created_at; void updated_at; void owner_id; void stage_changed_at;
      await supabase.from("leads").update(rest).eq("id", id);
      dirty.current = false;
      setSaving("saved");
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.setQueryData(["lead", id], lead);
    }, 600);
    return () => clearTimeout(t);
  }, [lead, qc]);

  const update = <K extends keyof Lead>(k: K, v: Lead[K]) => {
    dirty.current = true;
    setLead((l) => (l ? { ...l, [k]: v } : l));
  };
  return { lead, update, saving };
}
