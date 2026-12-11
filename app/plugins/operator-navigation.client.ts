// S-23, #313: a 401 while the next page is loading is a navigation, not a
// task in progress — useOperatorAuthError redirects instead of prompting.
export default defineNuxtPlugin((nuxtApp) => {
  const { state } = useOperatorReauth()
  nuxtApp.hook('page:start', () => {
    state.value.navigating = true
  })
  nuxtApp.hook('page:finish', () => {
    state.value.navigating = false
  })
})
