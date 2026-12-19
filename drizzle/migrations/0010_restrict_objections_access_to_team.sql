DROP POLICY IF EXISTS "Todos lêem objeções ativas" ON public.objections;
CREATE POLICY "Equipa lê objeções" ON public.objections
  FOR SELECT TO authenticated
  USING (
    (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'consultor'::public.app_role))
  );

DROP POLICY IF EXISTS "Todos lêem regras" ON public.objection_rules;
CREATE POLICY "Equipa lê regras" ON public.objection_rules
  FOR SELECT TO authenticated
  USING (
    (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    OR (select public.has_role((select auth.uid()), 'consultor'::public.app_role))
  );

DROP POLICY IF EXISTS "Equipa gere memória comercial" ON public.lead_objections;
CREATE POLICY "Memória comercial da própria lead ou admin" ON public.lead_objections
  FOR ALL TO authenticated
  USING (
    (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    OR lead_id IN (SELECT l.id FROM public.leads l WHERE l.owner_id = (select auth.uid()))
  )
  WITH CHECK (
    (select public.has_role((select auth.uid()), 'admin'::public.app_role))
    OR lead_id IN (SELECT l.id FROM public.leads l WHERE l.owner_id = (select auth.uid()))
  );