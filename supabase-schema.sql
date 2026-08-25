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
