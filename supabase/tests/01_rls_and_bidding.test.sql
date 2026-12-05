-- Database Verification Tests (pgTAP / Transactional SQL Assertions)
begin;

-- 1. Verify RLS is enabled on all critical tables
do $$
declare
  tbl text;
  rls_on boolean;
begin
  foreach tbl in array array['profiles', 'user_roles', 'user_addresses', 'products', 'product_reserves', 'auctions', 'bids', 'proxy_bids', 'orders', 'payments', 'shipments', 'notifications', 'activity_log']
  loop
    select relrowsecurity into rls_on
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = tbl;

    if not coalesce(rls_on, false) then
      raise exception 'RLS is NOT enabled on table public.%', tbl;
    end if;
  end loop;
end $$;

-- 2. Verify Arabic normalization function
do $$
begin
  if public.normalize_arabic('أحمد إسلام آلة مكتبة') <> 'احمد اسلام اله مكتبه' then
    raise exception 'Arabic normalization mismatch';
  end if;
end $$;

-- 3. Verify bid increment tiers
do $$
begin
  if public.bid_increment_for(200, 10) <> 25 then raise exception 'Tier 1 failed'; end if;
  if public.bid_increment_for(1200, 50) <> 50 then raise exception 'Tier 2 failed'; end if;
  if public.bid_increment_for(5000, 50) <> 100 then raise exception 'Tier 3 failed'; end if;
  if public.bid_increment_for(25000, 50) <> 250 then raise exception 'Tier 4 failed'; end if;
  if public.bid_increment_for(100000, 50) <> 1000 then raise exception 'Tier 5 failed'; end if;
  if public.bid_increment_for(500000, 50) <> 5000 then raise exception 'Tier 6 failed'; end if;
end $$;

rollback;
