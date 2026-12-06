-- Pass 163 proposal (NOT APPLIED — needs Raj's OK): link member events to an organization (employer),
-- so an info session / hiring event and that company's roles share one source of org data.
-- Org name/verification live only in public.employers; events and roles both point at it, so an org update
-- shows everywhere without copying.
alter table public.student_events add column if not exists employer_id uuid references public.employers(id) on delete set null;
create index if not exists student_events_employer on public.student_events (employer_id) where employer_id is not null;
alter table public.job_posts add column if not exists event_id uuid references public.student_events(id) on delete set null;

-- only a member of that employer may attach it to their event
create or replace function public.student_event_set_employer(p_sid uuid, p_employer uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_employer is not null and not public.is_employer_member(p_employer) then raise exception 'not_employer_member'; end if;
  update public.student_events set employer_id = p_employer where id = p_sid and user_id = auth.uid();
  return found;
end $$;
revoke all on function public.student_event_set_employer(uuid, uuid) from public, anon;
grant execute on function public.student_event_set_employer(uuid, uuid) to authenticated;
-- community_events() would then also return 'employer', jsonb_build_object('id', em.id, 'name', em.name, 'verified', em.status = 'verified')
-- via: left join public.employers em on em.id = e.employer_id
