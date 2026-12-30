create table if not exists public.planner_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  device_id text
);

alter table public.planner_state enable row level security;
revoke all on table public.planner_state from anon;
grant select, insert, update, delete on table public.planner_state to authenticated;

drop policy if exists "Users read their own planner" on public.planner_state;
create policy "Users read their own planner" on public.planner_state
for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users create their own planner" on public.planner_state;
create policy "Users create their own planner" on public.planner_state
for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Users update their own planner" on public.planner_state;
create policy "Users update their own planner" on public.planner_state
for update to authenticated using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete their own planner" on public.planner_state;
create policy "Users delete their own planner" on public.planner_state
for delete to authenticated using ((select auth.uid()) = user_id);

alter table public.planner_state replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.planner_state;
exception when duplicate_object then null;
end $$;

-- Academic-platform pilot: operational metadata is stored separately from private
-- planner content so an administrator does not need broad access to planner_state.data.
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text,
  username_normalized text,
  preferred_name text,
  faculty text,
  programme text,
  intake_year integer,
  pathway text,
  consent_version text,
  consented_at timestamptz,
  optional_analytics boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- Safe upgrade for projects that created user_profiles before usernames existed.
alter table public.user_profiles add column if not exists username text;
alter table public.user_profiles add column if not exists username_normalized text;
create unique index if not exists user_profiles_username_unique
on public.user_profiles(username_normalized)
where username_normalized is not null;

do $$ begin
  alter table public.user_profiles add constraint user_profiles_username_format
  check (username_normalized is null or username_normalized ~ '^[a-z0-9_]{3,24}$');
exception when duplicate_object then null;
end $$;

-- Availability reveals only whether a username is free, never an email address.
create or replace function public.username_available(candidate text)
returns boolean language sql stable security definer set search_path=public
as $$
  select lower(trim(candidate)) ~ '^[a-z0-9_]{3,24}$'
    and not exists(
      select 1 from public.user_profiles
      where username_normalized=lower(trim(candidate))
    )
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Create the matching private profile atomically when Supabase creates the login.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path=public
as $$
declare
  chosen_username text := nullif(trim(new.raw_user_meta_data->>'username'),'');
  normalized text := lower(nullif(trim(new.raw_user_meta_data->>'username_normalized'),''));
  username_base text;
begin
  -- Google creates the auth user before the planner can ask for a username.
  -- Give that account a stable, collision-resistant internal username.
  if normalized is null and coalesce(new.raw_app_meta_data->>'provider','') = 'google' then
    username_base := lower(regexp_replace(split_part(coalesce(new.email,'student'),'@',1),'[^a-z0-9_]+','_','g'));
    username_base := trim(both '_' from username_base);
    if length(username_base) < 3 then username_base := 'student'; end if;
    normalized := left(username_base,17) || '_' || left(replace(new.id::text,'-',''),6);
    chosen_username := normalized;
  end if;
  if normalized is null or normalized !~ '^[a-z0-9_]{3,24}$' then
    raise exception 'A valid unique username is required';
  end if;
  insert into public.user_profiles(user_id,username,username_normalized)
  values(new.id,chosen_username,normalized)
  on conflict(user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_create_profile on auth.users;
create trigger on_auth_user_created_create_profile
after insert on auth.users
for each row execute procedure public.handle_new_auth_user();

create or replace function public.protect_profile_username()
returns trigger language plpgsql set search_path=public
as $$
begin
  if old.username_normalized is not null and new.username_normalized is distinct from old.username_normalized then
    raise exception 'Username cannot be changed from the planner';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_username_update on public.user_profiles;
create trigger protect_profile_username_update before update on public.user_profiles
for each row execute procedure public.protect_profile_username();

-- After creating your own account, assign only that trusted account in the SQL editor:
-- insert into public.app_admins(user_id,role) select id,'owner' from auth.users where email='YOUR_EMAIL' on conflict(user_id) do update set role='owner';
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'support' check (role in ('support','data_admin','owner')),
  created_at timestamptz not null default now()
);

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_user_id uuid not null references auth.users(id) on delete restrict,
  action text not null,
  target_user_id uuid references auth.users(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);

alter table public.user_profiles enable row level security;
alter table public.app_admins enable row level security;
alter table public.admin_audit_log enable row level security;

create or replace function public.is_app_admin(check_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.app_admins where user_id=check_user and role='owner') $$;
revoke all on function public.is_app_admin(uuid) from public;
grant execute on function public.is_app_admin(uuid) to authenticated;

drop policy if exists "Users manage their own profile" on public.user_profiles;
create policy "Users manage their own profile" on public.user_profiles
for all to authenticated using ((select auth.uid())=user_id)
with check ((select auth.uid())=user_id);

drop policy if exists "Admins read account metadata" on public.user_profiles;
create policy "Admins read account metadata" on public.user_profiles
for select to authenticated using (public.is_app_admin());

drop policy if exists "Admins read their role" on public.app_admins;
create policy "Admins read their role" on public.app_admins
for select to authenticated using (user_id=(select auth.uid()));

drop policy if exists "Admins read audit log" on public.admin_audit_log;
create policy "Admins read audit log" on public.admin_audit_log
for select to authenticated using (public.is_app_admin());

revoke all on public.user_profiles, public.app_admins, public.admin_audit_log from anon;
grant select,insert,update,delete on public.user_profiles to authenticated;
grant select on public.app_admins, public.admin_audit_log to authenticated;

create or replace function public.record_admin_action(action_name text, action_reason text default null, target_user uuid default null)
returns void language plpgsql security definer set search_path=public
as $$
begin
  if not public.is_app_admin() then raise exception 'Admin access required'; end if;
  insert into public.admin_audit_log(admin_user_id,action,target_user_id,reason)
  values(auth.uid(),left(action_name,120),target_user,left(action_reason,500));
end;
$$;
revoke all on function public.record_admin_action(text,text,uuid) from public;
grant execute on function public.record_admin_action(text,text,uuid) to authenticated;
-- Premium AI reader quota. The API validates the signed-in Supabase session
-- and calls this function before sending timetable photos to OpenAI.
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
-- Release 33 reader-credit upgrade for fresh schema installs.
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

-- Current shared monthly allowance and owner review flow.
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
