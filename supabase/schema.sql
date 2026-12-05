-- مزادنا - قاعدة البيانات
-- التشغيل: Supabase Dashboard > SQL Editor > الصق الملف ده كله > Run
-- كل اللي تحت مجاني وشغال على الباقة المجانية

-- ============ الجداول ============

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  phone text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  image_url text not null default '',
  category text not null default 'عام',
  estimate_min numeric,
  estimate_max numeric,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.auctions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  start_price numeric not null check (start_price >= 0),
  min_increment numeric not null default 50 check (min_increment > 0),
  current_price numeric,
  bid_count integer not null default 0,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'open' check (status in ('draft','open','closed','cancelled')),
  winner_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.bids (
  id bigint generated always as identity primary key,
  auction_id uuid not null references public.auctions(id) on delete cascade,
  bidder_id uuid not null references public.profiles(id),
  amount numeric not null check (amount > 0),
  created_at timestamptz not null default now()
);

create index if not exists bids_auction_idx on public.bids (auction_id, id desc);
create index if not exists auctions_status_idx on public.auctions (status, ends_at);

-- ============ ملف المستخدم تلقائياً عند التسجيل ============

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, is_admin)
  values (
    new.id,
    split_part(new.email, '@', 1),
    lower(coalesce(new.email, '')) = 'mazadnaa.eg@gmail.com'
  )
  on conflict (id) do update
    set is_admin = public.profiles.is_admin or excluded.is_admin;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ المزايدة (ذرّية وآمنة) ============
-- بتتنادى من الموقع: supabase.rpc('place_bid', ...)
-- الترتيب: قفل الصف > فحص الحالة والوقت > فحص المبلغ > تسجيل > تمديد آخر دقيقة

create or replace function public.place_bid(p_auction_id uuid, p_amount numeric)
returns json
language plpgsql
security definer set search_path = public
as $$
declare
  a public.auctions%rowtype;
  new_end timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  select * into a from public.auctions where id = p_auction_id for update;
  if not found then raise exception 'auction_not_found'; end if;
  if a.status <> 'open' then raise exception 'auction_not_open'; end if;
  if now() < a.starts_at then raise exception 'auction_not_started'; end if;
  if now() > a.ends_at then raise exception 'auction_ended'; end if;
  if p_amount < coalesce(a.current_price, a.start_price) + a.min_increment then
    raise exception 'bid_too_low';
  end if;

  insert into public.bids (auction_id, bidder_id, amount)
  values (p_auction_id, auth.uid(), p_amount);

  -- حماية من الخطف في آخر لحظة: مزايدة في آخر ٦٠ ثانية تمدد النهاية ٦٠ ثانية
  new_end := a.ends_at;
  if a.ends_at - now() < interval '60 seconds' then
    new_end := now() + interval '60 seconds';
  end if;

  update public.auctions
  set current_price = p_amount,
      bid_count = bid_count + 1,
      ends_at = new_end
  where id = p_auction_id;

  return json_build_object(
    'amount', p_amount,
    'ends_at', new_end,
    'bid_count', a.bid_count + 1
  );
end;
$$;

-- ============ قفل المزاد (للمالك) ============

create or replace function public.close_auction(p_auction_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  top_bid record;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'not_admin';
  end if;

  select bidder_id into top_bid
  from public.bids
  where auction_id = p_auction_id
  order by amount desc
  limit 1;

  update public.auctions
  set status = 'closed',
      winner_id = top_bid.bidder_id
  where id = p_auction_id;
end;
$$;

-- ============ صلاحيات الوصول (RLS) ============

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'mazadnaa.eg@gmail.com'
    or exists (select 1 from public.profiles where id = auth.uid() and is_admin);
$$;

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.auctions enable row level security;
alter table public.bids enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.products, public.auctions, public.bids to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant insert, update, delete on public.products, public.auctions to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.place_bid(uuid, numeric) to authenticated;
grant execute on function public.close_auction(uuid) to authenticated;

-- القراءة متاحة للكل (المزادات علنية)
drop policy if exists "products read all" on public.products;
create policy "products read all" on public.products for select using (true);
drop policy if exists "auctions read all" on public.auctions;
create policy "auctions read all" on public.auctions for select using (true);
drop policy if exists "bids read all" on public.bids;
create policy "bids read all" on public.bids for select using (true);

-- البروفايل: كل واحد يشوف ويعدل بتاعه، والأدمن يشوف الكل لحساب الإحصائيات
drop policy if exists "profiles read self" on public.profiles;
create policy "profiles read self" on public.profiles for select using (auth.uid() = id or public.is_admin());
drop policy if exists "profiles update self" on public.profiles;
create policy "profiles update self" on public.profiles for update using (auth.uid() = id);

-- الكتابة للمالك بس
drop policy if exists "products admin write" on public.products;
create policy "products admin write" on public.products for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "auctions admin write" on public.auctions;
create policy "auctions admin write" on public.auctions for all
  using (public.is_admin())
  with check (public.is_admin());

-- ممنوع أي إدخال مزايدات من العميل مباشرة - بس عن طريق place_bid
-- (مفيش policy إدخال على bids، والدالة security definer بتتخطى RLS)

-- ============ البث اللحظي ============
-- Dashboard > Database > Replication: فعّل الجدولين دول، أو شغّل السطرين:

do $$
begin
  alter publication supabase_realtime add table public.bids;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.auctions;
exception when duplicate_object then null;
end $$;

-- ============ مخزن صور المنتجات (اختياري لرفع الصور من لوحة التحكم) ============
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "product images public read" on storage.objects;
create policy "product images public read" on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists "product images admin upload" on storage.objects;
create policy "product images admin upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "product images admin delete" on storage.objects;
create policy "product images admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

-- ============ بعد أول تسجيل دخول للمالك ============
-- السوبر أدمن الرسمي مفعل تلقائياً لإيميل mazadnaa.eg@gmail.com
update public.profiles set is_admin = true where id in (select id from auth.users where lower(email) = 'mazadnaa.eg@gmail.com');
