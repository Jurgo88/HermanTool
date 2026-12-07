-- Hourly rental inside one day (D-67, D-76; issue #287). Expand-only (D-30).
--
-- 1. An intra-day RentalPeriod: one day, a start and an end in minutes from
--    midnight on 30-minute steps. hold_end_minute is the end plus the
--    Tenant's buffer in force at checkout, so a later change of the buffer
--    never makes a release decrement other slots than the hold took.
-- 2. D-76: the D-33 holds counter at 30-minute granularity. A day
--    Reservation holds all 48 slots of each of its days; an intra-day one
--    holds its slots up to hold_end_minute. The atomic conditional UPSERT is
--    unchanged, per row. asset_type_day_holds stays until a contract step;
--    a trigger mirrors any write the previous code still makes to it during
--    the deploy, so no hold is lost between this migration and the code.
-- 3. The hourly rate per AssetType (money with currency, D-21). Null means
--    the AssetType is not offered by the hour; no rate is invented (OQ #33).
-- 4. Tenant settings: opening hours per ISO weekday, the buffer between
--    hourly Reservations and the minimum length. Seeded with the owner's
--    answers of 7 Dec 2026 (Mon–Fri 7:00–17:00, Sat 8:00–12:00, Sun closed;
--    30 minutes; 1 hour), editable in admin.

-- 1. Intra-day RentalPeriod -------------------------------------------------
alter table reservations
  add column if not exists start_minute smallint,
  add column if not exists end_minute smallint,
  add column if not exists hold_end_minute smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reservations_intra_day_shape') then
    alter table reservations
      add constraint reservations_intra_day_shape check (
        (start_minute is null and end_minute is null and hold_end_minute is null)
        or (
          start_minute is not null and end_minute is not null and hold_end_minute is not null
          and start_day = end_day
          and start_minute % 30 = 0 and end_minute % 30 = 0 and hold_end_minute % 30 = 0
          and start_minute >= 0 and start_minute < end_minute
          and end_minute <= hold_end_minute and hold_end_minute <= 1440
        )
      );
  end if;
end $$;

-- 2. Slot holds (D-76) -----------------------------------------------------
create table if not exists asset_type_slot_holds (
  tenant_id uuid not null references tenants (id),
  asset_type_id integer not null references asset_types (id),
  rental_day date not null,
  slot smallint not null,
  held_count integer not null default 0,
  primary key (tenant_id, asset_type_id, rental_day, slot),
  constraint asset_type_slot_holds_slot_range check (slot between 0 and 47),
  constraint asset_type_slot_holds_non_negative check (held_count >= 0)
);

alter table asset_type_slot_holds enable row level security;

-- Every day hold becomes 48 slot holds of the same count. Only rows not
-- yet mirrored, so a re-run adds nothing.
insert into asset_type_slot_holds (tenant_id, asset_type_id, rental_day, slot, held_count)
select h.tenant_id, h.asset_type_id, h.rental_day, s.slot, h.held_count
from asset_type_day_holds h
cross join generate_series(0, 47) as s(slot)
where h.held_count > 0
on conflict (tenant_id, asset_type_id, rental_day, slot) do nothing;

-- Transition only: a day-hold change made by code that predates D-76 is
-- applied to all 48 slots of that day. The D-76 code never writes
-- asset_type_day_holds, so this fires only during the deploy window.
create or replace function mirror_day_hold_to_slots() returns trigger
language plpgsql as $$
declare
  delta integer;
begin
  delta := new.held_count - coalesce(case when tg_op = 'UPDATE' then old.held_count end, 0);
  if delta = 0 then
    return new;
  end if;
  insert into asset_type_slot_holds (tenant_id, asset_type_id, rental_day, slot, held_count)
  select new.tenant_id, new.asset_type_id, new.rental_day, s.slot, greatest(delta, 0)
  from generate_series(0, 47) as s(slot)
  on conflict (tenant_id, asset_type_id, rental_day, slot)
  do update set held_count = greatest(asset_type_slot_holds.held_count + delta, 0);
  return new;
end $$;

drop trigger if exists asset_type_day_holds_mirror on asset_type_day_holds;
create trigger asset_type_day_holds_mirror
  after insert or update of held_count on asset_type_day_holds
  for each row execute function mirror_day_hold_to_slots();

-- 3. Hourly rate per AssetType --------------------------------------------
alter table asset_types
  add column if not exists hourly_rate_amount integer,
  add column if not exists hourly_rate_currency text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'asset_types_hourly_rate_shape') then
    alter table asset_types
      add constraint asset_types_hourly_rate_shape check (
        (hourly_rate_amount is null and hourly_rate_currency is null)
        or (hourly_rate_amount > 0 and hourly_rate_currency is not null)
      );
  end if;
end $$;

-- 4. Opening hours, buffer, minimum ----------------------------------------
-- opening_hours: {"1": {"open": 420, "close": 1020}, …, "7": null} — ISO
-- weekday to minutes from midnight; null or absent = closed. Null column =
-- not set: no hourly rental is offered until the Tenant sets hours.
alter table tenant_settings
  add column if not exists opening_hours jsonb,
  add column if not exists hourly_buffer_minutes integer,
  add column if not exists hourly_min_minutes integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tenant_settings_hourly_values') then
    alter table tenant_settings
      add constraint tenant_settings_hourly_values check (
        (hourly_buffer_minutes is null or (hourly_buffer_minutes between 0 and 240 and hourly_buffer_minutes % 30 = 0))
        and (hourly_min_minutes is null or (hourly_min_minutes between 30 and 720 and hourly_min_minutes % 30 = 0))
      );
  end if;
end $$;

insert into tenant_settings (tenant_id, opening_hours, hourly_buffer_minutes, hourly_min_minutes)
select t.id,
  '{"1":{"open":420,"close":1020},"2":{"open":420,"close":1020},"3":{"open":420,"close":1020},"4":{"open":420,"close":1020},"5":{"open":420,"close":1020},"6":{"open":480,"close":720},"7":null}'::jsonb,
  30, 60
from tenants t
on conflict (tenant_id) do update set
  opening_hours = coalesce(tenant_settings.opening_hours, excluded.opening_hours),
  hourly_buffer_minutes = coalesce(tenant_settings.hourly_buffer_minutes, excluded.hourly_buffer_minutes),
  hourly_min_minutes = coalesce(tenant_settings.hourly_min_minutes, excluded.hourly_min_minutes);
