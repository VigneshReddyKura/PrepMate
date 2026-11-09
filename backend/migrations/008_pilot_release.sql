-- Pilot observability contains identifiers/counts only; no resume text, transcripts or audio.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
create table if not exists public.pilot_config (id boolean primary key default true check(id), tracking_started_at timestamptz not null default now());
insert into public.pilot_config(id) values(true) on conflict do nothing;
create table if not exists public.account_flags (user_id uuid primary key references auth.users(id) on delete cascade, excluded boolean not null default true);
create table if not exists public.pilot_events (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('page_view','interview_completed','communication_completed','answer_retried','task_completed','resume_saved','job_saved')),
 feature text not null, resource_key text not null check(length(resource_key)<=160), occurred_at timestamptz not null default now(),
 unique(user_id,kind,resource_key)
);
create index if not exists pilot_events_time_user on public.pilot_events(occurred_at,user_id);
create table if not exists public.pilot_first_practice(user_id uuid primary key references auth.users(id) on delete cascade, first_at timestamptz not null);
create or replace function public.remember_first_practice() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if new.kind in ('interview_completed','communication_completed') then
  insert into pilot_first_practice(user_id,first_at) values(new.user_id,new.occurred_at) on conflict(user_id) do update set first_at=least(pilot_first_practice.first_at,excluded.first_at);
 end if;
 return new;
end $$;
revoke all on function public.remember_first_practice() from public,anon,authenticated;
drop trigger if exists pilot_first_practice_trigger on public.pilot_events;
create trigger pilot_first_practice_trigger after insert on public.pilot_events for each row execute function public.remember_first_practice();

