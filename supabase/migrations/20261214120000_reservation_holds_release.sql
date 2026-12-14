-- An early return releases the rest of the Reservation (D-84, supersedes
-- D-09; issue #343). Expand-only (D-30).
--
-- The point from which a Reservation no longer holds capacity: slots before
-- holds_released_minute on holds_released_day stay held, slots from it on
-- that day and every later day of the period are released. Null means the
-- Reservation holds its whole period, as before. Written once, by a
-- conditional update in the transaction that decrements the freed slots
-- (D-33); every later read or release of the holds derives from it, so no
-- slot is given back twice (D-08). The period itself is not touched: it
-- stays the paid, commercial fact.

alter table reservations
  add column if not exists holds_released_day date,
  add column if not exists holds_released_minute smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reservations_holds_release_shape') then
    alter table reservations
      add constraint reservations_holds_release_shape check (
        (holds_released_day is null and holds_released_minute is null)
        or (
          holds_released_day is not null and holds_released_minute is not null
          and holds_released_day between start_day and end_day
          and holds_released_minute % 30 = 0
          and holds_released_minute between 0 and 1440
        )
      );
  end if;
end $$;
