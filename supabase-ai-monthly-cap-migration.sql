-- Enforce shared public AI allowance; retain owner testing credits only.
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
