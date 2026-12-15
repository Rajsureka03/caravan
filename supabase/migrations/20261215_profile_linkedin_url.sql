-- Dec 15, 2026: members can add their own LinkedIn profile link to their Caravan profile (Settings › Profile).
-- Caravan never reads LinkedIn; the link is only shown on the member's People card as "Open on LinkedIn".
-- Visible to signed-in members who can already see the member in student_directory (show_in_community, connected, or a
-- pending request to you). Only https://www.linkedin.com/in/<name> links are accepted.
alter table public.profiles add column if not exists linkedin_url text;
alter table public.profiles drop constraint if exists profiles_linkedin_url_check;
alter table public.profiles add constraint profiles_linkedin_url_check
  check (linkedin_url is null or linkedin_url ~ '^https://www\.linkedin\.com/in/[A-Za-z0-9_%-]{3,100}$');

-- The return type changes, so the function is dropped and created again with the same body plus linkedin_url.
drop function if exists public.student_directory();
create function public.student_directory()
 returns table(id uuid, first_name text, last_name text, segment text, arrival_status text, country text, home_city text, current_city text, school text, school_unitid integer, degree text, grad_year text, major text, field text, avatar_url text, bio text, ask_me_about text[], open_to text[], interests text[], hobbies text[], orgs text[], languages text[], contact_handle text, verified boolean, state text, request_id uuid, request_note text, hidden boolean, linkedin_url text)
 language sql stable security definer
 set search_path to 'public'
as $function$
  select p.id, p.first_name,
    case when f.user_a is not null then coalesce(p.last_name, '') else left(coalesce(p.last_name, ''), 1) end,
    p.segment, coalesce(p.arrival_status, p.segment), p.country, p.home_city, p.current_city,
    p.school, p.school_unitid, p.degree, p.grad_year, p.major, p.field, p.avatar_url, p.bio,
    p.ask_me_about, p.open_to, p.interests, p.hobbies, p.orgs, p.languages,
    case when f.user_a is not null then p.contact_handle end,
    p.verified_at is not null,
    case when f.user_a is not null then 'connected' when i.id is not null then 'incoming' when o.id is not null then 'pending' else 'none' end,
    i.id, i.note, h.hidden_id is not null,
    p.linkedin_url
  from public.profiles p
  left join public.friendships f on f.user_a = least(auth.uid(), p.id) and f.user_b = greatest(auth.uid(), p.id)
  left join public.connection_requests i on i.from_id = p.id and i.to_id = auth.uid() and i.status = 'pending'
  left join public.connection_requests o on o.from_id = auth.uid() and o.to_id = p.id and o.status = 'pending'
  left join public.connection_hidden h on h.user_id = auth.uid() and h.hidden_id = p.id
  where auth.uid() is not null and p.id <> auth.uid() and p.segment in ('incoming', 'current') and coalesce(p.first_name, '') <> ''
    and (p.show_in_community or f.user_a is not null or i.id is not null)
  order by p.updated_at desc limit 500;
$function$;
revoke all on function public.student_directory() from public, anon;
grant execute on function public.student_directory() to authenticated, service_role;
