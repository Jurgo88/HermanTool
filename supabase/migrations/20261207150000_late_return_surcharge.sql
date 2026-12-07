-- The late-return surcharge of an hourly Reservation (D-67, D-77; issue
-- #289). Expand-only (D-30).
--
-- The surcharge itself is DERIVED (P1, FR-28): from the RentalAgreement's
-- handover_in_at and the Reservation's end, every started hour after the
-- end, once the 10-minute tolerance has passed, at the hourly rate, at
-- most the day rate per started late day. Nothing about it is stored but
-- the Operator's attestation that it was received through the Tenant's
-- eKasa — like on_site_payments (D-65), never taken from the deposit
-- (FR-20). Append-only (D-10, P1): a correction is a new row naming the row
-- it supersedes, with a reason.

create table if not exists late_return_surcharge_payments (
  id integer generated always as identity primary key,
  tenant_id uuid not null references tenants (id),
  rental_agreement_id integer not null references rental_agreements (id),
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'EUR',
  method text not null check (method in ('cash', 'card_terminal', 'qr')),
  operator_id uuid not null references auth.users (id),
  attested_at timestamptz not null default now(),
  supersedes_id integer references late_return_surcharge_payments (id),
  correction_reason text,
  constraint late_return_surcharge_payments_supersedes_once unique (supersedes_id),
  constraint late_return_surcharge_payments_correction_reasoned
    check ((supersedes_id is null) = (correction_reason is null))
);

create index if not exists late_return_surcharge_payments_agreement_idx
  on late_return_surcharge_payments (tenant_id, rental_agreement_id);

-- One original attestation per RentalAgreement: two concurrent first
-- attestations cannot both land.
create unique index if not exists late_return_surcharge_payments_one_original_idx
  on late_return_surcharge_payments (tenant_id, rental_agreement_id) where supersedes_id is null;

alter table late_return_surcharge_payments enable row level security;
