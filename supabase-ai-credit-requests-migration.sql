-- Shared five monthly AI scans. No daily cap; owner-approved extras use a separate balance.
create or replace function public.consume_ai_timetable_quota()
returns table(allowed boolean, remaining_today integer, remaining_month integer, bonus_credits integer, used_bonus boolean)
language plpgsql security definer set search_path=''
as $$
declare
  caller uuid := auth.uid();
  singapore_day date := timezone('Asia/Singapore',now())::date;
  singapore_month date := date_trunc('month',timezone('Asia/Singapore',now()))::date;
  month_count integer := 0;
  bonus_balance integer := 0;
  monthly_limit constant integer := 5;
  remaining integer := 0;
  using_bonus boolean := false;
begin
  if caller is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtext(caller::text)::bigint);
  select coalesce(sum(request_count-bonus_count),0)::integer into month_count
    from public.ai_timetable_usage where user_id=caller and usage_day>=singapore_month
    and usage_day<(singapore_month+interval '1 month')::date;
  select coalesce((select balance from public.ai_timetable_credits where user_id=caller),0) into bonus_balance;
  remaining := greatest(0,monthly_limit-month_count);
  if remaining=0 and bonus_balance=0 then return query select false,0,0,0,false; return; end if;
  if remaining=0 then
    update public.ai_timetable_credits set balance=balance-1, updated_at=now() where user_id=caller returning balance into bonus_balance;
    using_bonus := true;
  else
    remaining := remaining-1;
  end if;
  insert into public.ai_timetable_usage(user_id,usage_day,request_count,bonus_count,updated_at)
    values(caller,singapore_day,1,case when using_bonus then 1 else 0 end,now())
    on conflict(user_id,usage_day) do update set
      request_count=public.ai_timetable_usage.request_count+1,
      bonus_count=public.ai_timetable_usage.bonus_count+excluded.bonus_count,updated_at=now();
  -- The first numeric field is a compatibility alias for older cached clients, not a daily cap.
  return query select true,remaining,remaining,bonus_balance,using_bonus;
end;
$$;
revoke all on function public.consume_ai_timetable_quota() from public,anon;
grant execute on function public.consume_ai_timetable_quota() to authenticated;

create table if not exists public.ai_credit_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  requested_credits integer not null check(requested_credits between 1 and 10),
  reason text not null default '' check(length(reason)<=300),
  status text not null default 'pending' check(status in ('pending','approved','declined')),
  approved_credits integer not null default 0 check(approved_credits between 0 and requested_credits),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check((status='pending' and approved_credits=0 and decided_at is null) or
        (status='approved' and approved_credits>0 and decided_at is not null) or
        (status='declined' and approved_credits=0 and decided_at is not null))
);
create unique index if not exists ai_credit_requests_one_pending on public.ai_credit_requests(user_id) where status='pending';
create index if not exists ai_credit_requests_user_created on public.ai_credit_requests(user_id,created_at desc);
alter table public.ai_credit_requests enable row level security;
revoke all on table public.ai_credit_requests from public,anon,authenticated;
grant select on table public.ai_credit_requests to authenticated;
drop policy if exists "Read own scan requests or owner queue" on public.ai_credit_requests;
create policy "Read own scan requests or owner queue" on public.ai_credit_requests for select to authenticated
  using (user_id=(select auth.uid()) or (select public.is_app_admin()));

create or replace function public.get_ai_scan_allowance()
returns table(remaining_month integer,bonus_credits integer)
language plpgsql stable security definer set search_path=''
as $$
declare
  caller uuid := auth.uid();
  singapore_month date := date_trunc('month',timezone('Asia/Singapore',now()))::date;
begin
  if caller is null then raise exception 'Authentication required' using errcode='42501'; end if;
  return query select greatest(0,5-coalesce((select sum(u.request_count-u.bonus_count)::integer from public.ai_timetable_usage u
    where u.user_id=caller and u.usage_day>=singapore_month and u.usage_day<(singapore_month+interval '1 month')::date),0)),
    coalesce((select c.balance from public.ai_timetable_credits c where c.user_id=caller),0);
end;
$$;
revoke all on function public.get_ai_scan_allowance() from public,anon;
grant execute on function public.get_ai_scan_allowance() to authenticated;

create or replace function public.request_ai_scan_credits(credits_requested integer,request_reason text default '')
returns bigint language plpgsql security definer set search_path=''
as $$
declare caller uuid := auth.uid(); request_id bigint;
begin
  if caller is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if credits_requested is null or credits_requested not between 1 and 10 or length(coalesce(request_reason,''))>300 then
    raise exception 'Request 1–10 extra scans and use at most 300 characters.' using errcode='22023';
  end if;
  insert into public.ai_credit_requests(user_id,requested_credits,reason)
    values(caller,credits_requested,trim(coalesce(request_reason,''))) returning id into request_id;
  return request_id;
exception when unique_violation then
  raise exception 'You already have a pending request.' using errcode='23505';
end;
$$;
revoke all on function public.request_ai_scan_credits(integer,text) from public,anon;
grant execute on function public.request_ai_scan_credits(integer,text) to authenticated;

create or replace function public.review_ai_credit_request(request_id bigint,approve boolean)
returns void language plpgsql security definer set search_path=''
as $$
declare
  caller uuid := auth.uid();
  req public.ai_credit_requests%rowtype;
begin
  if caller is null or not public.is_app_admin() then raise exception 'Owner access required' using errcode='42501'; end if;
  if approve is null then raise exception 'Choose approve or decline.' using errcode='22023'; end if;
  select * into req from public.ai_credit_requests where id=request_id for update;
  if not found or req.status<>'pending' then raise exception 'Request is no longer pending.' using errcode='22023'; end if;
  if approve then
    perform pg_advisory_xact_lock(hashtext(req.user_id::text)::bigint);
    insert into public.ai_timetable_credits(user_id,balance,updated_at) values(req.user_id,req.requested_credits,now())
      on conflict(user_id) do update set balance=public.ai_timetable_credits.balance+excluded.balance,updated_at=now();
  end if;
  update public.ai_credit_requests set status=case when approve then 'approved' else 'declined' end,
    approved_credits=case when approve then req.requested_credits else 0 end,decided_at=now() where id=req.id;
  insert into public.admin_audit_log(admin_user_id,action,target_user_id,reason)
    values(caller,case when approve then 'ai_credit_request_approved' else 'ai_credit_request_declined' end,
      req.user_id,case when approve then req.requested_credits::text||' extra scans approved' else 'Extra scans declined' end);
end;
$$;
revoke all on function public.review_ai_credit_request(bigint,boolean) from public,anon;
grant execute on function public.review_ai_credit_request(bigint,boolean) to authenticated;
