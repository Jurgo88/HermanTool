-- ConditionReport photographs and the Delivery address on the Customer's
-- clock (P7, D-69, D-72; issue #262). Expand-only (D-30).
--
-- D-69 keeps both 3 years after Settlement. A Customer belongs to exactly
-- one ReservationGroup, so its retention_deadline (latest Settlement of
-- the group + 3 years, or declaration of loss + 3 years per D-72, or
-- creation + 3 years) is the deadline of that group's photographs and
-- Delivery address too. They are erased by the same daily job, just
-- before the Customer row (owner decision, 4 December 2026).
--
-- ConditionReport: the R2 objects are deleted, the row stays with its
-- keys and confirmation, because it is the history of a HandoverOut or
-- HandoverIn (D-10). photos_erased_at records when the photographs went.
alter table condition_reports add column if not exists photos_erased_at timestamptz;

-- Delivery: the address is blanked the way the Customer row is (IR-07),
-- the row stays for the fee and payment trail. Only the direction "erased
-- implies blank" is checked: older rows are not asserted non-blank here.
alter table deliveries add column if not exists address_erased_at timestamptz;

alter table deliveries drop constraint if exists deliveries_address_erasure_check;
alter table deliveries add constraint deliveries_address_erasure_check
  check (address_erased_at is null or address = '');
