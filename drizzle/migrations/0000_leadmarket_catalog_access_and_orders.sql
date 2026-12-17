CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE POLICY "Users and administrators can read roles"
ON public.user_roles FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text CHECK (full_name IS NULL OR char_length(full_name) <= 120),
  company_name text CHECK (company_name IS NULL OR char_length(company_name) <= 160),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, company_name) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.sync_profile_from_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, company_name)
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(LEFT(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), 120), ''),
    NULLIF(LEFT(BTRIM(COALESCE(NEW.raw_user_meta_data ->> 'company_name', '')), 160), '')
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email, updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_profile
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.sync_profile_from_auth_user();

CREATE TRIGGER on_auth_user_email_changed_profile
AFTER UPDATE OF email ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.sync_profile_from_auth_user();

INSERT INTO public.profiles (id, email, full_name, company_name)
SELECT
  id,
  email,
  NULLIF(LEFT(BTRIM(COALESCE(raw_user_meta_data ->> 'full_name', '')), 120), ''),
  NULLIF(LEFT(BTRIM(COALESCE(raw_user_meta_data ->> 'company_name', '')), 160), '')
FROM auth.users
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.assign_initial_admin_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL AND lower(COALESCE(NEW.email, '')) = 'admin@gmail.com' THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_initial_admin
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.assign_initial_admin_role();

CREATE TRIGGER on_auth_user_confirmed_initial_admin
AFTER UPDATE OF email_confirmed_at, email ON auth.users
FOR EACH ROW
WHEN (NEW.email_confirmed_at IS NOT NULL AND lower(COALESCE(NEW.email, '')) = 'admin@gmail.com')
EXECUTE FUNCTION public.assign_initial_admin_role();

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role
FROM auth.users
WHERE lower(COALESCE(email, '')) = 'admin@gmail.com'
  AND email_confirmed_at IS NOT NULL
ON CONFLICT (user_id, role) DO NOTHING;

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT ALL ON public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Visitors can read active categories"
ON public.categories FOR SELECT TO anon
USING (is_active = true);

CREATE POLICY "Customers read active categories and admins read all"
ON public.categories FOR SELECT TO authenticated
USING (is_active = true OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators create categories"
ON public.categories FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators update categories"
ON public.categories FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators delete categories"
ON public.categories FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  lead_count integer NOT NULL DEFAULT 0 CHECK (lead_count >= 0),
  location_coverage text NOT NULL DEFAULT 'Coverage details pending',
  original_price numeric(10,2) NOT NULL DEFAULT 0 CHECK (original_price >= 0),
  selling_price numeric(10,2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0 AND selling_price <= original_price),
  image_path text,
  is_published boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT false,
  sample_enabled boolean NOT NULL DEFAULT false,
  database_available boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name)
);
GRANT SELECT ON public.products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Visitors can read published listings"
ON public.products FOR SELECT TO anon
USING (is_published = true);

