import { signOutCustomer } from '../../../utils/customer-session'

// D-82: signs the Customer out of their CustomerProfile in this browser.
export default defineEventHandler(async (event) => {
  await signOutCustomer(event)
  return { signedOut: true }
})
