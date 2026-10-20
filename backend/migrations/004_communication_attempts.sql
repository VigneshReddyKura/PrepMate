-- Saved feedback only. Audio is never persisted in this table or Storage.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
create table if not exists public.communication_attempts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  previous_attempt_id uuid references public.communication_attempts(id) on delete set null,
  topic text not null check (length(btrim(topic)) between 1 and 500),
  category text not null check (category in ('everyday','interview','custom')),
  target_duration integer not null check (target_duration in (60,90,120)),
  preparation_seconds integer not null check (preparation_seconds in (0,15)),
  rubric_version text not null,
  audio_hash text not null,
  status text not null check (status in ('processing','completed','failed')),
  assessment jsonb,
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((status='completed' and assessment is not null and completed_at is not null)
    or (status<>'completed' and assessment is null))
);
create index if not exists communication_user_created on public.communication_attempts(user_id,created_at desc);
create unique index if not exists communication_one_processing on public.communication_attempts(user_id) where status='processing';
alter table public.communication_attempts enable row level security;
drop policy if exists own_communication_read on public.communication_attempts;
create policy own_communication_read on public.communication_attempts for select to authenticated using (auth.uid()=user_id);
-- Clients cannot forge scores or write another user's attempt references.
revoke all on public.communication_attempts from anon, authenticated;
grant select on public.communication_attempts to authenticated;
grant select,insert,update,delete on public.communication_attempts to service_role;
notify pgrst,'reload schema';
commit;
