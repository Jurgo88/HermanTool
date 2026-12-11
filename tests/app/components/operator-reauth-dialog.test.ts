import { describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import OperatorReauthDialog from '~/components/OperatorReauthDialog.vue'

// #313 (S-23): the prompt that replaces a mid-task redirect to /login.
async function openPrompt(signedInOperatorId: string) {
  registerEndpoint('/api/operators/me', () => ({ id: 'op-1', displayName: 'Juraj' }))
  registerEndpoint('/api/auth/login', {
    method: 'POST',
    handler: () => ({ operatorId: signedInOperatorId, displayName: 'X' }),
  })
  const reauth = useOperatorReauth()
  reauth.state.value.operatorId = 'op-1'
  const dialog = await mountSuspended(OperatorReauthDialog)
  const answer = reauth.request()
  await flushPromises()
  return { dialog, answer, reauth }
}

async function signIn(dialog: Awaited<ReturnType<typeof openPrompt>>['dialog']) {
  await dialog.find('input[type="email"]').setValue('juraj@example.sk')
  await dialog.find('input[type="password"]').setValue('heslo')
  await dialog.find('form').trigger('submit')
  await flushPromises()
}

describe('OperatorReauthDialog (#313, S-23, FR-34)', () => {
  it('answers "same" when the Operator the page belongs to signs in again', async () => {
    const { dialog, answer, reauth } = await openPrompt('op-1')
    await signIn(dialog)
    await expect(answer).resolves.toBe('same')
    expect(reauth.state.value.open).toBe(false)
  })

  it('answers "other" when someone else signs in, so the page reloads', async () => {
    const { dialog, answer } = await openPrompt('op-2')
    await signIn(dialog)
    await expect(answer).resolves.toBe('other')
  })

  it('answers "cancelled" from the explicit go-to-sign-in action', async () => {
    const { dialog, answer } = await openPrompt('op-1')
    const toLogin = dialog.findAll('button').find((b) => b.text() === 'Prejsť na prihlásenie')
    await toLogin!.trigger('click')
    await expect(answer).resolves.toBe('cancelled')
  })

  it('shares one answer between concurrent requests', async () => {
    const { dialog, answer, reauth } = await openPrompt('op-1')
    const second = reauth.request()
    await signIn(dialog)
    await expect(answer).resolves.toBe('same')
    await expect(second).resolves.toBe('same')
  })
})
