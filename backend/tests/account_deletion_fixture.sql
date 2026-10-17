-- Included after migration 003 by build_account_deletion_check.py.
-- Synthetic users exist only in this transaction, with no passwords or emails sent.
create temporary table deletion_checks (check_name text, passed boolean) on commit drop;
create temporary table deletion_users (n integer primary key, id uuid, resume_id uuid, roadmap_id uuid) on commit drop;
create temporary table deletion_baseline (table_name text primary key, fingerprint text) on commit drop;
create temporary table deletion_survivor (table_name text primary key, fingerprint text) on commit drop;

-- Fingerprints stay inside this transaction; no real account contents are returned.
do $$
declare t text; digest text;
begin
  foreach t in array array['auth.users','public.profiles','public.resumes','public.roadmaps',
    'public.interview_sessions','public.roadmap_task_progress'] loop
    execute format('select md5(coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text)::text, %L)) from %s r', '[]', t) into digest;
    insert into deletion_baseline values (t, digest);
  end loop;
end $$;

insert into deletion_users(n,id) values (1,gen_random_uuid()),(2,gen_random_uuid());
insert into auth.users(id, aud, role, email)
select id, 'authenticated', 'authenticated', 'prepmate-deletion-' || id || '@example.com' from deletion_users;
insert into public.profiles(id,full_name) select id,'Synthetic deletion test' from deletion_users;
do $$
declare u record; rid uuid; pid uuid;
begin
  for u in select * from deletion_users loop
    insert into public.resumes(user_id,raw_text,parsed_data)
      values(u.id,'Synthetic fixture','{"name":"Synthetic deletion test"}'::jsonb) returning id into rid;
    insert into public.roadmaps(user_id,resume_id,roadmap_data)
      values(u.id,rid,'{"weeks":[]}'::jsonb) returning id into pid;
    insert into public.interview_sessions(user_id,transcript,completed,score)
      values(u.id,'[]'::jsonb,true,70);
    insert into public.roadmap_task_progress(user_id,roadmap_id,task_key,completed)
      values(u.id,pid,'0:0',true);
    update deletion_users set resume_id=rid,roadmap_id=pid where n=u.n;
  end loop;
end $$;

-- Exercise a malformed cross-owner resume reference too. Deletion must fail
-- atomically, preserving both accounts, rather than cascade into another plan.
do $$
declare blocked boolean := false;
begin
  update public.roadmaps set resume_id=(select resume_id from deletion_users where n=1)
    where id=(select roadmap_id from deletion_users where n=2);
  begin
    delete from auth.users where id=(select id from deletion_users where n=1);
  exception when foreign_key_violation then blocked := true;
  end;
  insert into deletion_checks values ('Cross-owner resume reference blocks deletion atomically',
    blocked and (select count(*)=2 from auth.users where id in(select id from deletion_users)));
  update public.roadmaps set resume_id=(select resume_id from deletion_users where n=2)
    where id=(select roadmap_id from deletion_users where n=2);
end $$;

-- Snapshot the second account before deleting the first.
do $$
declare t text; key text; digest text; survivor uuid;
begin
  select id into survivor from deletion_users where n=2;
  foreach t in array array['profiles','resumes','roadmaps','interview_sessions','roadmap_task_progress'] loop
    key := case when t='profiles' then 'id' else 'user_id' end;
    execute format('select md5(coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text)::text, %L)) from public.%I r where %I=$1', '[]',t,key) into digest using survivor;
    insert into deletion_survivor values(t,digest);
  end loop;
end $$;

-- SQL Editor's postgres role cannot SET ROLE supabase_auth_admin. This checks
-- database cascade semantics; Auth Admin API deletion is checked after approval.
delete from auth.users where id=(select id from deletion_users where n=1);

do $$
declare t text; key text; digest text; removed uuid; survivor uuid; remaining integer;
begin
  select id into removed from deletion_users where n=1;
  select id into survivor from deletion_users where n=2;
  insert into deletion_checks values('Synthetic Auth user removed',not exists(select 1 from auth.users where id=removed));
  foreach t in array array['profiles','resumes','roadmaps','interview_sessions','roadmap_task_progress'] loop
    key := case when t='profiles' then 'id' else 'user_id' end;
    execute format('select count(*) from public.%I where %I=$1',t,key) into remaining using removed;
    insert into deletion_checks values('Deleted account has no remaining '||t,remaining=0);
    execute format('select md5(coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text)::text, %L)) from public.%I r where %I=$1', '[]',t,key) into digest using survivor;
    insert into deletion_checks values('Other account unchanged: '||t,digest=(select fingerprint from deletion_survivor where table_name=t));
  end loop;
end $$;

delete from auth.users where id=(select id from deletion_users where n=2);

-- All original records must match their baseline after both fixtures are gone.
do $$
declare t text; digest text;
begin
  foreach t in array array['auth.users','public.profiles','public.resumes','public.roadmaps',
    'public.interview_sessions','public.roadmap_task_progress'] loop
    execute format('select md5(coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text)::text, %L)) from %s r', '[]',t) into digest;
    insert into deletion_checks values('Original rows unchanged: '||t,digest=(select fingerprint from deletion_baseline where table_name=t));
  end loop;
  if exists(select 1 from deletion_checks where passed is distinct from true) then
    raise exception 'Account deletion verification failed: %', (select string_agg(check_name, ', ') from deletion_checks where passed is distinct from true);
  end if;
end $$;
select jsonb_build_object(
  'passed',count(*) filter(where passed),
  'total',count(*),
  'migration_applied_twice',true,
  'mode','rollback-only; permanent application still pending',
  'checks',jsonb_agg(jsonb_build_object('name',check_name,'passed',passed) order by check_name)
) as verification from deletion_checks;
