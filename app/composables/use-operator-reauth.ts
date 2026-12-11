// S-23, #313: "Session expiry surfaces as a clear re-authentication prompt,
// not a redirect mid-task." One prompt (OperatorReauthDialog, in the admin
// and counter layouts) shared by every page; concurrent 401s wait on the
// same answer.
import { loginLocation } from '~/utils/operator-redirect'
import { isSignInExpired, reauthMode } from '~/utils/operator-auth-error'

export type ReauthAnswer = 'same' | 'other' | 'cancelled'
export type AuthErrorOutcome = 'unhandled' | 'redirected' | 'reauthenticated'

interface ReauthState {
  open: boolean
  // The Operator this page was built for (OperatorBar or the dialog itself).
  operatorId: string | null
  // A navigation is loading the next page (operator-navigation.client.ts).
  navigating: boolean
}

// Browser-only: the prompt is never opened on the server.
let waiting: ((answer: ReauthAnswer) => void)[] = []

export function useOperatorReauth() {
  const state = useState<ReauthState>('operator-reauth', () => ({
    open: false,
    operatorId: null,
    navigating: false,
  }))

  function request(): Promise<ReauthAnswer> {
    state.value.open = true
    return new Promise((resolve) => waiting.push(resolve))
  }

  function settle(answer: ReauthAnswer) {
    state.value.open = false
    const resolvers = waiting
    waiting = []
    for (const resolve of resolvers) resolve(answer)
  }

  return { state, request, settle }
}

// Call in setup; use the returned function in any catch block:
//   if ((await handleAuthError(err)) !== 'unhandled') return
// 'reauthenticated' means the same Operator signed in again: the page keeps
// its state and the Operator repeats the action — nothing is replayed, the
// browser never declares a transition the server has not confirmed.
export function useOperatorAuthError() {
  const nuxtApp = useNuxtApp()
  const route = useRoute()
  const reauth = useOperatorReauth()

  async function toLogin() {
    await nuxtApp.runWithContext(() => navigateTo(loginLocation(route.fullPath)))
  }

  return async function handleAuthError(err: unknown): Promise<AuthErrorOutcome> {
    if (!isSignInExpired(err)) return 'unhandled'

    const mode = reauthMode({
      server: import.meta.server,
      hydrating: nuxtApp.isHydrating === true,
      navigating: reauth.state.value.navigating,
    })
    if (mode === 'redirect') {
      await toLogin()
      return 'redirected'
    }

    const answer = await reauth.request()
    if (answer === 'same') return 'reauthenticated'
    if (answer === 'other') {
      reloadNuxtApp({ force: true })
      return 'redirected'
    }
    await toLogin()
    return 'redirected'
  }
}
