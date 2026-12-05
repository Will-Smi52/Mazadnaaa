-- مزادنا - ترقية جدول المستخدمين وتوثيق الموبايل ومنع الحسابات المحظورة
-- التشغيل: Supabase Dashboard > SQL Editor > الصق > Run

alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists country_code text;
alter table public.profiles add column if not exists phone_verified boolean not null default false;
alter table public.profiles add column if not exists carrier_type text default 'unknown';
alter table public.profiles add column if not exists carrier_name text;
alter table public.profiles add column if not exists is_blocked boolean not null default false;

-- منع تكرار رقم الموبايل على أكثر من حساب
create unique index if not exists profiles_phone_unique_idx
  on public.profiles (phone)
  where phone is not null and phone <> '';

-- تعبئة الإيميلات الموجودة حالياً في جدول profiles
update public.profiles p
set email = u.email
from auth.users u
where p.id = u.id and (p.email is null or p.email = '');

-- تحديث دالة إنشاء المستخدم لحفظ الإيميل وبيانات الموبايل والشبكة تلقائياً
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $f1$
begin
  insert into public.profiles (
    id, email, display_name, country_code, phone, carrier_type, carrier_name, is_admin
  )
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1)),
    nullif(new.raw_user_meta_data ->> 'country_code', ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'carrier_type', ''), 'unknown'),
    nullif(new.raw_user_meta_data ->> 'carrier_name', ''),
    lower(coalesce(new.email, '')) = 'mazadnaa.eg@gmail.com'
  )
  on conflict (id) do update set
    email = excluded.email,
    is_admin = public.profiles.is_admin or excluded.is_admin;
  return new;
end;
$f1$;

-- السماح للسوبر أدمن بتعديل حالة المستخدمين (توثيق / حظر)
drop policy if exists "profiles update self" on public.profiles;
create policy "profiles update self" on public.profiles
  for update using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- تحديث دالة المزايدة لمنع الحسابات المحظورة
create or replace function public.place_bid(p_auction_id uuid, p_amount numeric)
returns json
language plpgsql
security definer set search_path = public
as $f3$
declare
  a public.auctions%rowtype;
  new_end timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  if exists (select 1 from public.profiles where id = auth.uid() and is_blocked) then
    raise exception 'account_blocked';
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
$f3$;
