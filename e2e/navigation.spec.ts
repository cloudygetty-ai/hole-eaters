import { test, expect } from '@playwright/test'
import { FakeBackend } from './fake-backend'
import { openAs, openProfile, uid } from './helpers'

const ME = { id: uid(61) }, HIM = { id: uid(62) }
const PHOTO = '/brand/logo.webp'

function seed() {
  const b = new FakeBackend()
  b.addProfile({ id: ME.id, name: 'MeTest', photo_url: PHOTO, location: { lat: 40.7515, lng: -73.9885 } })
  b.addProfile({ id: HIM.id, name: 'HimTest', photo_url: PHOTO, location: { lat: 40.7455, lng: -73.9825 } })
  b.insert('matches', { user_a: ME.id, user_b: HIM.id })
  return b
}

test('profile photo opens full screen, zooms, and back closes one layer at a time', async ({ browser }) => {
  const { page, problems } = await openAs(browser, seed(), ME, { stubMap: true })
  await openProfile(page, 'HimTest')
  await page.getByRole('button', { name: "View HimTest's photo" }).click()
  const viewer = page.getByRole('dialog', { name: "HimTest's photo" })
  const img = viewer.getByRole('img')
  await expect(img).toBeVisible()
  const vw = page.viewportSize()!.width
  expect((await img.boundingBox())!.width).toBeGreaterThan(vw * 0.95)
  await img.dblclick()
  await expect.poll(async () => (await img.boundingBox())!.width).toBeGreaterThan(vw * 2)

  await page.goBack()
  await expect(viewer).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Message', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Message', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Nearby', exact: true })).toHaveAttribute('aria-current', 'page')
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Map', exact: true })).toHaveAttribute('aria-current', 'page')
  await expect(page).toHaveURL(/\/app/)
  expect(problems).toEqual([])
})

test('my own photo opens too, and the close button closes it', async ({ browser }) => {
  const { page } = await openAs(browser, seed(), ME, { stubMap: true })
  await page.getByRole('button', { name: 'Me', exact: true }).click()
  await page.getByRole('button', { name: "View MeTest's photo" }).click()
  await page.getByRole('button', { name: 'Close photo' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible()
})

test('back leaves a chat, and closing with buttons leaves no dead back presses', async ({ browser }) => {
  const { page } = await openAs(browser, seed(), ME, { stubMap: true })
  await openProfile(page, 'HimTest')
  await page.getByRole('button', { name: 'Message', exact: true }).click()
  await expect(page.getByPlaceholder('Message…')).toBeVisible()
  await page.goBack()
  await expect(page.getByPlaceholder('Message…')).toHaveCount(0)
  // Open and close with the button, then one back press must go straight to the map
  await openProfile(page, 'HimTest')
  await page.getByRole('button', { name: 'Close profile' }).click()
  await expect.poll(() => page.evaluate(() => history.state?.heDepth ?? 0)).toBe(1)
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Map', exact: true })).toHaveAttribute('aria-current', 'page')
})

test('close button is thumb-sized and stays put when the profile scrolls', async ({ browser }) => {
  const b = seed()
  b.t('profiles').find(p => p.id === HIM.id)!.bio = 'long bio '.repeat(300)
  const { page } = await openAs(browser, b, ME, { stubMap: true })
  await openProfile(page, 'HimTest').catch(() => {}) // Message sits below the long bio
  const close = page.getByRole('button', { name: 'Close profile' })
  const box = (await close.boundingBox())!
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  await page.getByRole('button', { name: 'Message', exact: true }).scrollIntoViewIfNeeded()
  await expect(close).toBeInViewport()
  await close.click()
  await expect(close).toHaveCount(0)
})

test('sign-in screen can be left without replacing the guest session', async ({ browser }) => {
  const { page } = await openAs(browser, seed(), ME, { stubMap: true })
  const signups: string[] = []
  page.on('request', r => { if (r.url().includes('/auth/v1/signup')) signups.push(r.url()) })
  const open = async () => {
    await page.getByRole('button', { name: 'Me', exact: true }).click()
    await page.getByRole('button', { name: '🔐 Save Account' }).click()
    await expect(page.getByText('Sign in to your account')).toBeVisible()
  }
  await open()
  await page.getByRole('button', { name: 'Go back' }).click()
  await open()
  await page.goBack()
  await open()
  await page.getByRole('button', { name: 'Continue as guest' }).click()
  await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible()
  expect(signups).toEqual([])
})

test('back still works after reloading with a profile open', async ({ browser }) => {
  const { page } = await openAs(browser, seed(), ME, { stubMap: true })
  await openProfile(page, 'HimTest')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Map', exact: true })).toHaveAttribute('aria-current', 'page')
  // Back still works on whatever is opened next
  await openProfile(page, 'HimTest')
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Close profile' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Nearby', exact: true })).toHaveAttribute('aria-current', 'page')
})
