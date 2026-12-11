import { useRuntimeConfig } from '#imports'
import { createDatabaseClient } from '../../utils/db'
import { isErasureStale } from '../../utils/admin-attention'
import { getJobRunStatuses } from '../../utils/job-run-ledger'
import { requireOperator } from '../../utils/operator-session'

// FR-40 (Must)/FR-44 (Should), D-41: the owner-visible read side of the
// job-run ledger. Not under server/api/<context>/ because this isn't
// owned by any bounded context (D-41: "platform housekeeping, not a
// domain event") -- server/api/admin/ groups surfaces like this one,
// mirroring app/pages/admin/'s own naming.
export default defineEventHandler(async (event) => {
  const operator = await requireOperator(event)
  const config = useRuntimeConfig(event)
  const sql = createDatabaseClient(config.databaseUrl)

  try {
    const statuses = await getJobRunStatuses(sql, operator.tenantId)
    // #315: the staleness rule lives on the server (no date arithmetic in
    // the browser); S-21 and the OperatorBar dot read the same answer.
    return { statuses, erasureStale: isErasureStale(statuses, new Date()) }
  } finally {
    await sql.end()
  }
})
