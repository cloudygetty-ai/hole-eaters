import { test, expect } from '@playwright/test'
import { FakeBackend } from './fake-backend'
import { openAs, uid } from './helpers'

const ME = { id: uid(41), email: 'me41@example.com' } // global chat needs an account
const GUEST = { id: uid(42) } // no email = anonymous session

for (const device of [{ name: 'iPhone-size', width: 390, height: 664 }, { name: 'small phone', width: 360, height: 560 }]) {
  test(`The Buffet: message box visible and usable (${device.name})`, async ({ browser }) => {
    const backend = new FakeBackend()
    backend.addProfile({ id: ME.id, name: 'MeTest' })
    const { page, problems } = await openAs(browser, backend, ME)
    await page.setViewportSize({ width: device.width, height: device.height })
    await page.getByText('The Buffet', { exact: true }).last().click()
    const box = page.getByPlaceholder('say something filthy...')
    await expect(box).toBeVisible()
    // Not hidden behind the tab bar: the element actually under the box's center is the box
    const onTop = await box.evaluate(el => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el })
    expect(onTop).toBe(true)
    await box.fill('hello The Buffet')
    await box.press('Enter')
    await expect.poll(() => backend.t('global_messages').map(m => m.content)).toContain('hello The Buffet')
    await expect(page.getByText('hello The Buffet')).toBeVisible()
    expect(problems).toEqual([])
  })
}

test('The Buffet: sessions without an account see the create-account gate', async ({ browser }) => {
  const backend = new FakeBackend()
  backend.addProfile({ id: GUEST.id, name: 'GuestTest' })
  const { page, problems } = await openAs(browser, backend, GUEST)
  await page.getByText('The Buffet', { exact: true }).last().click()
  await expect(page.getByText('The Buffet is members-only.')).toBeVisible()
  await expect(page.getByPlaceholder('say something filthy...')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Keep my spot' })).toBeVisible()
  expect(problems).toEqual([])
})

test('The Buffet: a ghost post can be reported without revealing who wrote it, then it is hidden', async ({ browser }) => {
  const backend = new FakeBackend()
  const GHOSTER = uid(43)
  backend.addProfile({ id: ME.id, name: 'MeTest' })
  backend.addProfile({ id: GHOSTER, name: 'Ghoster' })
  backend.rpc.post_global_message({ p_content: 'nasty ghost line', p_ghost: true }, GHOSTER)
  const { page, problems } = await openAs(browser, backend, ME)
  await page.getByText('The Buffet', { exact: true }).last().click()
  await expect(page.getByText('nasty ghost line')).toBeVisible()
  await page.getByRole('button', { name: 'Report or hide this ghost post' }).click()
  const safety = page.getByRole('dialog', { name: 'Report or hide this ghost post' })
  await safety.getByRole('button', { name: '🚩 Report this ghost post' }).click()
  const reportCall = page.waitForResponse(r => r.url().includes('/rpc/report_anon_post'))
  await safety.getByRole('button', { name: 'Submit Report' }).click()
  expect(JSON.stringify(await (await reportCall).json())).not.toContain(GHOSTER)
  await expect(page.getByText('nasty ghost line')).toHaveCount(0, { timeout: 5_000 })
  expect(backend.t('reports')).toHaveLength(1)
  expect(backend.t('reports')[0]).toMatchObject({ reporter_id: null, reported_id: GHOSTER })
  expect(problems).toEqual([])
})
