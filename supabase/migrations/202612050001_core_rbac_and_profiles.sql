-- Migration 0001: Core RBAC, Profiles, Addresses & Security Hardening
create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

do $$ begin
  create type public.app_role as enum ('super_admin', 'admin', 'support', 'seller', 'buyer');
exception when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  country_code text default '+20',
  phone text,
  phone_verified boolean not null default false,
  carrier_type text default 'mobile',
  carrier_name text,
  is_blocked boolean not null default false,
  strikes integer not null default 0 check (strikes >= 0),
  city text,
  address text,
  preferred_locale text not null default 'ar' check (preferred_locale in ('ar', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_phone_unique_idx
  on public.profiles (phone)
  where phone is not null and phone <> '';

create table if not exists public.user_roles (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create index if not exists user_roles_user_idx on public.user_roles (user_id);

create table if not exists public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'المنزل',
  governorate text not null,
  city text not null,
  street_address text not null,
  phone text,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists user_addresses_user_idx on public.user_addresses (user_id);

-- Security-definer role check with empty search_path
create or replace function public.has_role(p_user_id uuid, p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = p_user_id and role = p_role
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role in ('super_admin'::public.app_role, 'admin'::public.app_role)
  );
$$;

-- Prevent self-escalation on profiles (blocks modifying is_blocked, phone_verified, strikes by non-admins)
create or replace function public.guard_profile_sensitive_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then
    new.updated_at := now();
    return new;
  end if;

  if new.is_blocked is distinct from old.is_blocked
     or new.phone_verified is distinct from old.phone_verified
     or new.strikes is distinct from old.strikes then
    raise exception 'forbidden_profile_column_update';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_sensitive_columns on public.profiles;
create trigger trg_guard_profile_sensitive_columns
  before update on public.profiles
  for each row execute function public.guard_profile_sensitive_columns();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (
    id, email, display_name, country_code, phone, carrier_type, carrier_name
  )
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1)),
    coalesce(nullif(new.raw_user_meta_data ->> 'country_code', ''), '+20'),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'carrier_type', ''), 'mobile'),
    nullif(new.raw_user_meta_data ->> 'carrier_name', '')
  )
  on conflict (id) do update set
    email = excluded.email;

  insert into public.user_roles (user_id, role)
  values (new.id, 'buyer'::public.app_role)
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS Policies
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.user_addresses enable row level security;

drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin" on public.profiles
  for select to authenticated
  using (auth.uid() = id or public.is_admin());

drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
  for update to authenticated
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

drop policy if exists "user_roles_read_own_or_admin" on public.user_roles;
create policy "user_roles_read_own_or_admin" on public.user_roles
  for select to authenticated
  using (auth.uid() = user_id or public.is_admin());

drop policy if exists "user_roles_super_admin_write" on public.user_roles;
create policy "user_roles_super_admin_write" on public.user_roles
  for all to authenticated
  using (public.has_role(auth.uid(), 'super_admin'::public.app_role))
  with check (public.has_role(auth.uid(), 'super_admin'::public.app_role));

drop policy if exists "user_addresses_own" on public.user_addresses;
create policy "user_addresses_own" on public.user_addresses
  for all to authenticated
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

grant execute on function public.has_role(uuid, public.app_role) to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
