-- Optional database-native cleanup. Install the schedule separately after
-- confirming pg_cron is enabled. Invocation requires the database owner.
begin;
create schema if not exists prepmate_ops;
revoke all on schema prepmate_ops from public, anon, authenticated;
create or replace function prepmate_ops.expire_telemetry()
returns void language plpgsql security invoker
set search_path = pg_catalog
set lock_timeout = '5s'
as $$
declare
  cutoff timestamptz := now() - interval '2160 hours';
begin
  delete from public.pilot_events where occurred_at < cutoff;
  delete from public.ai_calls where created_at < cutoff;
  delete from public.app_requests where created_at < cutoff;
  delete from public.security_buckets where expires_at < now();
end $$;
revoke all on function prepmate_ops.expire_telemetry() from public, anon, authenticated, service_role;
commit;