create table if not exists public.ai_calls (
 id uuid primary key, request_id uuid not null, user_id uuid not null references auth.users(id) on delete cascade,
 feature text not null, model text not null, status text not null default 'reserved' check(status in ('reserved','completed','failed')),
 created_at timestamptz not null default now(), duration_ms integer,
 input_tokens bigint, output_tokens bigint, thought_tokens bigint, cached_tokens bigint,
 estimated_usd numeric, rates jsonb, check(estimated_usd is null or estimated_usd>=0)
);
create index if not exists ai_calls_user_time on public.ai_calls(user_id,created_at);
create index if not exists ai_calls_request on public.ai_calls(request_id);
create table if not exists public.app_requests (
 id uuid primary key, user_id uuid references auth.users(id) on delete cascade, feature text not null,
 status integer not null, duration_ms integer not null check(duration_ms>=0), created_at timestamptz not null default now()
);
create index if not exists app_requests_time on public.app_requests(created_at);
create table if not exists public.user_reports (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 feature text not null, category text not null check(category in ('problem','useful','not_useful','suggestion')),
 message text not null default '' check(length(message)<=2000), status text not null default 'new' check(status in ('new','reviewing','resolved')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists user_reports_user_time on public.user_reports(user_id,created_at);
create table if not exists public.target_jobs (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 200), company text not null default '' check(length(company)<=200),
 description text not null check(length(description) between 30 and 15000), document jsonb not null default '{}', version integer not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists target_jobs_user_time on public.target_jobs(user_id,updated_at desc);
create table if not exists public.security_buckets (key text primary key, hits integer not null, expires_at timestamptz not null);
-- No client can write usage, quota reservations, reports, or jobs directly.
alter table public.pilot_config enable row level security;
revoke all on public.pilot_config from anon,authenticated;
grant select,insert,update,delete on public.pilot_config to service_role;
alter table public.account_flags enable row level security;
revoke all on public.account_flags from anon,authenticated;
grant select,insert,update,delete on public.account_flags to service_role;
alter table public.pilot_first_practice enable row level security;
revoke all on public.pilot_first_practice from anon,authenticated;
grant select,insert,update,delete on public.pilot_first_practice to service_role;
alter table public.pilot_events enable row level security;
revoke all on public.pilot_events from anon,authenticated;
grant select,insert,update,delete on public.pilot_events to service_role;
alter table public.ai_calls enable row level security;
revoke all on public.ai_calls from anon,authenticated;
grant select,insert,update,delete on public.ai_calls to service_role;
alter table public.app_requests enable row level security;
revoke all on public.app_requests from anon,authenticated;
grant select,insert,update,delete on public.app_requests to service_role;
alter table public.user_reports enable row level security;
revoke all on public.user_reports from anon,authenticated;
grant select,insert,update,delete on public.user_reports to service_role;
alter table public.target_jobs enable row level security;
revoke all on public.target_jobs from anon,authenticated;
grant select,insert,update,delete on public.target_jobs to service_role;
alter table public.security_buckets enable row level security;
revoke all on public.security_buckets from anon,authenticated;
grant select,insert,update,delete on public.security_buckets to service_role;
-- Owners may read their submitted reports and saved jobs; telemetry is aggregate-only via backend.
drop policy if exists own_reports_read on public.user_reports;
create policy own_reports_read on public.user_reports for select to authenticated using(auth.uid()=user_id);
grant select on public.user_reports to authenticated;
drop policy if exists own_jobs_read on public.target_jobs;
create policy own_jobs_read on public.target_jobs for select to authenticated using(auth.uid()=user_id);
grant select on public.target_jobs to authenticated;

create or replace function public.pilot_excluded(uid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce((select excluded from account_flags where user_id=uid),false)
 or exists(select 1 from auth.users where id=uid and (
  raw_user_meta_data ?| array['cover_letter_verification','resume_builder_verification','journey_verification','pilot_verification','communication_verification','interview_verification']
  or coalesce(raw_app_meta_data->>'analytics_excluded','false')='true'));
$$;
revoke all on function public.pilot_excluded(uuid) from public,anon,authenticated;
grant execute on function public.pilot_excluded(uuid) to service_role;

create or replace function public.reserve_ai_call(p_id uuid,p_request uuid,p_user uuid,p_feature text,p_model text,p_daily integer,p_global integer,p_per_request integer,p_budget numeric)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare since timestamptz := date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
begin
 -- One short database lock makes caps valid across workers and simultaneous requests.
 perform pg_advisory_xact_lock(hashtext('prepmate-ai-quota'));
 if exists(select 1 from ai_calls where id=p_id and user_id=p_user) then return true; end if;
 if p_daily<1 or p_global<1 or p_per_request<1 then return false; end if;
 if (select count(*) from ai_calls where user_id=p_user and created_at>=since)>=p_daily
 or (select count(*) from ai_calls where created_at>=since)>=p_global
 or (select count(*) from ai_calls where request_id=p_request)>=p_per_request
 or (p_budget>0 and coalesce((select sum(estimated_usd) from ai_calls where created_at>=since),0)>=p_budget)
 then return false; end if;
 insert into ai_calls(id,request_id,user_id,feature,model) values(p_id,p_request,p_user,p_feature,p_model);
 return true;
end $$;
revoke all on function public.reserve_ai_call(uuid,uuid,uuid,text,text,integer,integer,integer,numeric) from public,anon,authenticated;
grant execute on function public.reserve_ai_call(uuid,uuid,uuid,text,text,integer,integer,integer,numeric) to service_role;

create or replace function public.take_security_slot(p_key text,p_limit integer,p_seconds integer) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare allowed boolean;
begin
 if length(p_key)>200 or p_limit<1 or p_seconds<1 or p_seconds>86400 then return false; end if;
 insert into security_buckets(key,hits,expires_at) values(p_key,1,now()+make_interval(secs=>p_seconds))
 on conflict(key) do update set hits=case when security_buckets.expires_at<=now() then 1 else security_buckets.hits+1 end,
 expires_at=case when security_buckets.expires_at<=now() then excluded.expires_at else security_buckets.expires_at end
 returning hits<=p_limit into allowed;
 return allowed;
end $$;
revoke all on function public.take_security_slot(text,integer,integer) from public,anon,authenticated;
grant execute on function public.take_security_slot(text,integer,integer) to service_role;

create or replace function public.pilot_summary(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb; since timestamptz:=now()-make_interval(days=>least(greatest(p_days,1),90));
begin
 with events as(select * from pilot_events where not pilot_excluded(user_id)),
 first_practice as(select user_id,first_at from pilot_first_practice where not pilot_excluded(user_id)),
 cohort as(select * from first_practice where first_at>=since and first_at<=now()-interval '14 days'),
 calls as(select * from ai_calls where created_at>=since and not pilot_excluded(user_id)),
 requests as(select * from app_requests where created_at>=since and user_id is not null and not pilot_excluded(user_id))
 select jsonb_build_object(
 'window_days',least(greatest(p_days,1),90),'tracking_started_at',(select tracking_started_at from pilot_config where id),
 'verified_registrations',(select count(*) from auth.users where email_confirmed_at is not null and not pilot_excluded(id)),
 'historical_interviews',(select count(*) from interview_sessions where feedback is not null and not pilot_excluded(user_id)),
 'historical_speaking_attempts',(select count(*) from communication_attempts where status='completed' and not pilot_excluded(user_id)),
 'weekly_active_users',(select count(distinct user_id) from events where kind<>'page_view' and occurred_at>=now()-interval '7 days'),
 'active_users',(select count(distinct user_id) from events where kind<>'page_view' and occurred_at>=since),
 'first_practice_users',(select count(*) from first_practice where first_at>=since),
 'completed_practice',(select count(*) from events where kind in ('interview_completed','communication_completed') and occurred_at>=since),
 'answer_retries',(select count(*) from events where kind='answer_retried' and occurred_at>=since),
 'retention_eligible',(select count(*) from cohort),
 'retention_returned',(select count(*) from cohort c where exists(select 1 from events e where e.user_id=c.user_id and e.kind in ('interview_completed','communication_completed') and e.occurred_at>=c.first_at+interval '7 days' and e.occurred_at<c.first_at+interval '14 days')),
 'ai_calls',(select count(*) from calls),'ai_failures',(select count(*) from calls where status='failed'),
 'ai_unknown_cost_calls',(select count(*) from calls where estimated_usd is null),
 'known_estimated_usd',(select sum(estimated_usd) from calls),
 'input_tokens',(select sum(input_tokens) from calls),'output_tokens',(select sum(output_tokens+coalesce(thought_tokens,0)) from calls),
 'requests',(select count(*) from requests),'request_failures',(select count(*) from requests where status>=400),
 'p95_ms',(select percentile_cont(.95) within group(order by duration_ms) from requests),
 'feature_usage',coalesce((select jsonb_agg(row_to_json(t)) from(select feature,count(*) actions,count(distinct user_id) users from events where occurred_at>=since and kind<>'page_view' group by feature order by count(*) desc)t),'[]'::jsonb),
 'page_views',coalesce((select jsonb_agg(row_to_json(t)) from(select feature,count(*) views from events where occurred_at>=since and kind='page_view' group by feature)t),'[]'::jsonb),
 'feedback',coalesce((select jsonb_agg(row_to_json(t)) from(select category,count(*) reports from user_reports where created_at>=since and not pilot_excluded(user_id) group by category)t),'[]'::jsonb)
 ) into result;
 return result;
end $$;
revoke all on function public.pilot_summary(integer) from public,anon,authenticated;
grant execute on function public.pilot_summary(integer) to service_role;
notify pgrst,'reload schema';
commit;
