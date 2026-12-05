ALTER TABLE public.leads ADD COLUMN stage_changed_at timestamptz NOT NULL DEFAULT now();
UPDATE public.leads SET stage_changed_at = updated_at;

CREATE OR REPLACE FUNCTION public.leads_stage_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN NEW.stage_changed_at := now(); END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER leads_stage_changed BEFORE UPDATE ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.leads_stage_changed();

CREATE OR REPLACE FUNCTION public.track_presentation_event(_token text, _session text, _type text, _slide text, _data jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE m record;
BEGIN
  IF _type NOT IN ('open','slide','video','link','join','calc') THEN RETURN; END IF;
  IF length(coalesce(_session,'')) > 64 OR length(coalesce(_slide,'')) > 80 OR length(coalesce(_data,'{}'::jsonb)::text) > 2000 THEN RETURN; END IF;
  SELECT id, lead_id INTO m FROM public.meetings WHERE public_token = _token AND (token_expires_at IS NULL OR token_expires_at > now());
  IF m.id IS NULL THEN RETURN; END IF;
  INSERT INTO public.presentation_events(meeting_id, lead_id, session_id, type, slide, data)
  VALUES (m.id, m.lead_id, coalesce(_session,''), _type, _slide, coalesce(_data,'{}'::jsonb));
  -- The lead opening a sent presentation starts the follow-up stage; a signed-in consultant previewing it does not.
  IF _type = 'open' AND auth.uid() IS NULL THEN
    UPDATE public.leads SET status = 'acompanhamento' WHERE id = m.lead_id AND status = 'link_enviado';
    IF FOUND THEN
      INSERT INTO public.activities(lead_id, meeting_id, actor_id, type, description)
      VALUES (m.lead_id, m.id, NULL, 'estado', 'A lead abriu a apresentação · passou a Em Acompanhamento');
    END IF;
  END IF;
END $function$;