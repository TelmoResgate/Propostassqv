CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
      and (
        auth.uid() is null
        or _user_id = auth.uid()
        or exists (select 1 from public.user_roles a where a.user_id = auth.uid() and a.role = 'admin')
      )
  )
$function$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated, service_role;

DROP POLICY IF EXISTS "Memória comercial da própria lead ou admin" ON public.lead_objections;
CREATE POLICY "Memória comercial da própria lead ou admin" ON public.lead_objections
FOR ALL TO authenticated
USING (
  (select public.has_role((select auth.uid()), 'admin'))
  OR ((select public.is_staff((select auth.uid())))
      AND lead_id IN (select l.id from public.leads l where l.owner_id = (select auth.uid())))
)
WITH CHECK (
  (select public.has_role((select auth.uid()), 'admin'))
  OR ((select public.is_staff((select auth.uid())))
      AND lead_id IN (select l.id from public.leads l where l.owner_id = (select auth.uid())))
);

DROP POLICY IF EXISTS "Public read avatars" ON storage.objects;
CREATE POLICY "Users list own avatar files" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'avatars'
  AND ((storage.foldername(name))[1] = (select auth.uid())::text
       OR (select public.has_role((select auth.uid()), 'admin')))
);