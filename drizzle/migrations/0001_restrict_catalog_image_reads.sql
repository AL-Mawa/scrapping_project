DROP POLICY IF EXISTS "Catalog images can be signed for display" ON storage.objects;

CREATE POLICY "Published catalog images can be signed"
ON storage.objects FOR SELECT TO anon, authenticated
USING (
  bucket_id = 'catalog-images'
  AND EXISTS (
    SELECT 1
    FROM public.products AS p
    WHERE p.image_path = objects.name
      AND p.is_published = true
  )
);

CREATE POLICY "Administrators can read catalog images"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'catalog-images'
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);