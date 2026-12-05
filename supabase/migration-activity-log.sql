-- مزادنا - سجل النشاط (activity log)
-- التشغيل: Supabase Dashboard > SQL Editor > الصق > Run

create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id) on delete set null,
  actor text,
  action text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists activity_log_created_idx on public.activity_log (created_at desc);

alter table public.activity_log enable row level security;

-- أي مستخدم مسجل يقدر يسجل حركته هو بس
drop policy if exists "activity insert own" on public.activity_log;
create policy "activity insert own" on public.activity_log
  for insert to authenticated
  with check (auth.uid() = user_id);

-- القراءة للمالك بس
drop policy if exists "activity read admin" on public.activity_log;
create policy "activity read admin" on public.activity_log
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));
