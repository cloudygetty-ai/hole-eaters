import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { FakeBackend } from './fake-backend'
import { CSP, openAs, uid } from './helpers'

// The app as an installed app: install sheet, unread badge on the icon, Home Screen shortcuts, manifest.

const ME = { id: uid(61) }
const HIM = { id: uid(62) }
const SHEET = 'Add Hole Eaters to your Home Screen'
const GHOST_BANNER = /Ghost Mode — invisible on map/
// iOS 26 Safari: the OS number in the user agent is frozen at 18.x, Version/26 is Safari's own
const IOS26_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'

function seed() {
  const b = new FakeBackend()
  b.addProfile({ id: ME.id, name: 'IconTester', location: { lat: 40.7484, lng: -73.9857 } })
  b.addProfile({ id: HIM.id, name: 'HimTest', location: { lat: 40.749, lng: -73.985 } })
  return b
}
const myGhost = (b: FakeBackend) => b.t('profiles').find(p => p.id === ME.id)?.ghost

async function newContext(browser: import('@playwright/test').Browser, backend: FakeBackend, opts: { userAgent?: string } = {}) {
  const context = await browser.newContext(opts)
  await backend.attach(context, ME, { csp: CSP })
  return context
}

/** Records what the app puts on its icon (navigator.setAppBadge / clearAppBadge). */
async function recordBadge(context: BrowserContext) {
  await context.addInitScript(() => {
    const w = window as unknown as { __badge: number | null }
    w.__badge = null
    Object.defineProperty(navigator, 'setAppBadge', { configurable: true, value: async (n?: number) => { w.__badge = n ?? 0 } })
    Object.defineProperty(navigator, 'clearAppBadge', { configurable: true, value: async () => { w.__badge = 0 } })
  })
}
const badge = (page: Page) => page.evaluate(() => (window as unknown as { __badge: number | null }).__badge)

/** A second visit with nothing snoozed, so the install sheet asks (attach() snoozes it for every other test). */
async function secondVisit(context: BrowserContext) {
  await context.addInitScript(() => {
    localStorage.removeItem('he_install_snooze_until')
    if (!sessionStorage.getItem('he_visits')) localStorage.setItem('he_visits', '1')
  })
}
const snoozeDays = (page: Page) => page.evaluate(() => (Number(localStorage.getItem('he_install_snooze_until')) - Date.now()) / 864e5)

test('unread chats show on the app icon and clear once the chat is open', async ({ browser }) => {
  const backend = seed()
  const match = backend.insert('matches', { user_a: ME.id, user_b: HIM.id })
  backend.insert('messages', { match_id: match.id, sender_id: HIM.id, content: 'hey', read_at: null })
  const context = await newContext(browser, backend)
  await recordBadge(context)
  const page = await context.newPage()
  await page.goto('/app')
  await expect.poll(() => badge(page)).toBe(1)

  await page.getByText('Inbox', { exact: true }).last().click()
  await page.getByText('HimTest', { exact: true }).filter({ visible: true }).first().click()
  await expect.poll(() => badge(page)).toBe(0)
})

test('"Go ghost" shortcut turns Ghost Mode on and saves it; a reload doesn\'t repeat it', async ({ browser }) => {
  const backend = seed()
  const { page, problems } = await openAs(browser, backend, ME, { path: '/app?tab=map&ghost=1' })
  await expect(page.getByText(GHOST_BANNER)).toBeVisible({ timeout: 30_000 })
  await expect.poll(() => myGhost(backend)).toBe(true)
  expect(new URL(page.url()).searchParams.has('ghost')).toBe(false)

  await page.getByRole('button', { name: 'Reveal', exact: true }).click()
  await expect.poll(() => myGhost(backend)).toBe(false)
  const profileLoaded = page.waitForResponse(r => r.url().includes('/rest/v1/profiles') && r.request().method() === 'GET')
  await page.reload()
  await profileLoaded
  await expect(page.getByRole('button', { name: 'Enable Ghost Mode' })).toBeVisible()
  await page.waitForTimeout(1000) // the shortcut would apply right after the profile loads
  await expect(page.getByText(GHOST_BANNER)).toHaveCount(0)
  expect(myGhost(backend)).toBe(false)
  expect(problems).toEqual([])
})

test('manifest: shortcuts open real screens and every icon loads', async ({ browser, request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest.shortcuts.map((s: { name: string; url: string }) => [s.name, s.url])).toEqual([
    ['Open map', '/app?tab=map'], ['Go ghost', '/app?tab=map&ghost=1'], ['Chats', '/app?tab=inbox'],
  ])
  const icons: string[] = [
    ...manifest.icons.map((i: { src: string }) => i.src),
    ...manifest.shortcuts.flatMap((s: { icons: { src: string }[] }) => s.icons.map(i => i.src)),
    '/icons/badge-96.png', '/icons/apple-touch-icon.png',
  ]
  for (const src of icons) {
    const res = await request.get(src)
    expect(res.ok(), src).toBe(true)
    expect(res.headers()['content-type'], src).toContain('image/png')
  }

  const { page } = await openAs(browser, seed(), ME, { path: '/app?tab=inbox' })
  await expect(page.getByText('💬 Messages')).toBeVisible({ timeout: 30_000 })
})

test('Android: the install sheet uses the browser\'s install prompt, then stops asking', async ({ browser }) => {
  const backend = seed()
  const context = await newContext(browser, backend)
  await secondVisit(context)
  const page = await context.newPage()
  await page.goto('/app')
  await expect(page.getByRole('button', { name: 'Go Live' })).toBeVisible({ timeout: 30_000 })
  await page.evaluate(() => {
    const w = window as unknown as { __prompted: number }
    w.__prompted = 0
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => { w.__prompted++ },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    })
    window.dispatchEvent(e)
  })
  const sheet = page.getByRole('dialog', { name: SHEET })
  await expect(sheet).toBeVisible({ timeout: 25_000 })
  await sheet.getByRole('button', { name: 'Install the app' }).click()
  await expect(sheet).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1)
  expect(await snoozeDays(page)).toBeGreaterThan(300)
})

test('iPhone on iOS 26: the install sheet points to ⋯, then Share, then Add to Home Screen', async ({ browser }) => {
  const backend = seed()
  const context = await newContext(browser, backend, { userAgent: IOS26_SAFARI })
  await secondVisit(context)
  const page = await context.newPage()
  await page.goto('/app')
  const sheet = page.getByRole('dialog', { name: SHEET })
  await expect(sheet).toBeVisible({ timeout: 40_000 })
  await expect(sheet.getByText('next to the address bar')).toBeVisible()
  await expect(sheet.getByText(/Leave “Open as Web App” on/)).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Install the app' })).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Remind me later' }).last().click()
  await expect(sheet).toHaveCount(0)
  expect(await snoozeDays(page)).toBeGreaterThan(2)
})
