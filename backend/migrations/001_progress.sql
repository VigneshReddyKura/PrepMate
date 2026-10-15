-- Run once in the Supabase SQL editor before deploying this release.
begin;
alter table public.roadmaps add column if not exists created_at timestamptz not null default now();
alter table public.interview_sessions add column if not exists created_at timestamptz not null default now();
alter table public.interview_sessions add column if not exists completed boolean not null default false;
alter table public.interview_sessions add column if not exists version integer not null default 0;
update public.interview_sessions set completed = true where feedback is not null;

create table if not exists public.roadmap_task_progress (
    roadmap_id uuid not null references public.roadmaps(id) on delete cascade,
    task_key text not null check (task_key ~ '^[0-9]+:[0-9]+$'),
    user_id uuid not null references auth.users(id) on delete cascade,
    completed boolean not null default false,
    updated_at timestamptz not null default now(),
    primary key (roadmap_id, task_key)
);
alter table public.roadmap_task_progress enable row level security;
drop policy if exists own_task_progress on public.roadmap_task_progress;
create policy own_task_progress on public.roadmap_task_progress
for all to authenticated
using (user_id = auth.uid() and exists (
    select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid()
))
with check (user_id = auth.uid() and exists (
    select 1 from public.roadmaps r where r.id = roadmap_id and r.user_id = auth.uid()
));
revoke all on public.roadmap_task_progress from anon;
grant select, insert, update, delete on public.roadmap_task_progress to authenticated;
create index if not exists roadmap_task_progress_user on public.roadmap_task_progress(user_id);
create index if not exists roadmaps_user_created on public.roadmaps(user_id, created_at desc);
create index if not exists interviews_user_created on public.interview_sessions(user_id, created_at desc);
commit;
