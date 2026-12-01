-- Tells the public screen whether a link merely expired (the lead may reactivate it) or does not exist.
CREATE OR REPLACE FUNCTION public.public_link_state(_token text)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  select case when m.token_expires_at > now() then 'ativo' else 'expirado' end
  from public.meetings m
  where m.public_token = _token and _token is not null and length(_token) >= 24 and m.token_expires_at is not null
$$;

-- The lead extends an expired link by the standard 7-day lifetime (LINK_DAYS in src/lib/presentation-link.ts).
CREATE OR REPLACE FUNCTION public.reactivate_public_link(_token text, _session text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE m public.meetings;
BEGIN
  IF _token IS NULL OR length(_token) < 24 OR length(coalesce(_session, '')) > 64 THEN RETURN false; END IF;
  SELECT * INTO m FROM public.meetings WHERE public_token = _token AND token_expires_at IS NOT NULL FOR UPDATE;
  IF m.id IS NULL THEN RETURN false; END IF;
  IF m.token_expires_at > now() THEN RETURN true; END IF;
  UPDATE public.meetings SET token_expires_at = now() + interval '7 days' WHERE id = m.id;
  INSERT INTO public.presentation_events (meeting_id, lead_id, session_id, type, slide, data)
  VALUES (m.id, m.lead_id, coalesce(_session, ''), 'reactivate', '', jsonb_build_object('expired_at', m.token_expires_at));
  INSERT INTO public.activities (lead_id, meeting_id, actor_id, type, description)
  VALUES (m.lead_id, m.id, null, 'lead_reativou_link', 'A lead reativou sozinha a proposta expirada por mais 7 dias');
  RETURN true;
END $$;

-- Per-lead engagement totals for the priority list; runs as the caller, so the existing row rules apply.
CREATE OR REPLACE FUNCTION public.lead_engagement(_decision text[])
RETURNS TABLE (lead_id uuid, sessions integer, last_at timestamptz, decision_seconds integer, last_decision_at timestamptz, joins integer, videos integer, reactivated_at timestamptz)
LANGUAGE sql
STABLE SECURITY INVOKER
SET search_path TO 'public'
AS $$
  select e.lead_id,
    (count(distinct e.session_id) filter (where e.type = 'open'))::integer,
    max(e.created_at),
    coalesce(sum(case when e.type = 'slide' and e.slide = any(_decision) and jsonb_typeof(e.data->'seconds') = 'number'
      then least(greatest((e.data->>'seconds')::numeric, 0), 1800) else 0 end), 0)::integer,
    max(e.created_at) filter (where e.type = 'slide' and e.slide = any(_decision)),
    (count(*) filter (where e.type = 'join'))::integer,
    (count(*) filter (where e.type = 'video'))::integer,
    max(e.created_at) filter (where e.type = 'reactivate')
  from public.presentation_events e
  group by e.lead_id
$$;

REVOKE EXECUTE ON FUNCTION public.public_link_state(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.reactivate_public_link(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.lead_engagement(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_link_state(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reactivate_public_link(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lead_engagement(text[]) TO authenticated;