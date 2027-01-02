import { test, expect } from '@playwright/test'
import { FakeBackend } from './fake-backend'
import { openAs, uid } from './helpers'

// Poster / QR / ad visitors: one choice on the landing, no network wait on the tap, and every funnel
// step counted under the visit's tag (Admin › Stats › Promo sources).
const promoTags = (backend: FakeBackend) => backend.rpcCalls.filter(c => c.name === 'log_promo_visit').map(c => c.args.p_src as string)

test('poster visitor: one button, straight into onboarding, each step counted, one guest account', async ({ browser }) => {
  const backend = new FakeBackend()
  const NEW = { id: uid(70) }
  const { page, problems } = await openAs(browser, backend, NEW, { signedIn: false, path: '/?src=poster' })
  const signups: string[] = []
  page.on('request', r => { if (r.url().includes('/auth/v1/signup')) signups.push(page.url()) })

  const open = page.getByRole('link', { name: /Open the map/ }).first()
  await expect(open).toBeVisible()
  await expect(page.getByPlaceholder('you@example.com')).toBeHidden()          // log-in form folded away
  await expect(page.getByRole('button', { name: /Have an account/ })).toBeVisible()
  await expect.poll(() => promoTags(backend)).toContain('poster')

  await open.click()
  await expect(page).toHaveURL(/\/app\?src=poster/)
  expect(signups).toEqual([])                                                  // no account made on the landing
  await expect.poll(() => promoTags(backend)).toContain('poster.tap')

  await expect(page.getByLabel('Step 1 of 2')).toBeVisible()
  await page.getByPlaceholder('Your name or handle').fill('PosterTest')
  await page.getByPlaceholder('Age (18+)').fill('27')
  await page.getByRole('button', { name: /18\+ — let me in/ }).click()
  await expect.poll(() => promoTags(backend)).toContain('poster.named')
  await page.getByRole('button', { name: 'Turn on location' }).click()

  await expect(page.getByText('Map', { exact: true }).last()).toBeVisible()
  await expect.poll(() => backend.t('profiles').find(p => p.id === NEW.id)?.name).toBe('PosterTest')
  expect(signups.length).toBe(1)                                               // the guest account, made at the end of onboarding
  await expect.poll(() => backend.rpcCalls.filter(c => c.name === 'claim_signup_source').map(c => c.args.p_src)).toEqual(['poster'])
  expect(problems).toEqual([])
})

test('poster visitor with an account can still log in from the landing', async ({ browser }) => {
  const backend = new FakeBackend()
  const { page, problems } = await openAs(browser, backend, null, { path: '/?src=poster' })
  await page.getByRole('button', { name: /Have an account/ }).click()
  await expect(page.getByPlaceholder('you@example.com')).toBeVisible()
  await expect(page.getByPlaceholder('you@example.com')).toBeFocused()
  await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Have an account/ })).toBeHidden()
  expect(problems).toEqual([])
})

test('untagged visitor still sees the log-in form, and the guest link opens onboarding', async ({ browser }) => {
  const backend = new FakeBackend()
  const { page, problems } = await openAs(browser, backend, { id: uid(71) }, { signedIn: false, path: '/' })
  await expect(page.getByPlaceholder('you@example.com')).toBeVisible()
  await expect(page.getByRole('button', { name: /Have an account/ })).toBeHidden()
  await page.getByRole('link', { name: /Open the map/ }).first().click()
  await expect(page.getByLabel('Step 1 of 2')).toBeVisible()
  expect(promoTags(backend)).toEqual([])                                       // nothing counted without a tag
  expect(problems).toEqual([])
})
