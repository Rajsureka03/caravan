-- Dec 12, 2026 (Raj): add Raj's Caravan account to the Caravan team, so "Make it an Original" (and other team-only
-- tools such as verifying employers) show for him. Run once in the Supabase SQL editor. Safe to run again.
insert into public.caravan_team (user_id)
values ('e2fe2d45-7d92-4a99-81b3-0de8bffefa41')
on conflict do nothing;
select public.is_caravan_team() as note_this_is_false_in_the_sql_editor, count(*) as team_rows from public.caravan_team;
