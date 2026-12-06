-- Nov 29, 2026: fix "Database error saving new user".
-- Root cause (postgres log, SQLSTATE 23502): handle_new_user() computed
--   show_in_community = seg in ('incoming','current') and ...
-- When sign-up metadata has no "segment" (the current app sends caravan_profile / caravan_new, not segment),
-- seg is NULL, so the expression is NULL and public.profiles.show_in_community is NOT NULL -> the insert fails and
-- Supabase rolls back the whole auth.users insert.
-- Fix: never produce NULL there, and never let a profile hiccup block account creation. Idempotent; existing rows untouched.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  uid integer := case when (m->>'school_unitid') ~ '^[0-9]+$' then (m->>'school_unitid')::integer end;
  seg text := case when m->>'segment' in ('prospective', 'incoming', 'current', 'advisor') then m->>'segment' end;
begin
  begin
    insert into public.profiles (id, segment, first_name, last_name, country, school, school_unitid, degree, grad_year, major, field, show_in_community)
    values (
      new.id, seg,
      left(m->>'first_name', 100), left(m->>'last_name', 100), left(m->>'country', 100), left(m->>'school', 200),
      (select s.unitid from public.schools s where s.unitid = uid),
      left(m->>'degree', 50), left(m->>'grad_year', 10), left(m->>'major', 200), left(m->>'field', 200),
      coalesce(seg in ('incoming', 'current'), false) and coalesce(m->>'show_in_community', 'true') <> 'false'
    )
    on conflict (id) do nothing;
  exception when others then
    -- a profile problem must never stop someone signing up; the app fills the profile in later
    raise warning 'handle_new_user: profile not created for % (%: %)', new.id, sqlstate, sqlerrm;
  end;
  return new;
end $$;

-- the trigger itself is unchanged; recreate only if missing
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'on_auth_user_created' and tgrelid = 'auth.users'::regclass) then
    create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
  end if;
end $$;

-- backfill: any account that exists without a profile row gets a minimal one
insert into public.profiles (id, show_in_community)
select u.id, false from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;
