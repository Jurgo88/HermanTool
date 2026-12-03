// In-memory stand-in for CustomerIdentityComplianceRepository, used by
// customer.test.ts and identity-evidence.test.ts so the domain logic in
// server/contexts/customer-identity-compliance/{customer,identity-evidence}.ts
// is exercised without a database (Part 4 §14.2), mirroring every other
// context's fake-repository.ts.
import type { TenantId } from '../../../../server/contexts/_shared'
import type {
  CustomerIdentityComplianceRepository,
  NewCustomer,
  NewCustomerAccessLink,
  NewIdentityEvidence,
  NewIdentityVerification,
} from '../../../../server/contexts/customer-identity-compliance/repository'
import type {
  Customer,
  CustomerAccessLink,
  IdentityEvidence,
  IdentityEvidenceAccessEvent,
  IdentityVerification,
} from '../../../../server/contexts/customer-identity-compliance/types'

interface State {
  customers: Customer[]
  identityEvidence: IdentityEvidence[]
  accessEvents: IdentityEvidenceAccessEvent[]
  identityVerifications: IdentityVerification[]
  customerAccessLinks: CustomerAccessLink[]
  nextCustomerId: number
  nextEvidenceId: number
  nextAccessEventId: number
  nextVerificationId: number
  nextCustomerAccessLinkId: number
}

export interface FakeCustomerIdentityComplianceRepository extends CustomerIdentityComplianceRepository {
  allCustomers(): Customer[]
  allIdentityEvidence(): IdentityEvidence[]
  allAccessEvents(): IdentityEvidenceAccessEvent[]
  allIdentityVerifications(): IdentityVerification[]
  allCustomerAccessLinks(): CustomerAccessLink[]
}

