-- Migration 0002: Catalog, Sellers (Marketplace), Arabic Full-Text Search & Isolated Reserves

create sequence if not exists public.product_code_seq start with 10001 increment by 1;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete set null,
  slug text not null unique,
  name_ar text not null,
  name_en text not null,
  icon text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.sellers (
  id uuid primary key references public.profiles(id) on delete cascade,
  store_name text not null,
  store_slug text not null unique,
  kyc_status text not null default 'pending' check (kyc_status in ('pending', 'verified', 'rejected', 'suspended')),
  national_id_last4 text,
  commission_rate numeric(5, 2) not null default 5.00 check (commission_rate >= 0 and commission_rate <= 50),
  rating_avg numeric(3, 2) not null default 0,
  rating_count integer not null default 0,
  governorate text,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  product_code integer not null unique default nextval('public.product_code_seq'),
  slug text unique,
  seller_id uuid references public.sellers(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  category text not null default 'عام',
  title text not null,
  description text not null default '',
  condition text not null default 'used' check (condition in ('new', 'used', 'refurbished')),
  brand text,
  governorate text,
  city text,
  attributes jsonb not null default '{}',
  image_url text not null default '',
  images jsonb not null default '[]',
  estimate_min numeric check (estimate_min is null or estimate_min >= 0),
  estimate_max numeric check (estimate_max is null or estimate_max >= 0),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Arabic normalization helper for Full-Text & trigram search
create or replace function public.normalize_arabic(input_text text)
returns text
language sql
immutable
as $$
  select lower(
    regexp_replace(
      translate(
        coalesce(input_text, ''),
        'أإآىة',
        'ااايه'
      ),
      '[\u064B-\u065F\u0670]',
      '',
      'g'
    )
  );
$$;

alter table public.products
  add column if not exists search_text text generated always as (
    public.normalize_arabic(title || ' ' || coalesce(description, '') || ' ' || coalesce(category, '') || ' ' || coalesce(brand, '') || ' ' || product_code::text)
  ) stored;

create index if not exists products_search_trgm_idx
  on public.products using gin (search_text gin_trgm_ops);
create index if not exists products_category_idx on public.products (category_id, category);

-- Isolated Reserve Price table (NEVER readable by buyers/public)
create table if not exists public.product_reserves (
  product_id uuid primary key references public.products(id) on delete cascade,
  reserve_price numeric not null check (reserve_price >= 0),
  updated_at timestamptz not null default now()
);

-- RLS
alter table public.categories enable row level security;
alter table public.sellers enable row level security;
alter table public.products enable row level security;
alter table public.product_reserves enable row level security;

drop policy if exists "categories_public_read" on public.categories;
create policy "categories_public_read" on public.categories for select using (true);
drop policy if exists "categories_admin_write" on public.categories;
create policy "categories_admin_write" on public.categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "sellers_public_read_verified" on public.sellers;
create policy "sellers_public_read_verified" on public.sellers
  for select using (kyc_status = 'verified' or auth.uid() = id or public.is_admin());
drop policy if exists "sellers_self_insert" on public.sellers;
create policy "sellers_self_insert" on public.sellers
  for insert to authenticated with check (auth.uid() = id);
drop policy if exists "sellers_admin_update" on public.sellers;
create policy "sellers_admin_update" on public.sellers
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "products_public_read" on public.products;
create policy "products_public_read" on public.products for select using (true);
drop policy if exists "products_admin_or_seller_write" on public.products;
create policy "products_admin_or_seller_write" on public.products
  for all to authenticated
  using (public.is_admin() or seller_id = auth.uid())
  with check (public.is_admin() or seller_id = auth.uid());

-- STRICT: Only admin or owning seller can touch product_reserves
drop policy if exists "reserves_admin_or_owner_only" on public.product_reserves;
create policy "reserves_admin_or_owner_only" on public.product_reserves
  for all to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = product_id and p.seller_id = auth.uid()
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = product_id and p.seller_id = auth.uid()
    )
  );

grant usage, select on sequence public.product_code_seq to authenticated;
