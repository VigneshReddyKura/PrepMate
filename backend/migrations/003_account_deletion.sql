-- Account deletion removes owned application records through the profile.
-- Applying this migration deletes no rows. A later Auth user deletion does.
-- The resume -> roadmap reference deliberately remains NO ACTION: a malformed
-- cross-owner reference must block deletion rather than delete another plan.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Fail closed if the expected ownership relationships have changed.
do $$
declare
  target record;
begin
  for target in select * from (values
    ('profiles', 'profiles_id_fkey', 'id', 'auth.users'),
    ('resumes', 'resumes_user_id_fkey', 'user_id', 'public.profiles'),
    ('roadmaps', 'roadmaps_user_id_fkey', 'user_id', 'public.profiles'),
    ('interview_sessions', 'interview_sessions_user_id_fkey', 'user_id', 'public.profiles')
  ) as expected(table_name, constraint_name, column_name, parent_table)
  loop
    if not exists (
      select 1 from pg_constraint c
      join pg_attribute child on child.attrelid = c.conrelid and c.conkey = array[child.attnum]
      join pg_attribute parent on parent.attrelid = c.confrelid and c.confkey = array[parent.attnum]
      where c.conrelid = ('public.' || target.table_name)::regclass
        and c.conname = target.constraint_name and c.contype = 'f'
        and child.attname = target.column_name and parent.attname = 'id'
        and c.confrelid = target.parent_table::regclass
        and c.confdeltype in ('a', 'c') and c.convalidated
    ) then
      raise exception 'Unexpected ownership constraint %.%; rolling back.', target.table_name, target.constraint_name;
    end if;
  end loop;
end $$;

alter table public.profiles
  drop constraint profiles_id_fkey,
  add constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade;
alter table public.resumes
  drop constraint resumes_user_id_fkey,
  add constraint resumes_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.roadmaps
  drop constraint roadmaps_user_id_fkey,
  add constraint roadmaps_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.interview_sessions
  drop constraint interview_sessions_user_id_fkey,
  add constraint interview_sessions_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade;

-- Existing roadmap_task_progress foreign keys already cascade from user/plan.
-- No changes to RLS, table grants, Auth settings, or the service role.
notify pgrst, 'reload schema';
commit;
