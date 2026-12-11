-- The optional CustomerProfile (D-82; amends D-14). Expand-only (D-30).
--
-- A CustomerProfile is a person's own, persistent record with the Tenant,
-- signed in through Supabase Auth by an e-mail link. It is NOT a Customer:
-- customers stays one row per ReservationGroup, captured at checkout and
-- erased on D-69's clock. A profile prefills checkout and links the
-- person's ReservationGroups; editing it never rewrites a Customer.
-- Kept until the person deletes it (owner, 11 Dec 2026; counsel to confirm).

create table if not exists customer_profiles (
  id integer generated always as identity primary key,
  tenant_id uuid not null references tenants (id),
  -- The Supabase Auth identity the person signs in with.
  auth_identity_id uuid not null references auth.users (id) on delete cascade,
  -- The verified sign-in e-mail, normalised like the consent log's.
  email_normalised text not null,
  name text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists customer_profiles_identity_idx
  on customer_profiles (tenant_id, auth_identity_id);
create unique index if not exists customer_profiles_email_idx
  on customer_profiles (tenant_id, email_normalised);

alter table customer_profiles enable row level security;

-- Delivery addresses as D-74 takes them: one line of text the map matches.
create table if not exists customer_profile_addresses (
  id integer generated always as identity primary key,
  tenant_id uuid not null references tenants (id),
  customer_profile_id integer not null references customer_profiles (id) on delete cascade,
  label text not null default '',
  address text not null check (length(btrim(address)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists customer_profile_addresses_profile_idx
  on customer_profile_addresses (tenant_id, customer_profile_id);

alter table customer_profile_addresses enable row level security;

-- A ReservationGroup made while signed in, or an earlier guest group with
-- the same verified e-mail, links to the profile. Cleared when the profile
-- is deleted; the group and its Customer are untouched.
alter table reservation_groups
  add column if not exists customer_profile_id integer
    references customer_profiles (id) on delete set null;

create index if not exists reservation_groups_customer_profile_idx
  on reservation_groups (tenant_id, customer_profile_id)
  where customer_profile_id is not null;

-- #216's consent log gains the profile as a place the choice is made.
-- Widening the allowed values is expand-safe.
alter table marketing_consent_events
  drop constraint if exists marketing_consent_events_source_check;
alter table marketing_consent_events
  add constraint marketing_consent_events_source_check
    check (source in ('checkout', 'unsubscribe', 'profile'));
