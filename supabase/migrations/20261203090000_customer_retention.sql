-- Customer-record retention (P7, D-69, IR-07; issues #75, #34).
--
-- D-69: a Customer's name, e-mail and phone are kept 3 years after
-- Settlement. Mirrors D-36 for IdentityEvidence: a provisional deadline
-- from creation (3 years after the Customer row is created), re-anchored
-- to 3 years after Settlement by completeSettlement, and never moved
-- earlier. A Customer who never settles (an expired checkout, a NoShow, a
-- rejected IdentityVerification) keeps the provisional deadline, so no
-- record is held without a clock (owner decision, 3 December 2026).
--
-- Erasure ANONYMISES the row rather than deleting it: rental_agreements,
-- payments and the accounting trail (10 years, Act No. 431/2002) still
-- reference it. name/email/phone become '' and erased_at is set. They stay
-- NOT NULL so every existing reader, including the raw-SQL views, keeps
-- reading a string; the check constraint ties the two states together.
--
-- Expand step (D-30): retention_deadline is added nullable and backfilled
-- here, because the code deployed before this migration inserts without
-- it. The NOT NULL contract step follows in a later migration once this
-- code is live (issue raised with this change).

alter table customers add column if not exists retention_deadline timestamptz;
alter table customers add column if not exists erased_at timestamptz;

-- Backfill: 3 years after the latest Settlement of the Customer's
-- RentalAgreements, else 3 years after the Customer was created.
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

alter table customers drop constraint if exists customers_erasure_state_check;
alter table customers add constraint customers_erasure_state_check check (
  (erased_at is null and name <> '' and email <> '' and phone <> '')
  or (erased_at is not null and name = '' and email = '' and phone = '')
);

create index if not exists customers_retention_deadline_idx
  on customers (retention_deadline)
  where erased_at is null;

-- The e-mail address a dispatch went to is the Customer's personal data
-- too; Notification blanks it when the Customer is erased.
alter table notification_dispatches add column if not exists recipient_erased_at timestamptz;
alter table notification_dispatches drop constraint if exists notification_dispatches_recipient_erasure_check;
alter table notification_dispatches add constraint notification_dispatches_recipient_erasure_check check (
  (recipient_erased_at is null and to_address <> '')
  or (recipient_erased_at is not null and to_address = '')
);

-- Widens D-41's job_runs ledger for the daily Customer erasure.
alter table job_runs drop constraint job_runs_job_name_check;
alter table job_runs add constraint job_runs_job_name_check check (
  job_name in (
    'expiry_sweep',
    'evidence_erasure',
    'pickup_reminder_dispatch',
    'return_reminder_dispatch',
    'overdue_reminder_dispatch',
    'database_backup',
    'unconfirmed_identity_evidence_sweep',
    'unconfirmed_condition_report_sweep',
    'tool_recommendation_purge',
    'customer_erasure'
  )
);
