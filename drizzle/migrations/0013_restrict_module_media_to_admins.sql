DROP POLICY IF EXISTS "module-media leitura publica" ON storage.objects;
DROP POLICY IF EXISTS "module-media escrita autenticada" ON storage.objects;

CREATE POLICY "Admins list module media" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'module-media' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Admins upload module media" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'module-media' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Admins update module media" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'module-media' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK (bucket_id = 'module-media' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Admins delete module media" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'module-media' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));