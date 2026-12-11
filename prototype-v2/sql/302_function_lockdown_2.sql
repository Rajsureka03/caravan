-- Pass 302 (Dec 11, 2026): review of the SECURITY DEFINER functions signed-in members can call.
-- 169 of the 187 work from the caller's identity (auth.uid()); of the other 18, 6 check team first, 7 are public read-only
-- lookups, 3 are restaurant-staff token links. 2 internal Market helpers had no check at all and are only meant to be called by offer_make / offer_respond:
--   mk_note   let ANY signed-in member write a notification into ANY other member's inbox (spam/phishing risk)
--   mk_first  returned any member's first name + last initial by id
-- offer_make and offer_respond are themselves SECURITY DEFINER, so they keep working after this.
revoke execute on function public.mk_note(uuid, text, public.market_offers, text) from public, anon, authenticated;
revoke execute on function public.mk_first(uuid)                                 from public, anon, authenticated;

-- Check: both should be false.
select has_function_privilege('authenticated', 'public.mk_note(uuid, text, public.market_offers, text)', 'execute') as mk_note_open,
       has_function_privilege('authenticated', 'public.mk_first(uuid)', 'execute') as mk_first_open;
