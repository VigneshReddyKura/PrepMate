-- Private cover letter workspaces. Versions and working drafts share one atomic JSON document.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
create table if not exists public.cover_letters (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  resume_id uuid references public.resumes(id) on delete set null,
  document jsonb not null,
  version integer not null default 0 check (version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cover_letters_user_updated on public.cover_letters(user_id, updated_at desc);
alter table public.cover_letters enable row level security;
drop policy if exists own_cover_letters_read on public.cover_letters;
create policy own_cover_letters_read on public.cover_letters for select to authenticated using (auth.uid() = user_id);
revoke all on public.cover_letters from anon, authenticated;
grant select on public.cover_letters to authenticated;
grant select, insert, update, delete on public.cover_letters to service_role;
notify pgrst, 'reload schema';
commit;
