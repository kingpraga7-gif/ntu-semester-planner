-- Run this once in Supabase SQL Editor before enabling Google sign-in.
-- It changes only the new-account profile trigger. Existing users and planner
-- rows are not modified or deleted.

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
