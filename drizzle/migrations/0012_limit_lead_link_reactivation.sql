CREATE OR REPLACE FUNCTION public.public_link_state(_token text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case
    when m.token_expires_at > now() then 'ativo'
    when m.token_expires_at > now() - interval '30 days'
      and l.status not in ('nao_avancou', 'confirmada') then 'expirado'
    else 'indisponivel'
  end
  from public.meetings m
  join public.leads l on l.id = m.lead_id
  where m.public_token = _token and _token is not null and length(_token) >= 24 and m.token_expires_at is not null
$function$;

CREATE OR REPLACE FUNCTION public.reactivate_public_link(_token text, _session text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  m public.meetings;
  _lead_status text;
BEGIN
  IF _token IS NULL OR length(_token) < 24 OR length(coalesce(_session, '')) > 64 THEN RETURN false; END IF;
  SELECT * INTO m FROM public.meetings WHERE public_token = _token AND token_expires_at IS NOT NULL FOR UPDATE;
  IF m.id IS NULL THEN RETURN false; END IF;
  IF m.token_expires_at > now() THEN RETURN true; END IF;

  -- A lead só reabre sozinha dentro de 30 dias após expirar; depois disso, só o consultor.
  IF m.token_expires_at <= now() - interval '30 days' THEN RETURN false; END IF;

  -- Leads fechadas ou perdidas não reabrem a proposta sozinhas.
  SELECT status INTO _lead_status FROM public.leads WHERE id = m.lead_id;
  IF _lead_status IS NULL OR _lead_status IN ('nao_avancou', 'confirmada') THEN RETURN false; END IF;

  -- Prolonga a validade por 7 dias
  UPDATE public.meetings SET token_expires_at = now() + interval '7 days' WHERE id = m.id;

  -- Promove a proposta para a versão atual ativando a oferta nas respostas da lead
  UPDATE public.leads
  SET discovery_answers = coalesce(discovery_answers, '{}'::jsonb) || '{"extra.oferta_ativa": "sim"}'::jsonb
  WHERE id = m.lead_id;

  INSERT INTO public.presentation_events (meeting_id, lead_id, session_id, type, slide, data)
  VALUES (m.id, m.lead_id, coalesce(_session, ''), 'reactivate', '', jsonb_build_object('expired_at', m.token_expires_at));

  INSERT INTO public.activities (lead_id, meeting_id, actor_id, type, description)
  VALUES (m.lead_id, m.id, null, 'lead_reativou_link', 'A lead reativou sozinha a proposta expirada por mais 7 dias');

  RETURN true;
END $function$;