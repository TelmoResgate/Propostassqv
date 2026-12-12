/** Shared alert rules; a pending question survives automatic replies and manual takeover. */
export type CloneConversation = {
  id: string;
  lead_id: string;
  pending_question: string | null;
  updated_at: string;
};
export const hasPendingQuestion = (conversation: Pick<CloneConversation, "pending_question">) => !!conversation.pending_question?.trim();
export function chatInLast24Hours(updatedAt: string | null, now: number) {
  if (!updatedAt) return false;
  const age = now - Date.parse(updatedAt);
  return Number.isFinite(age) && age >= 0 && age < 24 * 60 * 60 * 1000;
}
export function cloneAlertsByLead<T extends CloneConversation>(conversations: T[], now: number) {
  const result = new Map<string, { pending: T[]; lastAt: string | null; recent: boolean }>();
  for (const conversation of conversations) {
    const entry = result.get(conversation.lead_id) ?? { pending: [], lastAt: null, recent: false };
    if (hasPendingQuestion(conversation)) entry.pending.push(conversation);
    if (Number.isFinite(Date.parse(conversation.updated_at)) && (!entry.lastAt || Date.parse(conversation.updated_at) > Date.parse(entry.lastAt))) entry.lastAt = conversation.updated_at;
    entry.recent ||= chatInLast24Hours(conversation.updated_at, now);
    result.set(conversation.lead_id, entry);
  }
  return result;
}
export function pendingFirst(a: number, b: number) { return Number(b > 0) - Number(a > 0); }
/** Only a successful human reply resolves the outstanding question. */
export const MANUAL_REPLY_PATCH = { manual: true, handoff: false, pending_question: null } as const;
