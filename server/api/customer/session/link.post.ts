import { z } from 'zod'
import { requestCustomerSignInLink } from '../../../utils/customer-session'

const bodySchema = z.object({ email: z.string().trim().email().max(254) })

// D-82: "send me a sign-in link". The same answer whatever happens — it
// never tells whether the e-mail is known (no enumeration).
export default defineEventHandler(async (event) => {
  const parsed = bodySchema.safeParse(await readBody(event))
  if (!parsed.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid e-mail.',
      data: { code: 'InvalidEmailError' },
    })
  }
  await requestCustomerSignInLink(event, parsed.data.email)
  return { sent: true }
})
