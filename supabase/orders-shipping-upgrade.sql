-- مزادنا - ترقية الطلبات والشحن والدفع وإدارة العملاء
-- التشغيل: Supabase Dashboard > SQL Editor > الصق > Run

-- ١. حقول الشحن والتتبع في جدول المزادات
alter table public.auctions add column if not exists shipping_status text default 'pending_payment'
  check (shipping_status in ('pending_payment','preparing','shipped','delivered','cancelled'));
alter table public.auctions add column if not exists shipping_carrier text;
alter table public.auctions add column if not exists tracking_number text;
alter table public.auctions add column if not exists shipping_notes text;
alter table public.auctions add column if not exists payment_method text;
alter table public.auctions add column if not exists paid_at timestamptz;
alter table public.auctions add column if not exists shipped_at timestamptz;
alter table public.auctions add column if not exists delivered_at timestamptz;

-- ٢. دالة تأكيد الدفع من الفائز وتحويل الطلب تلقائياً للشحن (التجهيز)
drop function if exists public.confirm_order_payment(uuid, text, text, text);
create or replace function public.confirm_order_payment(
  p_auction_id uuid,
  p_payment_method text,
  p_city text default null,
  p_address text default null
)
returns json
language plpgsql
security definer set search_path = public
as $f5$
declare
  a public.auctions%rowtype;
  prof public.profiles%rowtype;
  v_title text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;

  select * into a from public.auctions where id = p_auction_id for update;
  if not found then raise exception 'auction_not_found'; end if;
  if a.winner_id <> auth.uid() and not public.is_admin() then
    raise exception 'not_winner';
  end if;

  if coalesce(trim(p_city), '') <> '' or coalesce(trim(p_address), '') <> '' then
    update public.profiles
    set city = coalesce(nullif(trim(p_city), ''), city),
        address = coalesce(nullif(trim(p_address), ''), address)
    where id = a.winner_id;
  end if;

  select * into prof from public.profiles where id = a.winner_id;
  select title into v_title from public.products where id = a.product_id;

  update public.auctions
  set payment_status = 'paid',
      payment_method = coalesce(nullif(trim(p_payment_method), ''), 'card'),
      shipping_status = 'preparing',
      paid_at = now()
  where id = p_auction_id;

  return json_build_object(
    'event', 'payment_confirmed',
    'auction_id', p_auction_id,
    'product_title', v_title,
    'winning_amount', coalesce(a.current_price, a.start_price),
    'payment_method', p_payment_method,
    'winner_name', prof.display_name,
    'winner_email', prof.email,
    'winner_phone', prof.phone,
    'city', prof.city,
    'address', prof.address
  );
end;
$f5$;
grant execute on function public.confirm_order_payment(uuid, text, text, text) to authenticated;

-- ٣. السماح للسوبر أدمن بإضافة وحذف العملاء من جدول profiles
drop policy if exists "profiles admin insert" on public.profiles;
create policy "profiles admin insert" on public.profiles
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "profiles admin delete" on public.profiles;
create policy "profiles admin delete" on public.profiles
  for delete to authenticated
  using (public.is_admin() and id <> auth.uid());

-- ٤. دالة إغلاق المزاد المنتهي وقته تلقائياً وتحديد الفائز (متاحة عند انتهاء الوقت)
drop function if exists public.finalize_expired_auction(uuid);
create or replace function public.finalize_expired_auction(p_auction_id uuid)
returns json
language plpgsql
security definer set search_path = public
as $f6$
declare
  a public.auctions%rowtype;
  top_bid record;
  v_reserve numeric;
  v_met boolean;
begin
  select * into a from public.auctions where id = p_auction_id for update;
  if not found then return json_build_object('ok', false); end if;
  if a.status <> 'open' or now() <= a.ends_at then
    return json_build_object('ok', true, 'already_finalized', a.status <> 'open');
  end if;

  select r.reserve_price into v_reserve from public.product_reserves r where r.product_id = a.product_id;
  select b.bidder_id, b.amount into top_bid
  from public.bids b where b.auction_id = p_auction_id
  order by b.amount desc, b.id asc limit 1;

  v_met := (top_bid.bidder_id is not null) and (v_reserve is null or v_reserve <= 0 or top_bid.amount >= v_reserve);

  update public.auctions
  set status = 'closed',
      winner_id = case when v_met then top_bid.bidder_id else null end,
      reserve_met = v_met,
      payment_status = case when v_met then 'pending_payment' else 'reserve_not_met' end
  where id = p_auction_id;

  return json_build_object('ok', true, 'reserve_met', v_met, 'winner_id', case when v_met then top_bid.bidder_id else null end);
end;
$f6$;
grant execute on function public.finalize_expired_auction(uuid) to anon, authenticated;
