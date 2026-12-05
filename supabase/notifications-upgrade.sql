-- مزادنا - مركز الإشعارات اللحظي (تجاوز المزايدة، الفوز، الخسارة، الدفع، الشحن)
-- التشغيل: Supabase Dashboard > SQL Editor > الصق > Run

create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null default '',
  link text not null default 'index.html',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on public.notifications (user_id, is_read, id desc);
alter table public.notifications enable row level security;
grant select, update, delete on public.notifications to authenticated;

drop policy if exists "notifications read own" on public.notifications;
create policy "notifications read own" on public.notifications
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "notifications update own" on public.notifications;
create policy "notifications update own" on public.notifications
  for update to authenticated using (auth.uid() = user_id);

do $d3$
begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null;
end $d3$;

-- ١. إشعار تلقائي عند تجاوز المزايدة (Outbid) + إشعار السوبر أدمن
create or replace function public.notify_on_bid()
returns trigger language plpgsql security definer set search_path = public as $nf1$
declare
  v_title text;
  prev_bidder uuid;
  v_admin uuid;
begin
  select p.title into v_title from public.auctions a join public.products p on p.id = a.product_id where a.id = new.auction_id;

  -- إشعار المزايد السابق الذي تم تجاوزه
  select b.bidder_id into prev_bidder
  from public.bids b
  where b.auction_id = new.auction_id and b.id < new.id and b.bidder_id <> new.bidder_id
  order by b.id desc limit 1;

  if prev_bidder is not null then
    insert into public.notifications (user_id, type, title, body, link)
    values (prev_bidder, 'outbid', 'تم تجاوز مزايدتك!', 'وصل السعر على ' || coalesce(v_title, 'المزاد') || ' إلى ' || new.amount || ' ج.م', 'auction.html?id=' || new.auction_id);
  end if;

  -- إشعار السوبر أدمن
  for v_admin in select id from public.profiles where is_admin = true and id <> new.bidder_id loop
    insert into public.notifications (user_id, type, title, body, link)
    values (v_admin, 'bid', 'مزايدة جديدة', coalesce(v_title, 'مزاد') || ': ' || new.amount || ' ج.م', 'auction.html?id=' || new.auction_id);
  end loop;

  return new;
end;
$nf1$;

drop trigger if exists trg_notify_on_bid on public.bids;
create trigger trg_notify_on_bid after insert on public.bids for each row execute function public.notify_on_bid();

-- ٢. إشعار تلقائي عند الفوز / الخسارة / الدفع / الشحن / التسليم
create or replace function public.notify_on_auction_update()
returns trigger language plpgsql security definer set search_path = public as $nf2$
declare
  v_title text;
  v_bidder uuid;
  v_admin uuid;
begin
  select title into v_title from public.products where id = new.product_id;

  -- عند إغلاق المزاد
  if old.status = 'open' and new.status = 'closed' then
    if new.winner_id is not null then
      insert into public.notifications (user_id, type, title, body, link)
      values (new.winner_id, 'won', 'مبروك! فزت بالمزاد', 'فزت بـ ' || coalesce(v_title, 'المنتج') || ' — اضغط لإتمام الدفع', 'auction.html?id=' || new.id || '&pay=1');
      for v_admin in select id from public.profiles where is_admin = true loop
        insert into public.notifications (user_id, type, title, body, link)
        values (v_admin, 'admin_won', 'فائز جديد بمزاد', coalesce(v_title, 'منتج') || ' بمبلغ ' || coalesce(new.current_price, new.start_price) || ' ج.م', 'orders.html');
      end loop;
    end if;

    -- إشعار الخاسرين الذين زايدوا
    for v_bidder in select distinct bidder_id from public.bids where auction_id = new.id and (new.winner_id is null or bidder_id <> new.winner_id) loop
      insert into public.notifications (user_id, type, title, body, link)
      values (v_bidder, 'lost', 'انتهى المزاد', 'انتهى مزاد ' || coalesce(v_title, 'المنتج') || (case when new.winner_id is null then ' ولم يصل للحد الأدنى' else ' وتمت الترسية' end), 'auction.html?id=' || new.id);
    end loop;
  end if;

  -- عند تأكيد الدفع
  if coalesce(old.payment_status, '') <> 'paid' and new.payment_status = 'paid' and new.winner_id is not null then
    insert into public.notifications (user_id, type, title, body, link)
    values (new.winner_id, 'paid', 'تم تأكيد الدفع', 'طلبك لـ ' || coalesce(v_title, 'المنتج') || ' جاري تجهيزه للشحن', 'account.html#orders');
    for v_admin in select id from public.profiles where is_admin = true loop
      insert into public.notifications (user_id, type, title, body, link)
      values (v_admin, 'admin_paid', 'دفعة جديدة — جاهز للشحن', coalesce(v_title, 'طلب') || ' جاهز للشحن الآن', 'orders.html');
    end loop;
  end if;

  -- عند تحديث حالة الشحن
  if coalesce(old.shipping_status, '') <> coalesce(new.shipping_status, '') and new.winner_id is not null then
    if new.shipping_status = 'shipped' then
      insert into public.notifications (user_id, type, title, body, link)
      values (new.winner_id, 'shipped', 'تم شحن طلبك!', coalesce(v_title, 'طلبك') || ' في الطريق إليك' || (case when new.tracking_number is not null then ' — تتبع: ' || new.tracking_number else '' end), 'account.html#orders');
    elsif new.shipping_status = 'delivered' then
      insert into public.notifications (user_id, type, title, body, link)
      values (new.winner_id, 'delivered', 'تم تسليم طلبك', 'نتمنى لك تجربة رائعة مع ' || coalesce(v_title, 'منتجك'), 'account.html#orders');
    end if;
  end if;

  return new;
end;
$nf2$;

drop trigger if exists trg_notify_on_auction_update on public.auctions;
create trigger trg_notify_on_auction_update after update on public.auctions for each row execute function public.notify_on_auction_update();
