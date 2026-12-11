-- The Operator's phone confirmation of a Delivery or Collection time
-- (D-75, D-80; issue #321). Expand-only (D-30).
--
-- D-75 makes the Customer's time a request "confirmed by phone"; until now
-- nothing recorded the call. Append-only (P1, D-10): every call is a row,
-- the latest is in force, and deliveries.requested_time stays the
-- Customer's request as asked. agreed_time is a different time agreed on
-- the call, or null when the requested time stands. The offered range is
-- checked on the server (DELIVERY_TIMES); the column only refuses what is
-- not a half-hour "HH:MM", like deliveries.requested_time.
--
-- No personal data: the Customer's details stay on the Customer and the
-- Delivery (D-69 erasure is unaffected). No PIN: not money, not evidence;
-- operator_id is the signed-in Operator (FR-34, D-16).

create table if not exists delivery_phone_confirmations (
  id integer generated always as identity primary key,
  tenant_id uuid not null references tenants (id),
  delivery_id integer not null references deliveries (id),
  operator_id uuid not null references auth.users (id),
  confirmed_at timestamptz not null default now(),
  agreed_time text,
  constraint delivery_phone_confirmations_agreed_time_shape check (
    agreed_time is null or agreed_time ~ '^([01][0-9]|2[0-3]):(00|30)$'
  )
);

create index if not exists delivery_phone_confirmations_delivery_idx
  on delivery_phone_confirmations (tenant_id, delivery_id, id desc);

alter table delivery_phone_confirmations enable row level security;
