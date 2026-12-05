-- Mazadna Development & Test Seed (replaces legacy DemoDB per ADR-001)
insert into public.categories (slug, name_ar, name_en, icon, sort_order) values
  ('watches', 'ساعات', 'Watches', 'watch', 1),
  ('cars', 'سيارات', 'Cars', 'car', 2),
  ('phones', 'موبايلات', 'Phones', 'smartphone', 3),
  ('electronics', 'إلكترونيات', 'Electronics', 'laptop', 4),
  ('antiques', 'تحف ومقتنيات', 'Antiques', 'gem', 5)
on conflict (slug) do nothing;

insert into public.products (product_code, slug, category, title, description, condition, brand, governorate, city, image_url, estimate_min, estimate_max) values
  (10001, 'classic-silver-watch-10001', 'ساعات', 'ساعة يد كلاسيك فضي', 'ساعة يد رجالية كلاسيكية بسوار معدني فضي، حالة ممتازة.', 'used', 'Seiko', 'القاهرة', 'مدينة نصر', '/assets/img/product-watch.jpg', 2000, 4000),
  (10002, 'classic-car-1970-10002', 'سيارات', 'سيارة كلاسيك موديل ١٩٧٠', 'سيارة كلاسيكية بحالة نادرة، فضي اللون.', 'used', 'Mercedes', 'الجيزة', 'الشيخ زايد', '/assets/img/product-car.jpg', 900000, 1400000),
  (10003, 'flagship-phone-10003', 'موبايلات', 'موبايل فلاجشيب جديد', 'أحدث موبايل فئة رائدة، لم يُستخدم، بضمان الوكيل.', 'new', 'Samsung', 'القاهرة', 'الشروق', '/assets/img/product-phone.jpg', 25000, 40000)
on conflict (product_code) do nothing;

insert into public.auctions (product_id, start_price, min_increment, buy_now_price, starts_at, ends_at, status)
select id, 1500, 50, 4500, now() - interval '1 hour', now() + interval '45 minutes', 'open'
from public.products where product_code = 10001
on conflict do nothing;

insert into public.auctions (product_id, start_price, min_increment, starts_at, ends_at, status)
select id, 850000, 5000, now() - interval '1 hour', now() + interval '4 hours', 'open'
from public.products where product_code = 10002
on conflict do nothing;

insert into public.auctions (product_id, start_price, min_increment, starts_at, ends_at, status)
select id, 22000, 250, now() + interval '12 hours', now() + interval '36 hours', 'open'
from public.products where product_code = 10003
on conflict do nothing;
