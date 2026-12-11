ALTER TABLE public.proposal_messages DROP CONSTRAINT proposal_messages_role_check;
ALTER TABLE public.proposal_messages ADD CONSTRAINT proposal_messages_role_check CHECK (role IN ('user', 'assistant', 'telmo'));
ALTER TABLE public.proposal_conversations ADD COLUMN manual boolean NOT NULL DEFAULT false, ADD COLUMN pending_question text;

GRANT UPDATE (handoff, manual, pending_question, updated_at) ON public.proposal_conversations TO authenticated;
CREATE POLICY "proposal conversations update via meeting" ON public.proposal_conversations
FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id))
WITH CHECK (EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id));

GRANT INSERT ON public.proposal_messages TO authenticated;
CREATE POLICY "proposal messages manual reply" ON public.proposal_messages
FOR INSERT TO authenticated
WITH CHECK (role = 'telmo' AND EXISTS (SELECT 1 FROM public.proposal_conversations c WHERE c.id = conversation_id));