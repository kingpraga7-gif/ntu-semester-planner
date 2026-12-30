-- Release 33: public premium reader with owner-granted extra credits.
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
alter table public.ai_timetable_usage add column if not exists bonus_count integer not null default 0 check (bonus_count >= 0 and bonus_count <= request_count);

create table if not exists public.ai_timetable_credits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

alter table public.ai_timetable_credits enable row level security;
revoke all on table public.ai_timetable_credits from anon, authenticated;


create index if not exists ai_timetable_usage_monthly_lookup
on public.ai_timetable_usage(user_id, usage_day);

alter table public.ai_timetable_usage enable row level security;
revoke all on table public.ai_timetable_usage from anon, authenticated;

drop function if exists public.consume_ai_timetable_quota();

CREATE OR REPLACE FUNCTION public.consume_ai_timetable_quota()
 RETURNS TABLE(allowed boolean, remaining_today integer, remaining_month integer, bonus_credits integer, used_bonus boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  caller uuid := auth.uid();
  singapore_day date := timezone('Asia/Singapore',now())::date;
  singapore_month date := date_trunc('month',timezone('Asia/Singapore',now()))::date;
  today_count integer := 0;
  month_count integer := 0;
  bonus_balance integer := 0;
  daily_limit constant integer := 2;
  monthly_limit constant integer := 5;
  owner_testing boolean := false;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  -- Only the owner may use additional admin testing credits; other accounts have a hard cap.
  select exists(select 1 from public.app_admins where user_id=caller and role='owner') into owner_testing;

  -- Serialise quota checks for one account so parallel uploads cannot bypass
  -- either limit.
  perform pg_advisory_xact_lock(hashtext(caller::text)::bigint);

  select coalesce((
    select request_count-case when owner_testing then bonus_count else 0 end
    from public.ai_timetable_usage
    where user_id=caller and usage_day=singapore_day
  ),0) into today_count;

  select coalesce(sum(request_count-case when owner_testing then bonus_count else 0 end),0)::integer
  into month_count
  from public.ai_timetable_usage
  where user_id=caller
    and usage_day>=singapore_month
    and usage_day<(singapore_month + interval '1 month')::date;
  if owner_testing then
    select coalesce((select balance from public.ai_timetable_credits where user_id=caller),0)
    into bonus_balance;
  end if;


  if today_count<daily_limit and month_count<monthly_limit then
    insert into public.ai_timetable_usage(user_id,usage_day,request_count,bonus_count,updated_at)
    values(caller,singapore_day,1,0,now())
    on conflict(user_id,usage_day) do update
    set request_count=public.ai_timetable_usage.request_count+1,
        updated_at=now();

    return query select true,
      least(daily_limit-today_count-1,monthly_limit-month_count-1),
      monthly_limit-month_count-1,
      bonus_balance,
      false;
    return;
  end if;

  if bonus_balance>0 then
    update public.ai_timetable_credits
    set balance=balance-1,updated_at=now()
    where user_id=caller
    returning balance into bonus_balance;

    insert into public.ai_timetable_usage(user_id,usage_day,request_count,bonus_count,updated_at)
    values(caller,singapore_day,1,1,now())
    on conflict(user_id,usage_day) do update
    set request_count=public.ai_timetable_usage.request_count+1,
        bonus_count=public.ai_timetable_usage.bonus_count+1,
        updated_at=now();

    return query select true,
      greatest(0,least(daily_limit-today_count,monthly_limit-month_count)),
      greatest(0,monthly_limit-month_count),
      bonus_balance,
      true;
    return;
  end if;

  return query select false,
    greatest(0,least(daily_limit-today_count,monthly_limit-month_count)),
    greatest(0,monthly_limit-month_count),
    0,
    false;
end;
$function$;
revoke all on function public.consume_ai_timetable_quota() from public, anon;
grant execute on function public.consume_ai_timetable_quota() to authenticated;

drop function if exists public.grant_ai_timetable_credits(text,integer);

create function public.grant_ai_timetable_credits(account_label text,credits_to_add integer)
returns table(granted_to uuid,recipient_label text,bonus_balance integer)
language plpgsql
security definer
set search_path=public
as $
declare
  target_id uuid;
  normalized_label text;
  resolved_label text;
  balance_after integer;
begin
  if not public.is_app_admin() then
    raise exception 'Owner access required';
  end if;
  if credits_to_add is null or credits_to_add<1 or credits_to_add>100 then
    raise exception 'Credits must be between 1 and 100';
  end if;

  normalized_label := lower(regexp_replace(trim(coalesce(account_label,'')),'^@+',''));
  if normalized_label !~ '^[a-z0-9_]{3,24}

commit;
 then
    raise exception 'Invalid planner account label';
  end if;

  select user_id,'@'||username
  into target_id,resolved_label
  from public.user_profiles
  where username_normalized=normalized_label
  limit 1;

  if target_id is null then
    raise exception 'Planner account label not found';
  end if;

  perform pg_advisory_xact_lock(hashtext(target_id::text)::bigint);
  insert into public.ai_timetable_credits(user_id,balance,updated_at)
  values(target_id,credits_to_add,now())
  on conflict(user_id) do update
  set balance=public.ai_timetable_credits.balance+excluded.balance,updated_at=now()
  returning balance into balance_after;

  insert into public.admin_audit_log(admin_user_id,action,target_user_id,reason)
  values(auth.uid(),'ai_credits_granted',target_id,credits_to_add::text||' extra timetable scans for '||resolved_label);

  return query select target_id,resolved_label,balance_after;
end;
$;

revoke all on function public.grant_ai_timetable_credits(text,integer) from public;
grant execute on function public.grant_ai_timetable_credits(text,integer) to authenticated;

commit;
