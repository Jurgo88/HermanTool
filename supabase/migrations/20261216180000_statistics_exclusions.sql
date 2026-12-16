-- A ReservationGroup kept out of Štatistiky (D-94; owner decision 16 Dec 2026).
-- Expand-only (D-30).
--
-- The pilot was tested on the production database, so a few
-- ReservationGroups are the owner's own trials. They stay exactly as they
-- are: their Reservations, RentalAgreements, Payments and ConditionReports
-- are records and are never deleted or rewritten. Only S-25 Štatistiky
-- leaves them out of what happened in a range (revenue, rentals, rented
-- days, utilisation, CSV); the "now" figures (out now, overdue now,
-- deposits held) stay physical facts and still count them.
--
-- Append-only, like delivery_phone_confirmations (D-80): the latest row per
-- group is in force — `excluded = true` keeps the group out, a later
-- `excluded = false` puts it back. The note is the Operator's own words.
-- operator_id is the signed-in Operator (FR-34, D-16). No PIN: not money,
-- not evidence, and reversible.

create table if not exists statistics_exclusions (
  id integer generated always as identity primary key,
  tenant_id uuid not null references tenants (id),
  reservation_group_id integer not null references reservation_groups (id),
  excluded boolean not null,
  note text not null default '',
  operator_id uuid not null references auth.users (id),
  recorded_at timestamptz not null default now(),
  constraint statistics_exclusions_note_length check (char_length(note) <= 500)
);

create index if not exists statistics_exclusions_group_idx
  on statistics_exclusions (tenant_id, reservation_group_id, id desc);

alter table statistics_exclusions enable row level security;
