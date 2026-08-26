-- Release 31: owner-only admin overview.
-- Safe to run more than once. Existing planner rows are not deleted or replaced.

begin;

-- Legacy planner databases may only have planner_state. Create the private
-- account profile structure before adding admin access.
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

alter table public.user_profiles add column if not exists username text;
alter table public.user_profiles add column if not exists username_normalized text;
alter table public.user_profiles add column if not exists preferred_name text;
alter table public.user_profiles add column if not exists faculty text;
alter table public.user_profiles add column if not exists programme text;
alter table public.user_profiles add column if not exists intake_year integer;
alter table public.user_profiles add column if not exists pathway text;
alter table public.user_profiles add column if not exists consent_version text;
alter table public.user_profiles add column if not exists consented_at timestamptz;
alter table public.user_profiles add column if not exists optional_analytics boolean not null default false;
alter table public.user_profiles add column if not exists created_at timestamptz not null default now();
alter table public.user_profiles add column if not exists last_seen_at timestamptz not null default now();

create unique index if not exists user_profiles_username_unique
on public.user_profiles(username_normalized)
where username_normalized is not null;

do $$ begin
  alter table public.user_profiles add constraint user_profiles_username_format
  check (username_normalized is null or username_normalized ~ '^[a-z0-9_]{3,24}$');
exception when duplicate_object then null;
end $$;

-- Accounts created before this upgrade did not receive a profile. Backfill a
-- stable internal username without exposing or changing the login email.
with account_names as (
  select
    id,
    case
      when length(trim(both '_' from lower(regexp_replace(
        split_part(coalesce(email,'student'),'@',1),
        '[^a-z0-9_]+','_','g'
      )))) < 3 then 'student'
      else trim(both '_' from lower(regexp_replace(
        split_part(coalesce(email,'student'),'@',1),
        '[^a-z0-9_]+','_','g'
      )))
    end as username_base
  from auth.users
), generated_names as (
  select
    id,
    left(username_base,17) || '_' || left(replace(id::text,'-',''),6) as username
  from account_names
)
insert into public.user_profiles(user_id,username,username_normalized)
select id,username,username from generated_names
on conflict(user_id) do update set
  username=coalesce(user_profiles.username,excluded.username),
  username_normalized=coalesce(user_profiles.username_normalized,excluded.username_normalized);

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
-- Ensure every future email/password or Google account gets its own profile.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path=public
as $$
declare
  chosen_username text := nullif(trim(new.raw_user_meta_data->>'username'),'');
  normalized text := lower(nullif(trim(new.raw_user_meta_data->>'username_normalized'),''));
  username_base text;
begin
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
as $$
  select exists(
    select 1 from public.app_admins
    where user_id=check_user and role='owner'
  )
$$;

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

create or replace function public.record_admin_action(
  action_name text,
  action_reason text default null,
  target_user uuid default null
)
returns void language plpgsql security definer set search_path=public
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Admin access required';
  end if;
  insert into public.admin_audit_log(admin_user_id,action,target_user_id,reason)
  values(auth.uid(),left(action_name,120),target_user,left(action_reason,500));
end;
$$;

revoke all on function public.record_admin_action(text,text,uuid) from public;
grant execute on function public.record_admin_action(text,text,uuid) to authenticated;

commit;

-- Run this separately after replacing the email placeholder:
-- insert into public.app_admins(user_id,role)
-- select id,'owner' from auth.users where lower(email)=lower('YOUR_GOOGLE_EMAIL')
-- on conflict(user_id) do update set role='owner';
