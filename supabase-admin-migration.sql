-- Release 31: owner-only admin overview.
-- Safe to run more than once. Existing planner rows are not deleted or replaced.

begin;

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

drop policy if exists "Admins read account metadata" on public.user_profiles;
create policy "Admins read account metadata" on public.user_profiles
for select to authenticated using (public.is_app_admin());

drop policy if exists "Admins read their role" on public.app_admins;
create policy "Admins read their role" on public.app_admins
for select to authenticated using (user_id=(select auth.uid()));

drop policy if exists "Admins read audit log" on public.admin_audit_log;
create policy "Admins read audit log" on public.admin_audit_log
for select to authenticated using (public.is_app_admin());

revoke all on public.app_admins, public.admin_audit_log from anon;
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
