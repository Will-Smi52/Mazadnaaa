-- مزادنا - ترقية السعر الاحتياطي السري (Reserve Price) وحالة الفوز والدفع
-- التشغيل: Supabase Dashboard > SQL Editor > الصق > Run

-- ١. جدول سري للسعر الاحتياطي (محمي بـ RLS للسوبر أدمن فقط - مستحيل يظهر للزوار)
create table if not exists public.product_reserves (
  product_id uuid primary key references public.products(id) on delete cascade,
  reserve_price numeric check (reserve_price >= 0),
  updated_at timestamptz not null default now()
);

alter table public.product_reserves enable row level security;
grant select, insert, update, delete on public.product_reserves to authenticated;

drop policy if exists "reserves admin only" on public.product_reserves;
create policy "reserves admin only" on public.product_reserves
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ٢. أعمدة نتيجة المزاد وحالة الدفع في جدول المزادات
alter table public.auctions add column if not exists reserve_met boolean;
alter table public.auctions add column if not exists payment_status text default 'none'
  check (payment_status in ('none','pending_payment','paid','reserve_not_met'));

-- ٣. تحديث دالة قفل المزاد للتحقق من السعر الاحتياطي السري وإرجاع بيانات الفائز
drop function if exists public.close_auction(uuid);
create or replace function public.close_auction(p_auction_id uuid)
returns json
language plpgsql
security definer set search_path = public
as $f4$
declare
  a public.auctions%rowtype;
  top_bid record;
  v_reserve numeric;
  v_met boolean;
  v_winner_email text;
  v_winner_name text;
  v_product_title text;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  select * into a from public.auctions where id = p_auction_id for update;
  if not found then raise exception 'auction_not_found'; end if;

  select r.reserve_price into v_reserve
  from public.product_reserves r
  where r.product_id = a.product_id;

  select title into v_product_title from public.products where id = a.product_id;

  select b.bidder_id, b.amount into top_bid
  from public.bids b
  where b.auction_id = p_auction_id
  order by b.amount desc, b.id asc
  limit 1;

  if top_bid.bidder_id is null then
    update public.auctions
    set status = 'closed', winner_id = null, reserve_met = false, payment_status = 'reserve_not_met'
    where id = p_auction_id;
    return json_build_object('auction_id', p_auction_id, 'reserve_met', false, 'has_bids', false, 'product_title', v_product_title);
  end if;

  v_met := (v_reserve is null or v_reserve <= 0 or top_bid.amount >= v_reserve);

  if v_met then
    select p.email, p.display_name into v_winner_email, v_winner_name
    from public.profiles p where p.id = top_bid.bidder_id;

    update public.auctions
    set status = 'closed', winner_id = top_bid.bidder_id, reserve_met = true, payment_status = 'pending_payment'
    where id = p_auction_id;

    return json_build_object(
      'auction_id', p_auction_id,
      'product_title', v_product_title,
      'reserve_met', true,
      'winning_amount', top_bid.amount,
      'winner_id', top_bid.bidder_id,
      'winner_email', v_winner_email,
      'winner_name', v_winner_name
    );
  else
    update public.auctions
    set status = 'closed', winner_id = null, reserve_met = false, payment_status = 'reserve_not_met'
    where id = p_auction_id;

    return json_build_object(
      'auction_id', p_auction_id,
      'product_title', v_product_title,
      'reserve_met', false,
      'highest_bid', top_bid.amount
    );
  end if;
end;
$f4$;
grant execute on function public.close_auction(uuid) to authenticated;
