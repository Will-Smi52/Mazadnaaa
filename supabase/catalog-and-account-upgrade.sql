-- مزادنا - ترقية كود المنتج (يبدأ من 10001) ومعرض 6 صور وعنوان التوصيل
-- التشغيل: Supabase Dashboard > SQL Editor > الصق > Run

-- ١. تسلسل كود المنتج يبدأ من 10001
create sequence if not exists public.product_code_seq start with 10001 increment by 1;

alter table public.products add column if not exists product_code integer default nextval('public.product_code_seq');
alter table public.products add column if not exists images jsonb not null default '[]';

-- تعبئة الأكواد للمنتجات الموجودة بالفعل إن لم يكن لها كود
update public.products
set product_code = nextval('public.product_code_seq')
where product_code is null;

create unique index if not exists products_code_unique_idx
  on public.products (product_code)
  where product_code is not null;

-- ٢. عنوان التوصيل في ملف المستخدم
alter table public.profiles add column if not exists address text;
alter table public.profiles add column if not exists city text;

grant usage, select on sequence public.product_code_seq to authenticated;
