import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { DECISION_SLIDES } from "@/lib/scoring";
import { stageChangeNote, statusAfterPresentationSent } from "@/lib/pipeline";

export type Lead = Database["public"]["Tables"]["leads"]["Row"];
export type Meeting = Database["public"]["Tables"]["meetings"]["Row"];
export type ModuleRow = Database["public"]["Tables"]["modules"]["Row"];
export type Plan = Database["public"]["Tables"]["plans"]["Row"];
export type Extra = Database["public"]["Tables"]["extras"]["Row"];
export type Settings = Database["public"]["Tables"]["app_settings"]["Row"];
export type Media = { type: "image" | "video" | "link"; url: string; caption?: string };

const must = <T,>(r: { data: T | null; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
};

export const modulesQ = queryOptions({
  queryKey: ["modules"],
  queryFn: async () => must(await supabase.from("modules").select("*").order("sort")),
});
export const plansQ = queryOptions({
  queryKey: ["plans"],
  queryFn: async () => must(await supabase.from("plans").select("*").order("sort")),
});
export const extrasQ = queryOptions({
  queryKey: ["extras"],
  queryFn: async () => must(await supabase.from("extras").select("*").order("sort")),
});
export const settingsQ = queryOptions({
  queryKey: ["settings"],
  queryFn: async () => must<Settings>(await supabase.from("app_settings").select("*").eq("id", 1).single()),
});
export const leadsQ = queryOptions({
  queryKey: ["leads"],
  queryFn: async () => must(await supabase.from("leads").select("*").order("updated_at", { ascending: false })),
});
export const leadQ = (id: string) =>
  queryOptions({
    queryKey: ["lead", id],
    queryFn: async () => must<Lead>(await supabase.from("leads").select("*").eq("id", id).single()),
  });
export const meetingsQ = queryOptions({
  queryKey: ["meetings"],
  queryFn: async () =>
    must(
      await supabase
        .from("meetings")
        .select("*, leads(restaurant, contact_name)")
        .order("created_at", { ascending: false }),
    ),
});
export const meetingQ = (id: string) =>
  queryOptions({
    queryKey: ["meeting", id],
    queryFn: async () => must(await supabase.from("meetings").select("*").eq("id", id).single()),
  });
/** Every meeting of one lead, newest first; the first one created is the lead's proposal (`proposalMeeting`). */
export const leadMeetingsQ = (leadId: string) =>
  queryOptions({
    queryKey: ["lead-meetings", leadId],
    queryFn: async () =>
      must(await supabase.from("meetings").select("*").eq("lead_id", leadId).order("created_at", { ascending: false })),
  });
export const activitiesQ = (leadId: string) =>
  queryOptions({
    queryKey: ["activities", leadId],
    queryFn: async () =>
      must(
        await supabase.from("activities").select("*").eq("lead_id", leadId).order("created_at", { ascending: false }),
      ),
  });

/** Engagement totals per lead for the priority list (aggregated in the database, so it scales with the portfolio). */
export const engagementQ = queryOptions({
  queryKey: ["lead-engagement"],
  queryFn: async () => must(await supabase.rpc("lead_engagement", { _decision: DECISION_SLIDES })),
});

/** Read only recent conversations or unresolved questions; never load message histories here. */
export const proposalConversationsQ = queryOptions({
  queryKey: ["clone-conversations"],
  queryFn: async () => {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    return must(
      await supabase
        .from("proposal_conversations")
        .select("id, lead_id, meeting_id, pending_question, manual, handoff, updated_at, created_at")
        .or(`pending_question.not.is.null,updated_at.gte.${since}`)
        .order("updated_at", { ascending: false }),
    );
  },
  refetchInterval: 10000,
});

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (!user) return null;
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
      const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      // String(...) para compilar mesmo que os tipos gerados ainda não conheçam "team_leader".
      const roleList = (roles ?? []).map((r) => String(r.role));
      const isAdmin = roleList.includes("admin");
      const isTeamLeader = roleList.includes("team_leader");
      const isConsultant = roleList.includes("consultor");
      const canAssignLeads = isAdmin || isTeamLeader;
      const isStaff = isAdmin || isTeamLeader || isConsultant;
      return {
        user,
        profile,
        isAdmin,
        isTeamLeader,
        isConsultant,
        canAssignLeads,
        isStaff,
        isPending: !isStaff,
      };
    },
  });
}

export async function logActivity(lead_id: string, type: string, description: string, meeting_id?: string) {
  await supabase.from("activities").insert({ lead_id, type, description, meeting_id: meeting_id ?? null });
}

/** Records that the presentation link went out to the lead and returns the status the lead now has. */
export async function presentationSent(leadId: string, status: string, meetingId?: string) {
  const next = statusAfterPresentationSent(status);
  if (next !== status) await supabase.from("leads").update({ status: next }).eq("id", leadId);
  await logActivity(leadId, "apresentacao_enviada", "Link da apresentação enviado à lead", meetingId);
  return next;
}

/** Moves a lead to another commercial status and records it in the lead's history. */
export async function moveLead(leadId: string, status: string) {
  const { error } = await supabase.from("leads").update({ status }).eq("id", leadId);
  if (error) throw new Error(error.message);
  await logActivity(leadId, "estado", stageChangeNote(status));
}
export interface CrmCounts {
  leads_total: number;
  leads_by_status: Record<string, number>;
  audit: {
    no_photo: number;
    no_logo: number;
    no_email: number;
    no_phone: number;
  };
  tasks_open_total: number;
  tasks_by_urgency: {
    atrasada: number;
    hoje: number;
    breve: number;
  };
  tasks_by_step: Record<string, number>;
}

export const crmCountsQ = queryOptions({
  queryKey: ["crm-counts"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("get_crm_counts" as never);
    if (error) throw new Error(error.message);
    return data as unknown as CrmCounts;
  },
});
