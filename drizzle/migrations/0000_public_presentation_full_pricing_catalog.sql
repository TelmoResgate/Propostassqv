CREATE OR REPLACE FUNCTION public.get_public_presentation(_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'restaurant', l.restaurant,
    'logo_url', l.logo_url,
    'mode', m.presentation_mode,
    'lead_info', jsonb_build_object('services', l.services, 'channels', l.channels, 'avg_orders', l.avg_orders, 'avg_ticket', l.avg_ticket, 'num_locations', l.num_locations, 'location', l.location),
    'needs', l.needs,
    'modules', m.modules,
    'current_index', m.current_index,
    'calc', m.calc,
    'plan_reason', m.plan_reason,
    'answers', l.discovery_answers,
    'structure', l.business_structure,
    'plan', (select to_jsonb(p) from public.plans p where p.id = m.selected_plan and p.validated),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'monthly', p.monthly, 'setup_fee', p.setup_fee, 'quarterly', p.quarterly, 'quarterly_note', p.quarterly_note, 'features', p.features, 'conditions', p.conditions) order by p.sort), '[]') from public.plans p where p.validated),
    'module_content', (select coalesce(jsonb_agg(to_jsonb(md) order by md.sort), '[]') from public.modules md where md.id = any(m.modules) and md.active),
    'extras', (select coalesce(jsonb_agg(to_jsonb(e) order by e.sort), '[]') from public.extras e where e.validated),
    'register_url', s.register_url, 'demo_url', s.demo_url, 'vat_rate', s.vat_rate,
    'commercial_conditions', s.commercial_conditions
  )
  from public.meetings m join public.leads l on l.id = m.lead_id cross join public.app_settings s
  where s.id = 1 and m.public_token = _token and _token is not null and length(_token) >= 24 and m.token_expires_at > now()
$function$;