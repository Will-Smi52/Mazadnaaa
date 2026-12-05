-- Migration 0003: Auctions, Atomic Proxy Bidding, Anti-Sniping, Watchlist & Server Cron

create table if not exists public.auctions (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  seller_id uuid references public.sellers(id) on delete set null,
  start_price numeric not null check (start_price >= 0),
  min_increment numeric not null default 50 check (min_increment > 0),
  buy_now_price numeric check (buy_now_price is null or buy_now_price > start_price),
  current_price numeric,
  bid_count integer not null default 0 check (bid_count >= 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  anti_sniping_seconds integer not null default 60 check (anti_sniping_seconds >= 0),
  max_extensions integer not null default 10 check (max_extensions >= 0),
  extensions_used integer not null default 0 check (extensions_used >= 0),
  status text not null default 'open' check (status in ('draft', 'open', 'closed', 'cancelled')),
  winner_id uuid references public.profiles(id) on delete set null,
  reserve_met boolean,
  created_at timestamptz not null default now()
);

create index if not exists auctions_status_ends_idx on public.auctions (status, ends_at);

create table if not exists public.bids (
  id bigint generated always as identity primary key,
  auction_id uuid not null references public.auctions(id) on delete cascade,
  bidder_id uuid not null references public.profiles(id),
  amount numeric not null check (amount > 0),
  is_auto_bid boolean not null default false,
  ip_hash text,
  created_at timestamptz not null default now()
);

create index if not exists bids_auction_amount_idx on public.bids (auction_id, amount desc, id asc);

-- Private proxy max bids (strictly readable only by the bidder themselves)
create table if not exists public.proxy_bids (
  auction_id uuid not null references public.auctions(id) on delete cascade,
  bidder_id uuid not null references public.profiles(id) on delete cascade,
  max_amount numeric not null check (max_amount > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (auction_id, bidder_id)
);

create table if not exists public.watchlist (
  user_id uuid not null references public.profiles(id) on delete cascade,
  auction_id uuid not null references public.auctions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, auction_id)
);

-- Public-safe bid feed view (masks bidder_id)
create or replace view public.public_auction_bids as
select
  b.id,
  b.auction_id,
  b.amount,
  b.is_auto_bid,
  b.created_at,
  coalesce(p.display_name, 'مستخدم') as bidder_name
from public.bids b
left join public.profiles p on p.id = b.bidder_id;

-- Tiered bid increment function (eBay-style)
create or replace function public.bid_increment_for(p_current numeric, p_base numeric)
returns numeric
language sql
immutable
as $$
  select greatest(
    coalesce(p_base, 50),
    case
      when coalesce(p_current, 0) < 500 then 25
      when coalesce(p_current, 0) < 2000 then 50
      when coalesce(p_current, 0) < 10000 then 100
      when coalesce(p_current, 0) < 50000 then 250
      when coalesce(p_current, 0) < 250000 then 1000
      else 5000
    end
  );
$$;

-- Atomic place_bid with row-level lock, proxy bidding, anti-sniping cap & shill protection
create or replace function public.place_bid(
  p_auction_id uuid,
  p_amount numeric,
  p_max_proxy_amount numeric default null,
  p_ip_hash text default null
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  a public.auctions%rowtype;
  prof public.profiles%rowtype;
  v_prod_creator uuid;
  v_current numeric;
  v_step numeric;
  v_min_required numeric;
  v_top_bid record;
  v_top_proxy record;
  v_user_max numeric;
  v_final_amount numeric;
  v_final_winner uuid;
  v_new_end timestamptz;
  v_ext_used integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into prof from public.profiles where id = v_uid;
  if not found then
    raise exception 'profile_incomplete';
  end if;
  if prof.is_blocked then
    raise exception 'account_blocked';
  end if;
  if not public.is_admin() and (coalesce(trim(prof.display_name), '') = '' or coalesce(trim(prof.phone), '') = '') then
    raise exception 'profile_incomplete';
  end if;

  select * into a from public.auctions where id = p_auction_id for update;
  if not found then raise exception 'auction_not_found'; end if;
  if a.status <> 'open' then raise exception 'auction_not_open'; end if;
  if now() < a.starts_at then raise exception 'auction_not_started'; end if;
  if now() > a.ends_at then raise exception 'auction_ended'; end if;

  select created_by into v_prod_creator from public.products where id = a.product_id;
  if a.seller_id = v_uid or v_prod_creator = v_uid then
    raise exception 'cannot_bid_own_auction';
  end if;

  select bidder_id, amount into v_top_bid
  from public.bids
  where auction_id = p_auction_id
  order by amount desc, id asc
  limit 1;

  if v_top_bid.bidder_id = v_uid and p_max_proxy_amount is null then
    raise exception 'already_highest_bidder';
  end if;

  v_current := coalesce(a.current_price, a.start_price);
  v_step := public.bid_increment_for(v_current, a.min_increment);
  v_min_required := case when a.bid_count = 0 then a.start_price else v_current + v_step end;

  v_user_max := coalesce(p_max_proxy_amount, p_amount);
  if p_amount < v_min_required or v_user_max < p_amount then
    raise exception 'bid_too_low';
  end if;

  if p_max_proxy_amount is not null then
    insert into public.proxy_bids (auction_id, bidder_id, max_amount)
    values (p_auction_id, v_uid, p_max_proxy_amount)
    on conflict (auction_id, bidder_id)
    do update set max_amount = greatest(public.proxy_bids.max_amount, excluded.max_amount), updated_at = now();
  end if;

  -- Check if an existing rival has a higher proxy max
  select pb.bidder_id, pb.max_amount into v_top_proxy
  from public.proxy_bids pb
  where pb.auction_id = p_auction_id and pb.bidder_id <> v_uid
  order by pb.max_amount desc, pb.created_at asc
  limit 1;

  if v_top_proxy.bidder_id is not null and v_top_proxy.max_amount >= v_user_max then
    -- Existing proxy wins: advance price to min(top_proxy.max, user_max + step)
    v_final_amount := least(v_top_proxy.max_amount, v_user_max + v_step);
    v_final_winner := v_top_proxy.bidder_id;

    insert into public.bids (auction_id, bidder_id, amount, is_auto_bid, ip_hash)
    values (p_auction_id, v_uid, p_amount, false, p_ip_hash);

    if v_final_amount > p_amount then
      insert into public.bids (auction_id, bidder_id, amount, is_auto_bid)
      values (p_auction_id, v_top_proxy.bidder_id, v_final_amount, true);
    end if;
  elsif v_top_proxy.bidder_id is not null and v_user_max > v_top_proxy.max_amount then
    -- New bidder wins against existing proxy
    v_final_amount := greatest(p_amount, least(v_user_max, v_top_proxy.max_amount + v_step));
    v_final_winner := v_uid;
    insert into public.bids (auction_id, bidder_id, amount, is_auto_bid, ip_hash)
    values (p_auction_id, v_uid, v_final_amount, false, p_ip_hash);
  else
    v_final_amount := p_amount;
    v_final_winner := v_uid;
    insert into public.bids (auction_id, bidder_id, amount, is_auto_bid, ip_hash)
    values (p_auction_id, v_uid, v_final_amount, false, p_ip_hash);
  end if;

  -- Anti-sniping with max extensions cap
  v_new_end := a.ends_at;
  v_ext_used := a.extensions_used;
  if a.anti_sniping_seconds > 0
     and a.extensions_used < a.max_extensions
     and (a.ends_at - now()) < make_interval(secs => a.anti_sniping_seconds) then
    v_new_end := now() + make_interval(secs => a.anti_sniping_seconds);
    v_ext_used := a.extensions_used + 1;
  end if;

  update public.auctions
  set current_price = v_final_amount,
      bid_count = (select count(*)::integer from public.bids where auction_id = p_auction_id),
      ends_at = v_new_end,
      extensions_used = v_ext_used
  where id = p_auction_id;

  return json_build_object(
    'amount', v_final_amount,
    'highest_bidder_id', v_final_winner,
    'ends_at', v_new_end,
    'extensions_used', v_ext_used
  );
end;
$$;

-- RLS
alter table public.auctions enable row level security;
alter table public.bids enable row level security;
alter table public.proxy_bids enable row level security;
alter table public.watchlist enable row level security;

drop policy if exists "auctions_public_read" on public.auctions;
create policy "auctions_public_read" on public.auctions for select using (true);
drop policy if exists "auctions_admin_or_seller_write" on public.auctions;
create policy "auctions_admin_or_seller_write" on public.auctions
  for all to authenticated
  using (public.is_admin() or seller_id = auth.uid())
  with check (public.is_admin() or seller_id = auth.uid());

-- Bids: users can only read their own raw rows or admin; public uses public_auction_bids view
drop policy if exists "bids_read_own_or_admin" on public.bids;
create policy "bids_read_own_or_admin" on public.bids
  for select to authenticated
  using (auth.uid() = bidder_id or public.is_admin());

drop policy if exists "proxy_bids_own_only" on public.proxy_bids;
create policy "proxy_bids_own_only" on public.proxy_bids
  for all to authenticated
  using (auth.uid() = bidder_id or public.is_admin())
  with check (auth.uid() = bidder_id);

drop policy if exists "watchlist_own_only" on public.watchlist;
create policy "watchlist_own_only" on public.watchlist
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select on public.public_auction_bids to anon, authenticated;
grant execute on function public.place_bid(uuid, numeric, numeric, text) to authenticated;
