-- How the Operator resolved a NoShow (D-92; owner decision 16 Dec 2026).
-- Expand-only (D-30).
--
-- A NoShow stays derived (FR-28, D-17): a Confirmed Reservation past its
-- start that was never handed out. This records what the Operator did
-- about one, once per Reservation:
--   - 'later'     — the Customer will still come; the Reservation stands
--                   and keeps its capacity, it only leaves the NoShow lists;
--   - 'cancelled' — the Customer did not come; the Reservation is cancelled
--                   in the same transaction and its holds released (D-33).
--                   Allowed only for an on-site group with no rental fee
--                   attested, where nothing was paid, so no refund arises
--                   (OQ #1 stays open for everything else).
-- The note is the Operator's own words. No personal data beyond them; the
-- Customer stays on the Customer (D-69 erasure is unaffected).
-- operator_id is the signed-in Operator (FR-34, D-16). No PIN: not money,
-- not evidence.

create table if not exists no_show_resolutions (
  id integer generated always as identity primary key,
  tenant_id uuid not null references tenants (id),
  reservation_id integer not null references reservations (id),
  outcome text not null,
  note text not null default '',
  operator_id uuid not null references auth.users (id),
  resolved_at timestamptz not null default now(),
  constraint no_show_resolutions_outcome_check check (outcome in ('later', 'cancelled')),
  constraint no_show_resolutions_note_length check (char_length(note) <= 500),
  constraint no_show_resolutions_once unique (tenant_id, reservation_id)
);

alter table no_show_resolutions enable row level security;
