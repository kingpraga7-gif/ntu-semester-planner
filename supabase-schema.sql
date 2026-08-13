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

alter table public.planner_state replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.planner_state;
exception when duplicate_object then null;
end $$;
