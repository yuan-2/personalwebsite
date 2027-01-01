create table if not exists public.visitor_analytics (
  session_id uuid primary key,
  ip_prefix text,
  accessed_at_utc timestamptz not null default now(),
  accessed_at_sgt text not null,
  last_seen_at_utc timestamptz not null default now(),
  duration_seconds integer not null default 0,
  max_scroll_percent integer not null default 0,
  resume_downloaded boolean not null default false,
  constraint visitor_analytics_ip_prefix_length
    check (ip_prefix is null or char_length(ip_prefix) <= 64),
  constraint visitor_analytics_duration_range
    check (duration_seconds between 0 and 86400),
  constraint visitor_analytics_scroll_range
    check (max_scroll_percent between 0 and 100)
);

alter table public.visitor_analytics enable row level security;
revoke all on public.visitor_analytics from public, anon, authenticated;
grant all on public.visitor_analytics to service_role;

create or replace function public.stamp_visitor_analytics()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.accessed_at_utc := now();
    new.accessed_at_sgt :=
      to_char(now() at time zone 'Asia/Singapore', 'YYYY-MM-DD HH24:MI:SS') || ' SGT';
  end if;

  new.last_seen_at_utc := now();
  return new;
end;
$$;

revoke all on function public.stamp_visitor_analytics() from public, anon, authenticated;
grant execute on function public.stamp_visitor_analytics() to service_role;

drop trigger if exists visitor_analytics_stamp on public.visitor_analytics;
create trigger visitor_analytics_stamp
before insert or update on public.visitor_analytics
for each row execute function public.stamp_visitor_analytics();

create extension if not exists pg_cron with schema extensions;

do $$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
  from cron.job
  where jobname = 'visitor-analytics-retention';

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'visitor-analytics-retention',
    '25 16 * * *',
    $job$delete from public.visitor_analytics
      where accessed_at_utc < now() - interval '90 days'$job$
  );
end;
$$;
