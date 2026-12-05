-- مزادنا - تشديد أمان المزايدة على مستوى قاعدة البيانات (منع المزايدة بدون استكمال الاسم والموبايل)
-- التشغيل: Supabase Dashboard > SQL Editor > الصق > Run

create or replace function public.place_bid(p_auction_id uuid, p_amount numeric)
returns json
language plpgsql
security definer set search_path = public
as $f3$
declare
  a public.auctions%rowtype;
  prof public.profiles%rowtype;
  new_end timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  select * into prof from public.profiles where id = auth.uid();
  if prof.is_blocked then
    raise exception 'account_blocked';
  end if;

  if not coalesce(prof.is_admin, false) and (coalesce(trim(prof.display_name), '') = '' or coalesce(trim(prof.phone), '') = '') then
    raise exception 'profile_incomplete';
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
