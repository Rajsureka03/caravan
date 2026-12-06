-- Caravan: new incoming and current students are visible in Community from the moment they sign up
-- (run in the Supabase SQL Editor; safe to run again). Replaces the sign-up trigger from profile_on_signup.sql.
-- Visible = name, school, country, major, field, degree, class year, hobbies and clubs (the members view). Never email.
-- Students can hide their profile any time in My profile. Prospective students are never listed in Community.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  uid integer := case when (m->>'school_unitid') ~ '^[0-9]+$' then (m->>'school_unitid')::integer end;
  seg text := case when m->>'segment' in ('prospective', 'incoming', 'current') then m->>'segment' end;
begin
  insert into public.profiles (id, segment, first_name, last_name, country, school, school_unitid, degree, grad_year, major, field, show_in_community)
  values (
    new.id, seg,
    left(m->>'first_name', 100), left(m->>'last_name', 100), left(m->>'country', 100), left(m->>'school', 200),
    (select s.unitid from public.schools s where s.unitid = uid),
    left(m->>'degree', 50), left(m->>'grad_year', 10), left(m->>'major', 200), left(m->>'field', 200),
    -- public by default for incoming and current students, unless the sign-up form says otherwise
    coalesce(seg in ('incoming', 'current'), false) and coalesce(m->>'show_in_community', 'true') <> 'false'   -- never NULL (Nov 29, 2026 fix)
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- New rows default to visible as well (covers profiles created any other way).
alter table public.profiles alter column show_in_community set default true;
