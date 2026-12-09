CREATE TABLE public.proposal_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  session_id text NOT NULL,
  qualification text NOT NULL DEFAULT 'fria' CHECK (qualification IN ('fria', 'morna', 'quente')),
  contact jsonb NOT NULL DEFAULT '{}'::jsonb,
  handoff boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (meeting_id, session_id),
  CHECK (length(session_id) BETWEEN 8 AND 64)
);
GRANT SELECT ON public.proposal_conversations TO authenticated;
GRANT ALL ON public.proposal_conversations TO service_role;
ALTER TABLE public.proposal_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "proposal conversations via meeting" ON public.proposal_conversations
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.meetings m WHERE m.id = meeting_id));

CREATE TABLE public.proposal_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.proposal_conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (length(content) BETWEEN 1 AND 12000),
  client_message_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, client_message_id)
);
GRANT SELECT ON public.proposal_messages TO authenticated;
GRANT ALL ON public.proposal_messages TO service_role;
ALTER TABLE public.proposal_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "proposal messages via conversation" ON public.proposal_messages
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.proposal_conversations c WHERE c.id = conversation_id));

CREATE INDEX proposal_conversations_lead_updated_idx ON public.proposal_conversations (lead_id, updated_at DESC);
CREATE INDEX proposal_messages_conversation_created_idx ON public.proposal_messages (conversation_id, created_at);