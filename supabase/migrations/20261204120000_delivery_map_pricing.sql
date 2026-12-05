-- Delivery priced from the map (D-74; supersedes D-66's zone pricing).
-- Expand-only (D-30): two new settings and one constraint made looser.
--
-- D-74: Delivery and Collection are one service. Its price is
-- (flat fee, if set) + road distance in km × per-km rate. The distance runs
-- from the Tenant's origin address to the Customer's address, computed by
-- Mapy.com at checkout. Beyond the Tenant's maximum distance, or when the
-- distance cannot be computed, the Customer asks to be called, which is
-- D-66's outside-zone path.

alter table tenant_settings
  add column if not exists delivery_origin_address text,
  add column if not exists delivery_max_distance_km integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tenant_settings_delivery_max_distance_positive') then
    alter table tenant_settings
      add constraint tenant_settings_delivery_max_distance_positive
      check (delivery_max_distance_km is null or delivery_max_distance_km between 1 and 1000);
  end if;
end $$;

-- The owner's values of 4 December 2026: the shop at Májová 103, Jacovce,
-- and 1,50 € per km. Set only where nothing is set yet; both stay editable
-- in S-29. tenant_settings may have no row yet, hence the upsert.
insert into tenant_settings (tenant_id, delivery_origin_address, delivery_per_km_cents)
select id, 'Májová 103, 956 21 Jacovce', 150 from tenants
on conflict (tenant_id) do update set
  delivery_origin_address = coalesce(tenant_settings.delivery_origin_address, excluded.delivery_origin_address),
  delivery_per_km_cents = coalesce(tenant_settings.delivery_per_km_cents, excluded.delivery_per_km_cents);

-- A map-priced leg names no municipality: it carries its distance instead.
alter table deliveries drop constraint if exists deliveries_zone_has_municipality;
alter table deliveries add constraint deliveries_zone_has_municipality
  check (outside_zone or municipality_id is not null or distance_km is not null);
