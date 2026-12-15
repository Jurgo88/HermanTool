// Customer Identity & Compliance [MVP] — owns Customer, IdentityVerification,
// IdentityEvidence, and RetentionDeadline. Deliberately isolated because
// this data has a different legal lifecycle from everything around it.
// Part 1 §4; D-06, D-11.
//
// Dependency direction (Part 1 §4 context map): upstream of Handover &
// Possession. Must never import it. Also never imports Availability &
// Reservation, even though Customer creation and IdentityEvidence
// submission are both triggered by facts that context owns
// (ReservationGroup existing, ReservationGroup Confirmed) — those facts
// are supplied by the caller (a route composing both published
// interfaces), never read directly (D-02).
//
// Every Customer and IdentityEvidence is an aggregate root and carries
// `tenantId: TenantId` (D-01, P2). IdentityEvidence always carries a
// RetentionDeadline, set at creation, never absent (P7, D-11) — see
// ./identity-evidence.ts for the window (D-61).
//
// Currently implements Customer creation (D-14), IdentityEvidence
// submission mechanics (D-06, D-27, NFR-06, FR-11; issue #29),
// IdentityVerification at the counter (D-15, FR-14, FR-15, W3; issue
// #30), the tokenised self-service link (D-23, FR-39; issue #31), and
// retention re-anchoring plus scheduled erasure (D-11, D-36, FR-12,
// FR-16, W10; issue #32). Re-read CLAUDE.md KNOWN GAPS F6
// (Customer-record retention has no RetentionDeadline of its own — issue
// #34, not resolved here) before extending this context further.
export type {
  Customer,
  CustomerAccessLink,
  IdentityEvidence,
  IdentityEvidenceAccessEvent,
  IdentityVerification,
  IdentityVerificationOutcome,
} from './types'

export {
  CustomerAlreadyExistsForGroupError,
  CustomerIdentityComplianceError,
  CustomerNotFoundError,
  IdentityEvidenceCustomerMismatchError,
  IdentityEvidenceErasedError,
  IdentityEvidenceNotFoundError,
  IdentityVerificationReasonRequiredError,
  InvalidCustomerDetailsError,
  ReservationGroupNotConfirmedError,
  RetentionWindowNotConfiguredError,
} from './types'

export type {
  CustomerIdentityComplianceRepository,
  NewCustomer,
  NewCustomerAccessLink,
  NewIdentityEvidence,
  NewIdentityVerification,
} from './repository'
export { createPostgresCustomerIdentityComplianceRepository } from './repository'

export type { IdentityEvidenceStorageGateway, ObjectStat } from './r2-gateway'
export { createR2IdentityEvidenceGateway } from './r2-gateway'

export { createCustomer } from './customer'
export type { ContactDetails } from './contact'
export type { MarketingConsentEvent, MarketingConsentRepository } from './marketing-consent'
export {
  MarketingConsentVersionMismatchError,
  countActiveMarketingConsents,
  createPostgresMarketingConsentRepository,
  eraseWithdrawnMarketingConsents,
  isConsentActive,
  issueMarketingUnsubscribeToken,
  recordCheckoutMarketingConsent,
  withdrawMarketingConsent,
} from './marketing-consent'
export {
  OnSitePaymentLimitReachedError,
  MAX_ACTIVE_ON_SITE_GROUPS_PER_CONTACT,
  assertOnSiteGroupLimitForContact,
  contactsMatch,
  normaliseEmail,
  normalisePhone,
} from './contact'
export type { ConfirmIdentityEvidenceUploadOutcome } from './identity-evidence'
export {
  computeRetentionDeadline,
  confirmIdentityEvidenceUpload,
  generateIdentityEvidenceReadUrl,
  requestIdentityEvidenceUpload,
  RETENTION_WINDOW_DAYS,
  sweepUnconfirmedIdentityEvidence,
} from './identity-evidence'
export {
  hasSuccessfulIdentityVerification,
  recordIdentityVerification,
} from './identity-verification'
export {
  issueCustomerAccessLink,
  resolveCustomerAccessLink,
  revokeCustomerAccessLinksForCustomer,
} from './customer-access-link'
export type { EraseExpiredCustomersParams, EraseExpiredCustomersResult } from './retention'
export {
  CUSTOMER_RETENTION_YEARS,
  computeCustomerRetentionDeadline,
  eraseExpiredCustomers,
  eraseExpiredIdentityEvidence,
  reanchorCustomerRetentionDeadlineAtLoss,
  reanchorRetentionDeadlineForCustomer,
} from './retention'

// D-82: the optional CustomerProfile.
export type {
  CustomerProfile,
  CustomerProfileAddress,
  CustomerProfileRepository,
} from './customer-profile'
export {
  CustomerProfileAddressLimitError,
  CustomerProfileAddressNotFoundError,
  CustomerProfileNotFoundError,
  InvalidCustomerProfileError,
  MAX_PROFILE_ADDRESSES,
  addCustomerProfileAddress,
  createPostgresCustomerProfileRepository,
  deleteCustomerProfileAddress,
  ensureCustomerProfile,
  profileMarketingConsent,
  setProfileMarketingConsent,
  updateCustomerProfileAddress,
  updateCustomerProfileDetails,
} from './customer-profile'
