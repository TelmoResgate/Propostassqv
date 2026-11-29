CREATE OR REPLACE FUNCTION public.public_commercial_text(_text text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT coalesce(string_agg(part, ' '), '') FROM regexp_split_to_table(coalesce(_text,''), E'[;\\n]|[.]\\s+|\\s*[·|]\\s*') part WHERE part !~* '(descont.*(autoriz|máxim|maxim)|TR(10|20|30|50)\y|c[oó]dig.*descont)' $$;
CREATE OR REPLACE FUNCTION public.get_public_presentation(_token text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
select jsonb_build_object(
'restaurant',l.restaurant,'logo_url',l.logo_url,'mode',m.presentation_mode,
'lead_info',jsonb_build_object('services',l.services,'channels',l.channels,'avg_orders',l.avg_orders,'avg_ticket',l.avg_ticket,'num_locations',l.num_locations,'location',l.location),
'needs',l.needs,'modules',m.modules,'current_index',m.current_index,
'calc',m.calc - 'setupDiscountCode' - 'setupDiscountPct' - 'authorizedDiscount' - 'max_discount',
'setup_total',(select round(p.setup_fee * greatest(1,coalesce(jsonb_array_length(case when jsonb_typeof(m.calc->'nifs')='array' then m.calc->'nifs' else '[]'::jsonb end),1)) * (1 - least(100,greatest(0,case when jsonb_typeof(m.calc->'setupDiscountPct')='number' then (m.calc->>'setupDiscountPct')::numeric else 0 end))/100),2) from public.plans p where p.id=m.selected_plan and p.validated),
'plan_reason',public.public_commercial_text(m.plan_reason),'answers',l.discovery_answers,'structure',l.business_structure,
'plan',(select to_jsonb(p) || jsonb_build_object('conditions',public.public_commercial_text(p.conditions)) from public.plans p where p.id=m.selected_plan and p.validated),
'plans',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'monthly',p.monthly,'setup_fee',p.setup_fee,'quarterly',p.quarterly,'quarterly_note',p.quarterly_note,'features',(select coalesce(jsonb_agg(public.public_commercial_text(f)), '[]') from unnest(p.features) f where public.public_commercial_text(f)<>''),'conditions',public.public_commercial_text(p.conditions)) order by p.sort),'[]') from public.plans p where p.validated),
'module_content',(select coalesce(jsonb_agg(to_jsonb(md) order by md.sort),'[]') from public.modules md where md.active and (md.id=any(m.modules) or md.title ~* '(reservas|QR\s*Code|v[aá]rios restaurantes|v[aá]rias marcas)')),
'extras',(select coalesce(jsonb_agg(to_jsonb(e) order by e.sort),'[]') from public.extras e where e.validated),
'register_url',s.register_url,'demo_url',s.demo_url,'vat_rate',s.vat_rate,'commercial_conditions',public.public_commercial_text(s.commercial_conditions))
from public.meetings m join public.leads l on l.id=m.lead_id cross join public.app_settings s
where s.id=1 and m.public_token=_token and _token is not null and length(_token)>=24 and m.token_expires_at>now()
$$;