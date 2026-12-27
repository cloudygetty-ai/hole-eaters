import { test, expect } from '@playwright/test'
import { FakeBackend } from './fake-backend'
import { openAs, uid } from './helpers'

const ME = { id: uid(51) }
const OTHER = uid(52)
const HERE = { lat: 40.7484, lng: -73.9857 }

function seed() {
  const b = new FakeBackend()
  b.addProfile({ id: ME.id, name: 'GlowTester', location: HERE })
  b.addProfile({ id: OTHER, name: 'Glower', location: HERE })
  b.insert('glows', { author_id: OTHER, lat: HERE.lat + 0.002, lng: HERE.lng, mood: 'party', note: 'here for the DJ', strength: 0.9 })
  return b
}

test("someone's glow: felt this stays anonymous, reveal sends a like, author never reaches the page", async ({ browser }) => {
  const backend = seed()
  const { page, problems } = await openAs(browser, backend, ME, { stubMap: true })
  const pin = page.getByRole('button', { name: 'Glow: Out tonight' })
  await expect(pin).toBeVisible({ timeout: 45_000 })
  const glowsCall = await page.waitForResponse(r => r.url().includes('/rpc/glows_in_view'))
  expect(JSON.stringify(await glowsCall.json())).not.toContain(OTHER)
  await pin.click()
  const sheet = page.getByRole('dialog', { name: 'Glow: Out tonight' })
  await expect(sheet.getByText('here for the DJ')).toBeVisible()
  await sheet.getByRole('button', { name: '✨ Felt this' }).click()
  await expect(sheet.getByRole('button', { name: '✓ Felt this' })).toBeDisabled()
  expect(backend.t('likes')).toHaveLength(0)
  await sheet.getByRole('button', { name: '👋 Let them know it was me' }).click()
  await expect(sheet.getByRole('button', { name: '✓ They know it was you' })).toBeVisible()
  expect(backend.t('likes').map(l => [l.from_user, l.to_user])).toEqual([[ME.id, OTHER]])
  expect(problems).toEqual([])
})

test('leave a glow at my location: mood, contact info blocked, then it shows as mine and can come down', async ({ browser }) => {
  const backend = seed()
  const { page } = await openAs(browser, backend, ME, { stubMap: true })
  await expect(page.getByRole('button', { name: 'Glow: Out tonight' })).toBeVisible({ timeout: 45_000 })
  await page.getByRole('button', { name: 'Leave a glow' }).click()
  const sheet = page.getByRole('dialog', { name: 'Leave a glow' })
  await expect(sheet.getByRole('button', { name: 'Leave glow' })).toBeDisabled()
  await sheet.getByRole('radio', { name: '🌙 Chilling' }).click()
  await sheet.getByLabel('Glow note').fill('text me 555-123-4567')
  await expect(sheet.getByText('No phone numbers or links in glows.')).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Leave glow' })).toBeDisabled()
  await sheet.getByLabel('Glow note').fill('Rooftop is quiet tonight')
  await sheet.getByRole('radio', { name: '3h' }).click()
  await sheet.getByRole('button', { name: 'Leave glow' }).click()
  await expect.poll(() => backend.t('glows').filter(g => g.author_id === ME.id).length).toBe(1)
  const mine = backend.t('glows').find(g => g.author_id === ME.id)!
  expect(mine).toMatchObject({ mood: 'chill', note: 'Rooftop is quiet tonight', hours: 3 })
  expect(Math.abs(mine.lat - HERE.lat)).toBeLessThan(0.01)
  await page.getByRole('button', { name: 'Glow: Chilling (yours)' }).click()
  const own = page.getByRole('dialog', { name: 'Glow: Chilling' })
  await expect(own.getByText('Nobody has felt this yet.')).toBeVisible()
  await own.getByRole('button', { name: 'Take it down' }).click()
  await expect(page.getByRole('button', { name: 'Glow: Chilling (yours)' })).toHaveCount(0)
  expect(backend.t('glows').filter(g => g.author_id === ME.id)).toHaveLength(0)
})

test("someone's glow: report goes to moderators without naming the author to me, and the glow leaves my map", async ({ browser }) => {
  const backend = seed()
  const { page, problems } = await openAs(browser, backend, ME, { stubMap: true })
  const pin = page.getByRole('button', { name: 'Glow: Out tonight' })
  await expect(pin).toBeVisible({ timeout: 45_000 })
  await pin.click()
  await page.getByRole('dialog', { name: 'Glow: Out tonight' }).getByRole('button', { name: '🚩 Report or hide this glow' }).click()
  const safety = page.getByRole('dialog', { name: 'Report or hide this glow' })
  await safety.getByRole('button', { name: '🚩 Report this glow' }).click()
  await safety.getByLabel('Additional details').fill('aimed at me')
  const reportCall = page.waitForResponse(r => r.url().includes('/rpc/report_anon_post'))
  await safety.getByRole('button', { name: 'Submit Report' }).click()
  expect(JSON.stringify(await (await reportCall).json())).not.toContain(OTHER)
  await expect(safety.getByText("Only our moderators see reports. You won't see this glow again.")).toBeVisible()
  expect(backend.t('reports')).toHaveLength(1)
  expect(backend.t('reports')[0]).toMatchObject({ reporter_id: null, reported_id: OTHER, reason: 'harassment' })
  await expect(pin).toHaveCount(0, { timeout: 10_000 })
  expect(problems).toEqual([])
})

test("someone's glow: hide removes it for me only, with no report", async ({ browser }) => {
  const backend = seed()
  const { page } = await openAs(browser, backend, ME, { stubMap: true })
  const pin = page.getByRole('button', { name: 'Glow: Out tonight' })
  await expect(pin).toBeVisible({ timeout: 45_000 })
  await pin.click()
  await page.getByRole('dialog', { name: 'Glow: Out tonight' }).getByRole('button', { name: '🚩 Report or hide this glow' }).click()
  await page.getByRole('dialog', { name: 'Report or hide this glow' }).getByRole('button', { name: '🙈 Hide this glow' }).click()
  await expect(pin).toHaveCount(0, { timeout: 10_000 })
  expect(backend.t('glow_hides').map(h => h.user_id)).toEqual([ME.id])
  expect(backend.t('reports')).toHaveLength(0)
})
