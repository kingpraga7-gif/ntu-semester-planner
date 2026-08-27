-- Release 32: make the premium timetable reader available to every
-- authenticated planner account without exposing a shared access code.
-- Limits use Singapore calendar days and are enforced atomically per account.

begin;

create table if not exists public.ai_timetable_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_day date not null,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_day)
);

create index if not exists ai_timetable_usage_monthly_lookup
on public.ai_timetable_usage(user_id, usage_day);

alter table public.ai_timetable_usage enable row level security;
revoke all on table public.ai_timetable_usage from anon, authenticated;

create or replace function public.consume_ai_timetable_quota()
returns table (
  allowed boolean,
  remaining_today integer,
  remaining_month integer
)
language plpgsql
security definer
set search_path=public
as $$
declare
  caller uuid := auth.uid();
  singapore_day date := timezone('Asia/Singapore',now())::date;
  singapore_month date := date_trunc('month',timezone('Asia/Singapore',now()))::date;
  today_count integer := 0;
  month_count integer := 0;
  daily_limit constant integer := 5;
  monthly_limit constant integer := 40;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  -- Serialise quota checks for one account so parallel uploads cannot bypass
  -- either limit.
  perform pg_advisory_xact_lock(hashtext(caller::text)::bigint);

  select coalesce((
    select request_count
    from public.ai_timetable_usage
    where user_id=caller and usage_day=singapore_day
  ),0) into today_count;

  select coalesce(sum(request_count),0)::integer
  into month_count
  from public.ai_timetable_usage
  where user_id=caller
    and usage_day>=singapore_month
    and usage_day<(singapore_month + interval '1 month')::date;

  if today_count>=daily_limit or month_count>=monthly_limit then
    return query select false,
      greatest(0,daily_limit-today_count),
      greatest(0,monthly_limit-month_count);
    return;
  end if;

  insert into public.ai_timetable_usage(user_id,usage_day,request_count,updated_at)
  values(caller,singapore_day,1,now())
  on conflict(user_id,usage_day) do update
  set request_count=public.ai_timetable_usage.request_count+1,
      updated_at=now();

  return query select true,
    daily_limit-today_count-1,
    monthly_limit-month_count-1;
end;
$$;

revoke all on function public.consume_ai_timetable_quota() from public;
grant execute on function public.consume_ai_timetable_quota() to authenticated;

commit;
