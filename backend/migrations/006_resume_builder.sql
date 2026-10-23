-- Drafts are separate from usable resumes. Only the backend writes either preference or draft.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
create table if not exists public.resume_builders (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  document jsonb not null,
  version integer not null default 0 check (version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists resume_builders_user_updated on public.resume_builders(user_id, updated_at desc);
alter table public.resume_builders enable row level security;
drop policy if exists own_resume_builders_read on public.resume_builders;
create policy own_resume_builders_read on public.resume_builders for select to authenticated using (auth.uid() = user_id);
revoke all on public.resume_builders from anon, authenticated;
grant select on public.resume_builders to authenticated;
grant select, insert, update, delete on public.resume_builders to service_role;

create table if not exists public.resume_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  resume_id uuid not null references public.resumes(id) on delete cascade
);
alter table public.resume_preferences enable row level security;
drop policy if exists own_resume_preferences_read on public.resume_preferences;
create policy own_resume_preferences_read on public.resume_preferences for select to authenticated using (auth.uid() = user_id);
revoke all on public.resume_preferences from anon, authenticated;
grant select on public.resume_preferences to authenticated;
grant select, insert, update, delete on public.resume_preferences to service_role;
notify pgrst, 'reload schema';
commit;
