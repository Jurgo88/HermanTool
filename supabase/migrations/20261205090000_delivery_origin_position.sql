-- The shop's coordinates for Delivery pricing and address suggestions
-- (D-74; issue #276). Expand-only (D-30).
--
-- With the coordinates stored, no Mapy.com call is spent on locating the
-- shop: each suggestion and each price saves one round trip (~0.5 s).
-- They come from OpenStreetMap (Nominatim, © OpenStreetMap contributors,
-- ODbL), never from Mapy.com, whose terms forbid storing API results.
-- Cleared when the origin address changes (server/utils/tenant-settings.ts);
-- the system then locates the origin afresh on every request, as before.

alter table tenant_settings
  add column if not exists delivery_origin_lon double precision,
  add column if not exists delivery_origin_lat double precision;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tenant_settings_delivery_origin_position') then
    alter table tenant_settings
      add constraint tenant_settings_delivery_origin_position check (
        (delivery_origin_lon is null) = (delivery_origin_lat is null)
        and (delivery_origin_lon is null or delivery_origin_lon between -180 and 180)
        and (delivery_origin_lat is null or delivery_origin_lat between -90 and 90)
      );
  end if;
end $$;

-- Májová 98/103, 956 21 Jacovce (OpenStreetMap), for the address set by
-- 20261204120000. Only where that address is still the origin and no
-- position is set.
update tenant_settings
set delivery_origin_lon = 18.1370946, delivery_origin_lat = 48.5899154
where delivery_origin_address = 'Májová 103, 956 21 Jacovce'
  and delivery_origin_lon is null;
