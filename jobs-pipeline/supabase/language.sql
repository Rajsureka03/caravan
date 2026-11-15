-- Caravan: each student's language (run in the Supabase SQL Editor; safe to run again).
-- Set on My profile -> Edit details -> Language. Caravan's pages and Ask Caravan's answers use it.
alter table public.profiles add column if not exists language text not null default 'English'
  check (char_length(language) between 2 and 40);

-- Shared translations of Caravan's own page text (buttons, labels, notes), so each phrase is translated
-- once per language for everyone. Only the ask-claude server function reads or writes this table.
create table if not exists public.ui_translations (
  lang       text not null,
  src_hash   text not null,          -- SHA-256 of the English text
  src        text not null check (char_length(src) <= 2000),
  dst        text not null check (char_length(dst) <= 4000),
  created_at timestamptz not null default now(),
  primary key (lang, src_hash)
);
alter table public.ui_translations enable row level security;   -- no policies: server only

-- Separate daily allowance for page translation (doesn't use up a student's Ask Caravan questions).
create table if not exists public.translate_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  count   integer not null default 0,
  primary key (user_id, day)
);
alter table public.translate_usage enable row level security;
