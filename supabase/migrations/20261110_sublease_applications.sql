-- Caravan Subleases: in-app applications (Nov 10, 2026). APPLIED Nov 10, 2026. (Originally: run in the Supabase SQL editor
-- (or `supabase db push`). Until it runs, the website says "Applications aren't switched on yet" and opens Messages instead.
--
-- Who sees what:
--   - an applicant inserts and reads their own applications;
--   - the subleaser (listing owner) reads applications to their listings and can update the status;
--   - documents live in the PRIVATE bucket sublease-docs at <seller_id>/<applicant_id>/<file>, readable only by those two
--     (the page asks for a 5-minute signed link). The Caravan team reads everything through the service role.

create table if not exists public.sublease_applications (
  id            uuid primary key default gen_random_uuid(),
  listing_id    uuid not null references public.market_listings(id) on delete cascade,
  seller_id     uuid not null,
  applicant_id  uuid not null default auth.uid(),
  payload       jsonb not null,            -- name, school, program, year, status, dates, preferences, statement, message
  doc_path      text,                      -- storage path in sublease-docs, if a document was attached
  status        text not null default 'sent' check (status in ('sent', 'viewed', 'shortlisted', 'declined', 'accepted', 'withdrawn')),
  created_at    timestamptz not null default now()
);
create index if not exists sublease_applications_seller_idx on public.sublease_applications (seller_id, created_at desc);
create index if not exists sublease_applications_applicant_idx on public.sublease_applications (applicant_id, created_at desc);

alter table public.sublease_applications enable row level security;

-- apply only to a live sublease that isn't yours, as yourself, with the listing's real owner as seller_id
create policy "apply to a live sublease" on public.sublease_applications for insert to authenticated
  with check (
    applicant_id = auth.uid()
    and exists (select 1 from public.market_listings l
                where l.id = listing_id and l.kind = 'sublease' and l.status = 'live'
                  and l.seller_id = sublease_applications.seller_id and l.seller_id <> auth.uid())
    and (doc_path is null or doc_path like seller_id::text || '/' || auth.uid()::text || '/%')
  );
create policy "read own applications" on public.sublease_applications for select to authenticated
  using (applicant_id = auth.uid() or seller_id = auth.uid());
create policy "subleaser updates status" on public.sublease_applications for update to authenticated
  using (seller_id = auth.uid()) with check (seller_id = auth.uid());
create policy "applicant withdraws" on public.sublease_applications for delete to authenticated
  using (applicant_id = auth.uid());

-- a light limit against spam: at most 20 applications per applicant per day
create or replace function public.sublease_applications_rate() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.sublease_applications where applicant_id = new.applicant_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many_applications';
  end if;
  return new;
end $$;
drop trigger if exists sublease_applications_rate on public.sublease_applications;
create trigger sublease_applications_rate before insert on public.sublease_applications for each row execute function public.sublease_applications_rate();

-- private documents: <seller_id>/<applicant_id>/<file>, PDF/JPG/PNG/WebP up to 8 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sublease-docs', 'sublease-docs', false, 8388608, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "applicant uploads own sublease doc" on storage.objects for insert to authenticated
  with check (bucket_id = 'sublease-docs' and (storage.foldername(name))[2] = auth.uid()::text);
create policy "applicant and subleaser read sublease doc" on storage.objects for select to authenticated
  using (bucket_id = 'sublease-docs' and ((storage.foldername(name))[1] = auth.uid()::text or (storage.foldername(name))[2] = auth.uid()::text));
create policy "applicant deletes own sublease doc" on storage.objects for delete to authenticated
  using (bucket_id = 'sublease-docs' and (storage.foldername(name))[2] = auth.uid()::text);
