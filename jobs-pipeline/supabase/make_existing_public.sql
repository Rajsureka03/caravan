-- OPTIONAL, run once: make students who signed up BEFORE this change visible too (e.g. Dhruv).
-- These students were hidden only because hidden used to be the default; nobody was ever asked.
-- Caravan can't tell "never chose" apart from "chose to hide", so if anyone may have turned it off on purpose,
-- tell existing students first, or update only specific people (second statement).

-- Everyone incoming/current who is hidden today:
update public.profiles set show_in_community = true
where segment in ('incoming', 'current') and show_in_community = false;

-- Or just one person, by their sign-up email (replace the address):
-- update public.profiles set show_in_community = true
-- where id = (select id from auth.users where email = 'student@school.edu');
