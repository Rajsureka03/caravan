-- Caravan · partner deals (Dec 3, 2026)
-- Part A runs once. Part B is a template: copy it once per partner restaurant, fill in the EDIT values, run it.

-- ===== Part A (once): keep each restaurant's code private until a signed-in member claims the deal =====
-- Today every column of public.deals, including partner_code, can be read by anyone. This keeps all the other columns
-- readable (the app only asks for those) and hides partner_code; members get it from claim_deal, which already returns it.
begin;
revoke select on public.deals from anon, authenticated;
grant select (id, restaurant, title, details, cats, address, lat, lon, terms, redeem_minutes, per_student, valid_until, url,
              active, created_at, kind, school_key, ext_id, source_url, source_name, checked, how, restaurant_id, exclusive,
              ig_handle, thumb, posted_at, tags, metadata)
  on public.deals to anon, authenticated;
commit;

-- ===== Part B (per restaurant): add a Caravan partner deal =====
-- discount: type 'percent' (value 15 = 15% off) or 'fixed' (value 5 = $5 off); min = minimum order in dollars (0 = none)
-- per_student: 'once' (one claim per member), 'daily' (once a day) or 'unlimited'
-- lat / lon: the restaurant's location (right-click the spot in Google Maps to copy them); it shows to members within 15 miles
insert into public.deals (kind, restaurant, title, details, terms, address, lat, lon, partner_code, per_student, valid_until,
                          active, cats, checked, metadata)
values ('partner',
        'EDIT Restaurant name',
        'EDIT 15% off your order',
        'EDIT One line about the deal',
        'EDIT Not valid with other offers.',
        'EDIT 123 Peachtree St NE, Atlanta, GA 30308',
        33.7810, -84.3830,                         -- EDIT lat, lon
        'EDIT RESTAURANTCODE',                    -- the restaurant's own code
        'once',
        '2027-06-30',                              -- EDIT last day (or null for no end date)
        true, '{food}', current_date,
        jsonb_build_object('discount', jsonb_build_object('type', 'percent', 'value', 15, 'min', 20)));
