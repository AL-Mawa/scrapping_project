export type CatalogCategory = {
  id: string;
  name: string;
  slug: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type CatalogProduct = {
  id: string;
  name: string;
  slug: string;
  category_id: string | null;
  description: string;
  lead_count: number;
  location_coverage: string;
  original_price: number;
  selling_price: number;
  is_demo: boolean;
  is_published: boolean;
  database_available: boolean;
  sample_enabled: boolean;
  image_path: string | null;
  created_at: string;
  updated_at: string;
  category?: Pick<CatalogCategory, "name" | "slug"> | null;
};

export type CatalogOrder = {
  id: string;
  user_id: string;
  product_id: string;
  amount: number;
  payment_mode: string;
  payment_status: string;
  created_at: string;
};

export type ProductFileRecord = {
  product_id: string;
  database_object_path: string | null;
  sample_object_path: string | null;
  updated_at: string;
};
