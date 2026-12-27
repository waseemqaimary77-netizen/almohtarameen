-- كل الوصول يمر عبر دالة api. لا توجد سياسات RLS، فالمتصفح لا يقرأ أي جدول مباشرة.
create table public.app_state (id int primary key check (id = 1), version bigint not null default 0, data jsonb not null);
create table public.presence (member_id text primary key, last_seen timestamptz not null default now());
create table public.app_config (key text primary key, value text not null);
alter table public.app_state enable row level security;
alter table public.presence enable row level security;
alter table public.app_config enable row level security;
revoke all on public.app_state, public.presence, public.app_config from anon, authenticated;
grant select, insert, update, delete on public.app_state, public.presence, public.app_config to service_role;
