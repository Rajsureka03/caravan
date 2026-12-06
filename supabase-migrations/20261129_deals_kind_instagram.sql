-- Caravan: let the deals-instagram job save its deals (kind = 'instagram'). Applied Nov 29, 2026. Safe to run again.
alter table public.deals drop constraint if exists deals_kind_check;
alter table public.deals add constraint deals_kind_check check (kind = any (array['partner'::text, 'listed'::text, 'instagram'::text]));
