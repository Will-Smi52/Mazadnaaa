-- Migration 0004: Orders, State Machine, Payments (Webhook-only), Shipments, Notifications & Audit

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null unique references public.auctions(id) on delete restrict,
  buyer_id uuid not null references public.profiles(id) on delete restrict,
  seller_id uuid references public.sellers(id) on delete set null,
  amount numeric not null check (amount >= 0),
  shipping_fee numeric not null default 0 check (shipping_fee >= 0),
  total_amount numeric generated always as (amount + shipping_fee) stored,
  status text not null default 'pending_payment' check (
    status in ('pending_payment', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled', 'refunded', 'expired_unpaid')
  ),
  payment_method text check (payment_method in ('stripe', 'paymob', 'cod')),
  payment_deadline_at timestamptz not null default (now() + interval '48 hours'),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null check (provider in ('stripe', 'paymob', 'cod')),
  provider_session_id text,
  idempotency_key text not null unique,
  amount numeric not null check (amount >= 0),
  currency text not null default 'egp',
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'refunded')),
  webhook_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  carrier text,
  tracking_number text,
  governorate text,
  city text,
  street_address text,
  notes text,
  shipped_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.seller_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  seller_id uuid not null references public.sellers(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null default '',
  link text not null default '/',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_unread_idx on public.notifications (user_id, is_read, id desc);

create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete set null,
  actor text,
  action text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists activity_log_created_idx on public.activity_log (created_at desc);

-- Server-side idempotent finalization (called by pg_cron every minute)
create or replace function public.finalize_expired_auctions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec record;
  top_bid record;
  v_reserve numeric;
  v_met boolean;
  v_count integer := 0;
begin
  for rec in
    select a.*
    from public.auctions a
    where a.status = 'open' and a.ends_at <= now()
    for update skip locked
  loop
    select r.reserve_price into v_reserve
    from public.product_reserves r
    where r.product_id = rec.product_id;

    select b.bidder_id, b.amount into top_bid
    from public.bids b
    where b.auction_id = rec.id
    order by b.amount desc, b.id asc
    limit 1;

    v_met := (top_bid.bidder_id is not null)
             and (v_reserve is null or v_reserve <= 0 or top_bid.amount >= v_reserve);

    update public.auctions
    set status = 'closed',
        winner_id = case when v_met then top_bid.bidder_id else null end,
        reserve_met = v_met
    where id = rec.id;

    if v_met then
      insert into public.orders (auction_id, buyer_id, seller_id, amount)
      values (rec.id, top_bid.bidder_id, rec.seller_id, top_bid.amount)
      on conflict (auction_id) do nothing;
    end if;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- Strict COD confirmation (Card payments can ONLY be confirmed by service_role Webhook)
create or replace function public.confirm_cod_order(
  p_order_id uuid,
  p_governorate text,
  p_city text,
  p_street_address text
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  o public.orders%rowtype;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.buyer_id <> v_uid then raise exception 'not_order_owner'; end if;
  if o.status <> 'pending_payment' then raise exception 'invalid_order_state'; end if;
  if o.amount > 15000 then raise exception 'cod_limit_exceeded'; end if;

  update public.orders
  set payment_method = 'cod',
      status = 'preparing',
      updated_at = now()
  where id = p_order_id;

  insert into public.payments (order_id, provider, idempotency_key, amount, status)
  values (p_order_id, 'cod', 'cod-' || p_order_id::text, o.amount, 'pending')
  on conflict (idempotency_key) do nothing;

  insert into public.shipments (order_id, governorate, city, street_address)
  values (p_order_id, trim(p_governorate), trim(p_city), trim(p_street_address))
  on conflict (order_id) do update
    set governorate = excluded.governorate,
        city = excluded.city,
        street_address = excluded.street_address;

  return json_build_object('ok', true, 'order_id', p_order_id, 'status', 'preparing');
end;
$$;

-- RLS Policies
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.shipments enable row level security;
alter table public.seller_reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_log enable row level security;

drop policy if exists "orders_buyer_seller_admin_read" on public.orders;
create policy "orders_buyer_seller_admin_read" on public.orders
  for select to authenticated
  using (auth.uid() = buyer_id or auth.uid() = seller_id or public.is_admin());

drop policy if exists "payments_owner_or_admin_read" on public.payments;
create policy "payments_owner_or_admin_read" on public.payments
  for select to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.orders o where o.id = order_id and o.buyer_id = auth.uid())
  );

drop policy if exists "shipments_owner_seller_admin_read" on public.shipments;
create policy "shipments_owner_seller_admin_read" on public.shipments
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_id and (o.buyer_id = auth.uid() or o.seller_id = auth.uid())
    )
  );

drop policy if exists "shipments_admin_or_seller_write" on public.shipments;
create policy "shipments_admin_or_seller_write" on public.shipments
  for all to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.orders o where o.id = order_id and o.seller_id = auth.uid())
  )
  with check (
    public.is_admin()
    or exists (select 1 from public.orders o where o.id = order_id and o.seller_id = auth.uid())
  );

drop policy if exists "seller_reviews_public_read" on public.seller_reviews;
create policy "seller_reviews_public_read" on public.seller_reviews for select using (true);
drop policy if exists "seller_reviews_buyer_insert" on public.seller_reviews;
create policy "seller_reviews_buyer_insert" on public.seller_reviews
  for insert to authenticated
  with check (
    auth.uid() = buyer_id
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.buyer_id = auth.uid() and o.status = 'delivered'
    )
  );

drop policy if exists "notifications_own" on public.notifications;
create policy "notifications_own" on public.notifications
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "notifications_mark_read" on public.notifications;
create policy "notifications_mark_read" on public.notifications
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "activity_insert_own" on public.activity_log;
create policy "activity_insert_own" on public.activity_log
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "activity_read_admin" on public.activity_log;
create policy "activity_read_admin" on public.activity_log
  for select to authenticated using (public.is_admin());

grant execute on function public.confirm_cod_order(uuid, text, text, text) to authenticated;

-- Schedule pg_cron if extension is enabled in Supabase
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('mazadna-finalize-auctions', '* * * * *', 'select public.finalize_expired_auctions();');
  end if;
exception when others then null;
end $$;
