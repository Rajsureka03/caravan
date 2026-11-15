-- Caravan: photo + student-ID review for current-student verification (step 2), Nov 7, 2026.
-- Run once in the Supabase SQL editor (safe to re-run). Pairs with caravan-verify.js.
--
-- What it stores
--   verification_submissions: one row per student — the storage paths of their face photo and student-ID photo,
--   when each was sent, and the team's decision on each. No ID numbers or other text from the card are stored.
--   Storage bucket "verification" (PRIVATE): <user id>/face-<time>.jpg and <user id>/id-<time>.jpg.
--   Images are only ever shown through short-lived signed URLs.
--
-- Who can do what
--   Students: upload into their own folder, read their own row and files, send a photo for review (RPC).
--   Caravan team (verify_is_team): read the queue and the files, approve or send back (RPC).
--   Nobody writes the table directly; every write goes through the security-definer functions below,
--   so a student can't mark their own photo approved.
--   An approved student ID is removed: review_verification clears id_path and returns it, and the reviewer's
--   browser deletes the file from storage right away (team delete policy below).

-- ---------- who is on the Caravan team ----------
-- Same team list the Marketplace uses: public.caravan_team, read by market_is_team() (market.sql). The table already
-- exists in the Caravan project, so this create is a no-op there; verify_is_team() uses the identical check.
create table if not exists public.caravan_team (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.caravan_team enable row level security;   -- no policies: only the functions below read it

create or replace function public.verify_is_team()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.caravan_team where user_id = auth.uid());
$$;
revoke all on function public.verify_is_team() from public, anon;
grant execute on function public.verify_is_team() to authenticated;

-- ---------- submissions ----------
create table if not exists public.verification_submissions (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  face_path          text,
  face_submitted_at  timestamptz,
  face_status        text not null default 'none' check (face_status in ('none', 'pending', 'approved', 'rejected')),
  face_reason        text,
  face_reviewed_at   timestamptz,
  face_reviewed_by   uuid references auth.users (id) on delete set null,
  id_path            text,
  id_submitted_at    timestamptz,
  id_status          text not null default 'none' check (id_status in ('none', 'pending', 'approved', 'rejected')),
  id_reason          text,
  id_reviewed_at     timestamptz,
  id_reviewed_by     uuid references auth.users (id) on delete set null,
  updated_at         timestamptz not null default now()
);
alter table public.verification_submissions enable row level security;

drop policy if exists "verification: read own" on public.verification_submissions;
create policy "verification: read own" on public.verification_submissions
  for select to authenticated using (user_id = (select auth.uid()));
-- (no insert / update / delete policies on purpose)

-- ---------- private storage bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification', 'verification', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "verification: owner upload" on storage.objects;
create policy "verification: owner upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'verification' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "verification: owner read" on storage.objects;
create policy "verification: owner read" on storage.objects for select to authenticated
  using (bucket_id = 'verification' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "verification: owner delete" on storage.objects;
create policy "verification: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'verification' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "verification: team read" on storage.objects;
create policy "verification: team read" on storage.objects for select to authenticated
  using (bucket_id = 'verification' and public.verify_is_team());
drop policy if exists "verification: team delete" on storage.objects;
create policy "verification: team delete" on storage.objects for delete to authenticated
  using (bucket_id = 'verification' and public.verify_is_team());

-- ---------- student: send a photo for review ----------
-- p_kind 'face' | 'id'; p_path must be a file the student already uploaded into their own folder.
-- Returns the previous file's path (if any) so the browser can delete it.
create or replace function public.submit_verification_photo(p_kind text, p_path text)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  old text;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_kind not in ('face', 'id') then raise exception 'bad_kind'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> uid::text then raise exception 'bad_path'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'verification' and name = p_path) then raise exception 'not_uploaded'; end if;

  insert into public.verification_submissions (user_id) values (uid) on conflict (user_id) do nothing;
  if p_kind = 'face' then
    select face_path into old from public.verification_submissions where user_id = uid;
    update public.verification_submissions
       set face_path = p_path, face_submitted_at = now(), face_status = 'pending', face_reason = null,
           face_reviewed_at = null, face_reviewed_by = null, updated_at = now()
     where user_id = uid;
  else
    select id_path into old from public.verification_submissions where user_id = uid;
    update public.verification_submissions
       set id_path = p_path, id_submitted_at = now(), id_status = 'pending', id_reason = null,
           id_reviewed_at = null, id_reviewed_by = null, updated_at = now()
     where user_id = uid;
  end if;
  return case when old is distinct from p_path then old end;
end $$;
revoke all on function public.submit_verification_photo(text, text) from public, anon;
grant execute on function public.submit_verification_photo(text, text) to authenticated;

-- ---------- team: review queue ----------
create or replace function public.verification_queue()
returns table (
  user_id uuid, first_name text, last_name text, school text,
  face_path text, face_submitted_at timestamptz, face_status text,
  id_path text, id_submitted_at timestamptz, id_status text
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.verify_is_team() then raise exception 'not_team'; end if;
  return query
    select v.user_id, p.first_name::text, p.last_name::text, p.school::text,
           v.face_path, v.face_submitted_at, v.face_status, v.id_path, v.id_submitted_at, v.id_status
      from public.verification_submissions v
      left join public.profiles p on p.id = v.user_id
     where v.face_status = 'pending' or v.id_status = 'pending'
     order by least(coalesce(v.face_submitted_at, 'infinity'), coalesce(v.id_submitted_at, 'infinity'));
end $$;
revoke all on function public.verification_queue() from public, anon;
grant execute on function public.verification_queue() to authenticated;

-- ---------- team: approve / send back ----------
-- p_submitted = the submission time the reviewer looked at; if the student replaced the photo since, nothing changes.
-- Approving a student ID clears id_path and returns it so the reviewer's browser deletes the image.
create or replace function public.review_verification(p_user uuid, p_kind text, p_ok boolean, p_submitted timestamptz, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  old text;
  n int;
begin
  if not public.verify_is_team() then raise exception 'not_team'; end if;
  if p_kind not in ('face', 'id') then raise exception 'bad_kind'; end if;
  if p_kind = 'face' then
    update public.verification_submissions
       set face_status = case when p_ok then 'approved' else 'rejected' end,
           face_reason = case when p_ok then null else left(coalesce(p_reason, 'Please upload a different photo'), 200) end,
           face_reviewed_at = now(), face_reviewed_by = auth.uid(), updated_at = now()
     where user_id = p_user and face_submitted_at = p_submitted and face_status = 'pending';
    get diagnostics n = row_count;
  else
    select id_path into old from public.verification_submissions where user_id = p_user;
    update public.verification_submissions
       set id_status = case when p_ok then 'approved' else 'rejected' end,
           id_reason = case when p_ok then null else left(coalesce(p_reason, 'Please upload a different photo of your student ID'), 200) end,
           id_path = case when p_ok then null else id_path end,
           id_reviewed_at = now(), id_reviewed_by = auth.uid(), updated_at = now()
     where user_id = p_user and id_submitted_at = p_submitted and id_status = 'pending';
    get diagnostics n = row_count;
  end if;
  if n = 0 then raise exception 'changed'; end if;
  return case when p_kind = 'id' and p_ok then old end;
end $$;
revoke all on function public.review_verification(uuid, text, boolean, timestamptz, text) from public, anon;
grant execute on function public.review_verification(uuid, text, boolean, timestamptz, text) to authenticated;
