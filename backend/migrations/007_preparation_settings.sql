-- Private first-time setup and preparation goals. Existing preparation records are unchanged.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
create table if not exists public.preparation_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null,
  version integer not null default 1 check (version >= 1),
  updated_at timestamptz not null default now()
);
alter table public.preparation_settings enable row level security;
drop policy if exists own_preparation_settings_read on public.preparation_settings;
create policy own_preparation_settings_read on public.preparation_settings for select to authenticated using (auth.uid() = user_id);
revoke all on public.preparation_settings from anon, authenticated;
grant select on public.preparation_settings to authenticated;
grant select, insert, update, delete on public.preparation_settings to service_role;
notify pgrst, 'reload schema';
commit;