CREATE POLICY "Customers read published listings and admins read all"
ON public.products FOR SELECT TO authenticated
USING (is_published = true OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators create listings"
ON public.products FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators update listings"
ON public.products FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators delete listings"
ON public.products FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TABLE public.product_files (
  product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  sample_object_path text,
  database_object_path text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_files TO authenticated;
GRANT ALL ON public.product_files TO service_role;
ALTER TABLE public.product_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Administrators read product file details"
ON public.product_files FOR SELECT TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators add product file details"
ON public.product_files FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators update product file details"
ON public.product_files FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators delete product file details"
ON public.product_files FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE UNIQUE INDEX product_files_sample_object_path_uidx
ON public.product_files (sample_object_path)
WHERE sample_object_path IS NOT NULL;

CREATE UNIQUE INDEX product_files_database_object_path_uidx
ON public.product_files (database_object_path)
WHERE database_object_path IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_product_database_availability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_product_id uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.product_id IS DISTINCT FROM NEW.product_id THEN
    UPDATE public.products
    SET database_available = EXISTS (
      SELECT 1 FROM public.product_files
      WHERE product_id = OLD.product_id AND database_object_path IS NOT NULL
    ), updated_at = now()
    WHERE id = OLD.product_id;
  END IF;

  IF TG_OP = 'DELETE' THEN
    target_product_id := OLD.product_id;
  ELSE
    target_product_id := NEW.product_id;
  END IF;

  UPDATE public.products
  SET database_available = EXISTS (
    SELECT 1 FROM public.product_files
    WHERE product_id = target_product_id AND database_object_path IS NOT NULL
  ), updated_at = now()
  WHERE id = target_product_id;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER product_files_sync_database_availability
AFTER INSERT OR UPDATE OR DELETE ON public.product_files
FOR EACH ROW EXECUTE FUNCTION public.sync_product_database_availability();

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  amount numeric(10,2) NOT NULL CHECK (amount >= 0),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  payment_mode text NOT NULL DEFAULT 'demo' CHECK (payment_mode = 'demo'),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Customers read own orders and admins read all"
ON public.orders FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE OR REPLACE FUNCTION public.create_demo_purchase(p_product_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_user_id uuid := auth.uid();
  created_order_id uuid;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in is required to place a demo order';
  END IF;

  INSERT INTO public.orders (user_id, product_id, amount, payment_status, payment_mode)
  SELECT current_user_id, p.id, p.selling_price, 'paid', 'demo'
  FROM public.products AS p
  WHERE p.id = p_product_id
    AND p.is_published = true
    AND (p.is_demo = true OR p.database_available = true)
  RETURNING id INTO created_order_id;

  IF created_order_id IS NULL THEN
    RAISE EXCEPTION 'This listing is not available for demo purchase';
  END IF;

  RETURN created_order_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_demo_purchase(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_demo_purchase(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_my_database_download(p_product_id uuid)
RETURNS TABLE (download_kind text, object_path text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    CASE WHEN pf.database_object_path IS NULL THEN 'template' ELSE 'file' END,
    pf.database_object_path
  FROM public.orders AS o
  JOIN public.products AS p ON p.id = o.product_id
  LEFT JOIN public.product_files AS pf ON pf.product_id = p.id
  WHERE o.user_id = (SELECT auth.uid())
    AND o.product_id = p_product_id
    AND o.payment_status = 'paid'
  ORDER BY o.created_at DESC
  LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.get_my_database_download(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_database_download(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_public_sample_path(p_product_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pf.sample_object_path
  FROM public.products AS p
  JOIN public.product_files AS pf ON pf.product_id = p.id
  WHERE p.id = p_product_id
    AND p.is_published = true
    AND p.sample_enabled = true
    AND pf.sample_object_path IS NOT NULL
  LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.get_public_sample_path(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_sample_path(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_read_lead_sample(object_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.product_files AS pf
    JOIN public.products AS p ON p.id = pf.product_id
    WHERE pf.sample_object_path = object_path
      AND p.is_published = true
      AND p.sample_enabled = true
  );
$$;
REVOKE EXECUTE ON FUNCTION public.can_read_lead_sample(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_read_lead_sample(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_download_lead_database(object_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.product_files AS pf
    JOIN public.orders AS o ON o.product_id = pf.product_id
    WHERE pf.database_object_path = object_path
      AND o.user_id = (SELECT auth.uid())
      AND o.payment_status = 'paid'
  );
$$;
REVOKE EXECUTE ON FUNCTION public.can_download_lead_database(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_download_lead_database(text) TO authenticated, service_role;

CREATE POLICY "Catalog images can be signed for display"
ON storage.objects FOR SELECT TO anon, authenticated
USING (bucket_id = 'catalog-images');

CREATE POLICY "Administrators upload catalog images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'catalog-images' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators update catalog images"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'catalog-images' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK (bucket_id = 'catalog-images' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators delete catalog images"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'catalog-images' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Publicly enabled samples can be signed"
ON storage.objects FOR SELECT TO anon
USING (bucket_id = 'lead-samples' AND (SELECT public.can_read_lead_sample(name)));

CREATE POLICY "Customers and administrators can read enabled samples"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'lead-samples'
  AND (
    (SELECT public.can_read_lead_sample(name))
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

CREATE POLICY "Administrators upload samples"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'lead-samples' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators update samples"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'lead-samples' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK (bucket_id = 'lead-samples' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators delete samples"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'lead-samples' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Purchasers and administrators can read full databases"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'lead-databases'
  AND (
    (SELECT public.can_download_lead_database(name))
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

CREATE POLICY "Administrators upload full databases"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'lead-databases' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators update full databases"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'lead-databases' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK (bucket_id = 'lead-databases' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Administrators delete full databases"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'lead-databases' AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE INDEX products_published_category_created_idx
ON public.products (is_published, category_id, created_at DESC);
CREATE INDEX orders_user_created_idx
ON public.orders (user_id, created_at DESC);
CREATE INDEX orders_product_idx
ON public.orders (product_id);
CREATE INDEX categories_active_order_idx
ON public.categories (is_active, display_order);

INSERT INTO public.categories (name, slug, display_order) VALUES
  ('Directors', 'directors', 1),
  ('CEOs', 'ceos', 2),
  ('HR Managers', 'hr-managers', 3),
  ('IT Managers', 'it-managers', 4),
  ('Construction Companies', 'construction-companies', 5),
  ('Real Estate', 'real-estate', 6),
  ('Schools', 'schools', 7),
  ('Hospitals', 'hospitals', 8),
  ('Manufacturing', 'manufacturing', 9),
  ('Procurement', 'procurement', 10),
  ('Digital Marketing', 'digital-marketing', 11),
  ('Wholesale', 'wholesale', 12)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.products (
  category_id, name, slug, description, lead_count, location_coverage,
  original_price, selling_price, is_published, is_demo, sample_enabled
)
SELECT c.id, p.name, p.slug, p.description, p.lead_count, 'India · demo coverage', p.price, p.price, true, true, true
FROM (VALUES
  ('directors', 'Directors Database', 'directors-database', 'Demo listing only. No genuine contact records are included. An administrator can upload the actual database file.', 177000, 999::numeric),
  ('hr-managers', 'HR Managers Database', 'hr-managers-database', 'Demo listing only. No genuine contact records are included. An administrator can upload the actual database file.', 80000, 1499::numeric),
  ('schools', 'Schools Database', 'schools-database', 'Demo listing only. No genuine contact records are included. An administrator can upload the actual database file.', 25000, 499::numeric),
  ('construction-companies', 'Construction Database', 'construction-database', 'Demo listing only. No genuine contact records are included. An administrator can upload the actual database file.', 35000, 799::numeric),
  ('it-managers', 'IT Managers Database', 'it-managers-database', 'Demo listing only. No genuine contact records are included. An administrator can upload the actual database file.', 45000, 999::numeric)
) AS p(category_slug, name, slug, description, lead_count, price)
JOIN public.categories AS c ON c.slug = p.category_slug
ON CONFLICT (slug) DO NOTHING;