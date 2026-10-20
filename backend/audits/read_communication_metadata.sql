-- Read-only metadata and disposable-account cleanup confirmation; no user rows.
select jsonb_build_object(
  'rls_enabled',(select relrowsecurity from pg_class where oid='public.communication_attempts'::regclass),
  'policies',(select jsonb_agg(jsonb_build_object('name',policyname,'command',cmd,'roles',roles,'using',qual)) from pg_policies where schemaname='public' and tablename='communication_attempts'),
  'grants',(select jsonb_agg(jsonb_build_object('role',grantee,'privilege',privilege_type) order by grantee,privilege_type) from information_schema.role_table_grants where table_schema='public' and table_name='communication_attempts' and grantee in ('anon','authenticated','service_role','PUBLIC')),
  'foreign_keys',(select jsonb_agg(pg_get_constraintdef(oid) order by conname) from pg_constraint where conrelid='public.communication_attempts'::regclass and contype='f'),
  'remaining_test_users',(select count(*) from auth.users where email like 'prepmate-communication-%@example.com')
) as metadata;
