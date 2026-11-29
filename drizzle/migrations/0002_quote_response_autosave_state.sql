CREATE OR REPLACE FUNCTION public.save_public_discovery(_token text, _answers jsonb, _structure jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO public AS $$
DECLARE m public.meetings; l public.leads; s jsonb;
BEGIN
SELECT * INTO m FROM public.meetings WHERE public_token=_token AND length(_token)>=24 AND token_expires_at>now();
IF m.id IS NULL THEN RAISE EXCEPTION 'Ligação expirada'; END IF;
SELECT * INTO l FROM public.leads WHERE id=m.lead_id FOR UPDATE;
IF l.status='confirmada' THEN RAISE EXCEPTION 'Orçamento fechado'; END IF;
IF jsonb_typeof(coalesce(_answers,'{}'::jsonb))<>'object' OR jsonb_typeof(coalesce(_structure,'{}'::jsonb))<>'object' OR length(coalesce(_answers,'{}'::jsonb)::text)>20000 OR length(coalesce(_structure,'{}'::jsonb)::text)>20000 THEN RAISE EXCEPTION 'Respostas inválidas'; END IF;
s:=coalesce(_structure,'{}'::jsonb) || jsonb_build_object('responseStatus',case when _structure->>'responseStatus'='validated' then 'validated' else 'draft' end,'savedAt',now());
UPDATE public.leads SET discovery_answers=discovery_answers || coalesce(_answers,'{}'::jsonb),business_structure=business_structure || s,discovery_updated_at=now() WHERE id=m.lead_id;
END $$;
REVOKE ALL ON FUNCTION public.save_public_discovery(text,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_public_discovery(text,jsonb,jsonb) TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.get_public_quote_state(_token text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO public AS $$ SELECT jsonb_build_object('closed',l.status='confirmada','updated_at',l.discovery_updated_at,'status',coalesce(l.business_structure->>'responseStatus','draft')) FROM public.meetings m JOIN public.leads l ON l.id=m.lead_id WHERE m.public_token=_token AND length(_token)>=24 AND m.token_expires_at>now() $$;
REVOKE ALL ON FUNCTION public.get_public_quote_state(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_quote_state(text) TO anon,authenticated;