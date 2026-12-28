-- Waiting list from the public landing page. Visitors can add themselves and nothing else;
-- the list is read in the Supabase dashboard (Table Editor -> waitlist_signups).
create table public.waitlist_signups (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 100),
  phone text not null check (phone ~ '^\+[1-9][0-9]{9,14}$'),
  email text not null check (char_length(email) <= 254 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  region text not null check (char_length(region) between 1 and 100),
  pin_code text not null check (pin_code ~ '^[1-9][0-9]{5}$'),
  contact_time text not null check (contact_time in ('WORKING_HOURS', 'NON_WORKING_HOURS', 'ANY_TIME'))
);

alter table public.waitlist_signups enable row level security;
revoke all on public.waitlist_signups from anon, authenticated;
grant insert (name, phone, email, region, pin_code, contact_time)
  on public.waitlist_signups to anon, authenticated;

create policy waitlist_anyone_can_join on public.waitlist_signups
  for insert to anon, authenticated with check (true);
