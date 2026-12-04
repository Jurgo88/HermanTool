-- Contract step for customers.retention_deadline (D-30, P7, D-69, IR-07;
-- issue #261).
--
-- 20261203090000_customer_retention.sql added the column nullable and
-- backfilled it (the expand step). The code that sets a deadline on every
-- new Customer has been live since 4 December 2026. The erasure job ran
-- in production at 03:21 UTC that day.
--
-- A row inserted by the old code between that migration and the deploy
-- would still be null. Those rows get the same backfill first, then the
-- column becomes NOT NULL: from here on a Customer without a clock cannot
-- exist at the database level, as FR-12 already guarantees for
-- IdentityEvidence. Idempotent: re-running finds no nulls, and SET NOT
-- NULL on a NOT NULL column is a no-op.

update customers c
set retention_deadline = coalesce(
  (
    select max(ra.settlement_completed_at)
    from rental_agreements ra
    where ra.tenant_id = c.tenant_id and ra.customer_id = c.id
  ),
  c.created_at
) + interval '3 years'
where c.retention_deadline is null;

alter table customers alter column retention_deadline set not null;
