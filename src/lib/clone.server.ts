import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { ChatMessage, ChatRole } from "@/lib/clone";

/** Loads the public payload and the meeting behind a private token. Returns null when the link is not active. */
async function loadMeeting(token: string) {
  const { data: payload, error } = await supabaseAdmin.rpc("get_public_presentation", { _token: token });
  if (error || !payload || typeof payload !== "object" || Array.isArray(payload)) return null;

  const { data: meeting } = await supabaseAdmin
    .from("meetings")
    .select("id, lead_id, leads(contact_name, restaurant, logo_url)")
    .eq("public_token", token)
    .maybeSingle();
  if (!meeting) return null;

  return { payload: payload as Record<string, unknown>, meeting };
}

/** A proposal is only reachable through its private token while the link is active. */
export async function openProposal(token: string) {
  const loaded = await loadMeeting(token);
  if (!loaded) return null;
  const { payload, meeting } = loaded;
  return {
    payload,
    meetingId: meeting.id,
    leadId: meeting.lead_id,
    contactName: meeting.leads?.contact_name ?? null,
    restaurant: meeting.leads?.restaurant ?? null,
  };
}

/** One conversation per proposal and browser: the visitor id is kept by the browser so a reload resumes the thread. */
export async function findConversation(meetingId: string, session: string) {
  const { data } = await supabaseAdmin
    .from("proposal_conversations")
    .select("id, manual, handoff")
    .eq("meeting_id", meetingId)
    .eq("session_id", session)
    .maybeSingle();
  return data;
}

export async function ensureConversation(meetingId: string, leadId: string, session: string) {
  const found = await findConversation(meetingId, session);
  if (found) return found;
  const { data, error } = await supabaseAdmin
    .from("proposal_conversations")
    .upsert({ meeting_id: meetingId, lead_id: leadId, session_id: session }, { onConflict: "meeting_id,session_id" })
    .select("id, manual, handoff")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function conversationMessages(conversationId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabaseAdmin
    .from("proposal_messages")
    .select("id, role, content, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map((m) => ({ ...m, role: m.role as ChatRole }));
}

/** Returns false when the same visitor message was already stored (a retry). */
export async function addMessage(conversationId: string, role: ChatRole, content: string, clientMessageId?: string) {
  const { error } = await supabaseAdmin.from("proposal_messages").insert({
    conversation_id: conversationId,
    role,
    content,
    ...(clientMessageId ? { client_message_id: clientMessageId } : {}),
  });
  if (error && error.code !== "23505") throw new Error(error.message);
  return !error;
}

export async function touchConversation(conversationId: string, pendingQuestion?: string) {
  const { error } = await supabaseAdmin
    .from("proposal_conversations")
    .update({
      updated_at: new Date().toISOString(),
      ...(pendingQuestion ? { handoff: true, pending_question: pendingQuestion } : {}),
    })
    .eq("id", conversationId);
  if (error) throw new Error(error.message);
}

export async function chatHistory(token: string, session: string) {
  const loaded = await loadMeeting(token);
  if (!loaded) return null;
  const { payload, meeting } = loaded;

  const conversation = await findConversation(meeting.id, session);
  const messages = conversation ? await conversationMessages(conversation.id) : [];

  return {
    payload,
    meetingId: meeting.id,
    leadId: meeting.lead_id,
    contactName: meeting.leads?.contact_name ?? null,
    restaurant: meeting.leads?.restaurant ?? null,
    logoUrl: meeting.leads?.logo_url ?? null,
    conversation,
    messages,
  };
}
