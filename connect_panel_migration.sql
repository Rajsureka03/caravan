-- Caravan "Students panel" migration (Dec 1, 2026). Paste all of this into Supabase → SQL Editor → Run.
-- Additive only: adds columns, a table, functions, a storage bucket and policies. Safe to run twice.
alter table public.profiles add column if not exists avatar_url text check (avatar_url is null or avatar_url ~ '^https://');
alter table public.profiles add column if not exists current_city text check (current_city is null or char_length(current_city) <= 100);
alter table public.profiles add column if not exists arrival_status text check (arrival_status in ('incoming', 'new_arrival', 'current'));
alter table public.profiles add column if not exists languages text[] not null default '{}' check (cardinality(languages) <= 8);
alter table public.profiles add column if not exists bio text check (bio is null or char_length(bio) <= 280);
alter table public.profiles add column if not exists contact_handle text check (contact_handle is null or char_length(contact_handle) <= 120);
alter table public.profiles drop constraint if exists profiles_open_to_ok;
alter table public.profiles add constraint profiles_open_to_ok check (open_to <@ array['coffee','arrival','roommate','mentor','study_partner','local_guide']::text[]);
update public.profiles set arrival_status = segment where arrival_status is null and segment in ('incoming', 'current');

create table if not exists public.connection_hidden (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hidden_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, hidden_id), check (user_id <> hidden_id));
alter table public.connection_hidden enable row level security;
drop policy if exists "see own hidden" on public.connection_hidden;
drop policy if exists "hide for self" on public.connection_hidden;
drop policy if exists "unhide for self" on public.connection_hidden;
create policy "see own hidden" on public.connection_hidden for select to authenticated using (user_id = (select auth.uid()));
create policy "hide for self" on public.connection_hidden for insert to authenticated with check (user_id = (select auth.uid()));
create policy "unhide for self" on public.connection_hidden for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.disconnect_student(p_other uuid)
returns text language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not_signed_in'; end if;
  delete from public.friendships where user_a = least(me, p_other) and user_b = greatest(me, p_other);
  delete from public.connection_requests where (from_id = me and to_id = p_other) or (from_id = p_other and to_id = me);
  return 'disconnected';
end $$;
revoke all on function public.disconnect_student(uuid) from public, anon;
grant execute on function public.disconnect_student(uuid) to authenticated;

drop function if exists public.student_directory();
create function public.student_directory()
returns table (id uuid, first_name text, last_name text, segment text, arrival_status text, country text, home_city text, current_city text,
  school text, school_unitid integer, degree text, grad_year text, major text, field text, avatar_url text, bio text,
  ask_me_about text[], open_to text[], interests text[], hobbies text[], orgs text[], languages text[], contact_handle text,
  verified boolean, state text, request_id uuid, request_note text, hidden boolean)
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.first_name,
    case when f.user_a is not null then coalesce(p.last_name, '') else left(coalesce(p.last_name, ''), 1) end,
    p.segment, coalesce(p.arrival_status, p.segment), p.country, p.home_city, p.current_city,
    p.school, p.school_unitid, p.degree, p.grad_year, p.major, p.field, p.avatar_url, p.bio,
    p.ask_me_about, p.open_to, p.interests, p.hobbies, p.orgs, p.languages,
    case when f.user_a is not null then p.contact_handle end,
    p.verified_at is not null,
    case when f.user_a is not null then 'connected' when i.id is not null then 'incoming' when o.id is not null then 'pending' else 'none' end,
    i.id, i.note, h.hidden_id is not null
  from public.profiles p
  left join public.friendships f on f.user_a = least(auth.uid(), p.id) and f.user_b = greatest(auth.uid(), p.id)
  left join public.connection_requests i on i.from_id = p.id and i.to_id = auth.uid() and i.status = 'pending'
  left join public.connection_requests o on o.from_id = auth.uid() and o.to_id = p.id and o.status = 'pending'
  left join public.connection_hidden h on h.user_id = auth.uid() and h.hidden_id = p.id
  where auth.uid() is not null and p.id <> auth.uid() and p.segment in ('incoming', 'current') and coalesce(p.first_name, '') <> ''
    and (p.show_in_community or f.user_a is not null or i.id is not null)
  order by p.updated_at desc limit 500;
$$;
revoke all on function public.student_directory() from public, anon;
grant execute on function public.student_directory() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
drop policy if exists "avatars: owner upload" on storage.objects;
drop policy if exists "avatars: owner update" on storage.objects;
drop policy if exists "avatars: owner delete" on storage.objects;
create policy "avatars: owner upload" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner update" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner delete" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