export function createFakeCustomerIdentityComplianceRepository(): FakeCustomerIdentityComplianceRepository {
  const state: State = {
    customers: [],
    identityEvidence: [],
    accessEvents: [],
    identityVerifications: [],
    customerAccessLinks: [],
    nextCustomerId: 1,
    nextEvidenceId: 1,
    nextAccessEventId: 1,
    nextVerificationId: 1,
    nextCustomerAccessLinkId: 1,
  }

  return {
    allCustomers() {
      return state.customers.map((c) => ({ ...c }))
    },
    allIdentityEvidence() {
      return state.identityEvidence.map((e) => ({ ...e }))
    },
    allAccessEvents() {
      return state.accessEvents.map((e) => ({ ...e }))
    },
    allIdentityVerifications() {
      return state.identityVerifications.map((v) => ({ ...v }))
    },
    allCustomerAccessLinks() {
      return state.customerAccessLinks.map((l) => ({ ...l }))
    },

    async insertCustomer(
      tenantId: TenantId,
      { reservationGroupId, name, email, phone, retentionDeadline }: NewCustomer,
    ) {
      const customer: Customer = {
        id: state.nextCustomerId++,
        tenantId,
        reservationGroupId,
        name,
        email,
        phone,
        createdAt: new Date(),
        retentionDeadline,
        erasedAt: null,
      }
      state.customers.push(customer)
      return { ...customer }
    },

    async getCustomer(tenantId, id) {
      const customer = state.customers.find((c) => c.tenantId === tenantId && c.id === id)
      return customer ? { ...customer } : null
    },

    async getCustomerByReservationGroup(tenantId, reservationGroupId) {
      const customer = state.customers.find(
        (c) => c.tenantId === tenantId && c.reservationGroupId === reservationGroupId,
      )
      return customer ? { ...customer } : null
    },

    async insertIdentityEvidence(tenantId: TenantId, { customerId, objectKey, retentionDeadline }: NewIdentityEvidence) {
      const evidence: IdentityEvidence = {
        id: state.nextEvidenceId++,
        tenantId,
        customerId,
        objectKey,
        retentionDeadline,
        createdAt: new Date(),
        confirmedAt: null,
        erasedAt: null,
      }
      state.identityEvidence.push(evidence)
      return { ...evidence }
    },

    async getIdentityEvidence(tenantId, id) {
      const evidence = state.identityEvidence.find((e) => e.tenantId === tenantId && e.id === id)
      return evidence ? { ...evidence } : null
    },

    async listIdentityEvidenceForCustomer(tenantId, customerId) {
      return state.identityEvidence
        .filter((e) => e.tenantId === tenantId && e.customerId === customerId && e.erasedAt === null)
        .map((e) => ({ ...e }))
    },

    async setIdentityEvidenceRetentionDeadline(tenantId, id, retentionDeadline) {
      const evidence = state.identityEvidence.find(
        (e) => e.tenantId === tenantId && e.id === id && e.erasedAt === null,
      )
      if (!evidence) return null
      evidence.retentionDeadline = retentionDeadline
      return { ...evidence }
    },

    async listIdentityEvidenceWithExpiredRetention(tenantId, now) {
      return state.identityEvidence
        .filter((e) => e.tenantId === tenantId && e.retentionDeadline.getTime() <= now.getTime() && e.erasedAt === null)
        .map((e) => ({ ...e }))
    },

    async markIdentityEvidenceErased(tenantId, id, erasedAt) {
      const evidence = state.identityEvidence.find(
        (e) => e.tenantId === tenantId && e.id === id && e.erasedAt === null,
      )
      if (!evidence) return null
      evidence.erasedAt = erasedAt
      return { ...evidence }
    },

    async confirmIdentityEvidence(tenantId, id, confirmedAt) {
      const evidence = state.identityEvidence.find(
        (e) => e.tenantId === tenantId && e.id === id && e.confirmedAt === null,
      )
      if (!evidence) return null
      evidence.confirmedAt = confirmedAt
      return { ...evidence }
    },

    async listUnconfirmedIdentityEvidenceOlderThan(tenantId, cutoff) {
      return state.identityEvidence
        .filter((e) => e.tenantId === tenantId && e.confirmedAt === null && e.createdAt.getTime() < cutoff.getTime())
        .map((e) => ({ ...e }))
    },

    async insertIdentityEvidenceAccessEvent(tenantId, { identityEvidenceId, operatorId }) {
      const accessEvent: IdentityEvidenceAccessEvent = {
        id: state.nextAccessEventId++,
        tenantId,
        identityEvidenceId,
        operatorId,
        accessedAt: new Date(),
      }
      state.accessEvents.push(accessEvent)
      return { ...accessEvent }
    },

    async insertIdentityVerification(tenantId: TenantId, params: NewIdentityVerification) {
      const base = {
        id: state.nextVerificationId++,
        tenantId,
        customerId: params.customerId,
        identityEvidenceId: params.identityEvidenceId,
        operatorId: params.operatorId,
        occurredAt: new Date(),
      }
      const verification: IdentityVerification =
        params.outcome === 'rejected'
          ? { ...base, outcome: 'rejected', reason: params.reason }
          : { ...base, outcome: 'verified', reason: null }
      state.identityVerifications.push(verification)
      return { ...verification }
    },

    async hasSuccessfulIdentityVerification(tenantId, customerId) {
      return state.identityVerifications.some(
        (v) => v.tenantId === tenantId && v.customerId === customerId && v.outcome === 'verified',
      )
    },

    async insertCustomerAccessLink(tenantId: TenantId, { customerId, tokenHash, expiresAt }: NewCustomerAccessLink) {
      const link: CustomerAccessLink = {
        id: state.nextCustomerAccessLinkId++,
        tenantId,
        customerId,
        tokenHash,
        createdAt: new Date(),
        expiresAt,
        revokedAt: null,
      }
      state.customerAccessLinks.push(link)
      return { ...link }
    },

    async getCustomerAccessLinkByTokenHash(tenantId, tokenHash) {
      const link = state.customerAccessLinks.find((l) => l.tenantId === tenantId && l.tokenHash === tokenHash)
      return link ? { ...link } : null
    },

    async revokeCustomerAccessLinksForCustomer(tenantId, customerId, at) {
      for (const link of state.customerAccessLinks) {
        if (link.tenantId === tenantId && link.customerId === customerId && link.revokedAt === null) {
          link.revokedAt = at
        }
      }
    },

    async extendCustomerRetentionDeadline(tenantId, customerId, deadline) {
      const customer = state.customers.find(
        (c) => c.tenantId === tenantId && c.id === customerId && c.erasedAt === null,
      )
      if (!customer) return null
      if (deadline > customer.retentionDeadline) customer.retentionDeadline = deadline
      return { ...customer }
    },

    async listCustomersWithExpiredRetention(tenantId, now) {
      return state.customers
        .filter((c) => c.tenantId === tenantId && c.erasedAt === null && c.retentionDeadline <= now)
        .map((c) => ({ ...c }))
    },

    async markCustomerErased(tenantId, customerId, at) {
      const customer = state.customers.find(
        (c) => c.tenantId === tenantId && c.id === customerId && c.erasedAt === null,
      )
      if (!customer) return null
      Object.assign(customer, { name: '', email: '', phone: '', erasedAt: at })
      return { ...customer }
    },
  }
}
