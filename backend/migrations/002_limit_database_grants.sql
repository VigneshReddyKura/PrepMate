-- Remove unused non-row privileges discovered in the policy audit.
-- No rows or tables are deleted. Service-role access and authenticated CRUD remain.
begin;

revoke all privileges on table
  public.profiles, public.resumes, public.roadmaps,
  public.interview_sessions, public.roadmap_task_progress
from anon;

revoke truncate, references, trigger on table
  public.profiles, public.resumes, public.roadmaps,
  public.interview_sessions, public.roadmap_task_progress
from authenticated;

-- Fail atomically if server-side access would be affected.
do $$
declare
  target_table text;
  operation text;
begin
  foreach target_table in array array['profiles', 'resumes', 'roadmaps', 'interview_sessions', 'roadmap_task_progress']
  loop
    foreach operation in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE']
    loop
      if not has_table_privilege('service_role', 'public.' || target_table, operation) then
        raise exception 'Service-role % access missing for %; rolling back.', operation, target_table;
      end if;
      if not has_table_privilege('authenticated', 'public.' || target_table, operation) then
        raise exception 'Authenticated % access missing for %; rolling back.', operation, target_table;
      end if;
    end loop;
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
