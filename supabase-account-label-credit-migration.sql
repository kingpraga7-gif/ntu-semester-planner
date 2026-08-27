-- Release 35: grant timetable-reader credits by the visible account label, without exposing email addresses.
begin;

drop function if exists public.grant_ai_timetable_credits(text,integer);

create function public.grant_ai_timetable_credits(account_label text,credits_to_add integer)
returns table(granted_to uuid,recipient_label text,bonus_balance integer)
language plpgsql
security definer
set search_path=public
as $$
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
  if normalized_label !~ '^[a-z0-9_]{3,24}$' then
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
$$;

revoke all on function public.grant_ai_timetable_credits(text,integer) from public;
grant execute on function public.grant_ai_timetable_credits(text,integer) to authenticated;
commit;
