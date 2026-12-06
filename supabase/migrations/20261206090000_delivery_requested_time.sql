-- The requested time of a Delivery or Collection (D-75; issue #282).
-- Expand-only (D-30).
--
-- The Customer asks for a time, 08:00–17:00 in 30-minute steps; the
-- Operator confirms it by phone. The range is checked on the server
-- (DELIVERY_TIMES in server/contexts/logistics-delivery/delivery.ts); the
-- column only refuses what is not a half-hour "HH:MM".
--
-- time_window stays: the server derives it from the time (before 12:00 =
-- morning), so the legs recorded before D-75, and any code still reading
-- the half-day, keep working. A later contract step may drop it.

alter table deliveries
  add column if not exists requested_time text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'deliveries_requested_time_shape') then
    alter table deliveries
      add constraint deliveries_requested_time_shape check (
        requested_time is null or requested_time ~ '^([01][0-9]|2[0-3]):(00|30)$'
      );
  end if;
end $$;
