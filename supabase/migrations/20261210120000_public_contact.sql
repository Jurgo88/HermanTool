-- The Tenant's public contact on the public surface (D-59; issues #301,
-- #303; client feedback 7 Dec 2026). Expand-only (D-30).
--
-- The phone and e-mail shown on S-01, in the footer and in the terms. Kept
-- as Tenant settings, not copy: the owner plans one number answered by two
-- people, and the number must change without a deploy. Null = not shown.
-- Seeded with the owner's answers of 10 Dec 2026 where nothing is set yet.

alter table tenant_settings
  add column if not exists public_phone text,
  add column if not exists public_email text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tenant_settings_public_contact') then
    alter table tenant_settings
      add constraint tenant_settings_public_contact check (
        (public_phone is null or public_phone ~ '^\+?[0-9 ]{6,20}$')
        and (public_email is null or (length(public_email) <= 254 and public_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'))
      );
  end if;
end $$;

insert into tenant_settings (tenant_id, public_phone, public_email)
select id, '+421 911 503 696', 'greenstar@greenstar.sk' from tenants
on conflict (tenant_id) do update set
  public_phone = coalesce(tenant_settings.public_phone, excluded.public_phone),
  public_email = coalesce(tenant_settings.public_email, excluded.public_email);
