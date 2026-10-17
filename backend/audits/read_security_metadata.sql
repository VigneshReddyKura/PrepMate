-- Read-only audit. Run as a project administrator in the Supabase SQL editor.
-- Contains no customer rows, credentials, or configuration secrets.
select 'timezone' as section, jsonb_build_object('database_session_timezone', current_setting('TimeZone')) as details
union all
select 'tables', coalesce(jsonb_agg(jsonb_build_object(
  'table', c.relname, 'rls_enabled', c.relrowsecurity, 'force_rls', c.relforcerowsecurity
) order by c.relname), '[]'::jsonb)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p')
union all
select 'policies', coalesce(jsonb_agg(jsonb_build_object(
  'table', tablename, 'name', policyname, 'command', cmd, 'roles', roles,
  'using', qual, 'with_check', with_check
) order by tablename, policyname), '[]'::jsonb)
from pg_policies where schemaname = 'public'
union all
select 'grants', coalesce(jsonb_agg(jsonb_build_object(
  'table', table_name, 'role', grantee, 'privilege', privilege_type
) order by table_name, grantee, privilege_type), '[]'::jsonb)
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')
union all
select 'application_roles', coalesce(jsonb_agg(jsonb_build_object(
  'role', rolname, 'superuser', rolsuper, 'bypass_rls', rolbypassrls
) order by rolname), '[]'::jsonb)
from pg_roles where rolname in ('anon', 'authenticated')
union all
select 'public_views', coalesce(jsonb_agg(jsonb_build_object(
  'name', c.relname, 'options', c.reloptions, 'definition', pg_get_viewdef(c.oid, true)
) order by c.relname), '[]'::jsonb)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('v', 'm')
union all
select 'public_functions', coalesce(jsonb_agg(jsonb_build_object(
  'name', p.proname, 'arguments', pg_get_function_identity_arguments(p.oid),
  'security_definer', p.prosecdef, 'settings', p.proconfig,
  'anon_execute', has_function_privilege('anon', p.oid, 'EXECUTE'),
  'authenticated_execute', has_function_privilege('authenticated', p.oid, 'EXECUTE')
) order by p.proname), '[]'::jsonb)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public';
