import { test, expect } from '@playwright/test'
import { FakeBackend } from './fake-backend'
import { openAs, uid } from './helpers'

const HOST = { id: uid(61), email: 'host61@example.com' }
const GUEST = { id: uid(62) } // anonymous session: rooms are open to everyone

test('Pulse Rooms: a room one person starts is visible to others, and messages go both ways', async ({ browser }) => {
  const backend = new FakeBackend()
  backend.addProfile({ id: HOST.id, name: 'HostTest' })
  backend.addProfile({ id: GUEST.id, name: 'GuestTest' })

  const host = await openAs(browser, backend, HOST, { stubMap: true })
  await host.page.getByRole('button', { name: /Start Pulse Room/ }).click({ timeout: 45_000 })
  await host.page.getByRole('button', { name: '📡 Start Room' }).click()
  await expect.poll(() => backend.t('pulse_rooms').map(r => r.name)).toEqual(["HostTest's Room"])
  const hostBox = host.page.getByPlaceholder('Message the room…')
  await hostBox.fill('anyone around?')
  await hostBox.press('Enter')
  await expect(host.page.getByText('anyone around?')).toBeVisible()

  // The guest never created this room: it has to arrive from the backend
  const guest = await openAs(browser, backend, GUEST, { stubMap: true })
  await guest.page.getByRole('navigation', { name: 'Main navigation' }).getByText('Me', { exact: true }).click()
  await guest.page.getByText("HostTest's Room").click()
  await expect(guest.page.getByText('anyone around?')).toBeVisible()
  const guestBox = guest.page.getByPlaceholder('Message the room…')
  await guestBox.fill('right here')
  await guestBox.press('Enter')

  await expect(host.page.getByText('right here')).toBeVisible()
  expect(backend.rpcCalls.some(c => c.name === 'join_pulse_room' && c.user === GUEST.id)).toBe(true)
})

test('Auto rooms: shows it is crowd-opened, never a head count, warns when the crowd leaves, and people can still start their own', async ({ browser }) => {
  const backend = new FakeBackend()
  backend.addProfile({ id: HOST.id, name: 'HostTest' })
  const auto = (min: number) => new Date(Date.now() + min * 60_000).toISOString()
  backend.insert('pulse_rooms', { name: 'Near Test Bar', color: '#B18A55', creator_id: null, creator_name: '', member_ids: [], expires_at: auto(14), spot_id: uid(90), lat: 40.7495, lng: -73.986 })

  const { page, problems } = await openAs(browser, backend, HOST, { stubMap: true })
  await page.getByRole('button', { name: 'Me', exact: true }).click()
  await expect(page.getByText('Crowd’s here now')).toBeVisible()
  await page.getByText('Near Test Bar').click()
  await expect(page.getByText(/Opened by the crowd/)).toBeVisible()
  await expect(page.getByText(/\d+ (in room|inside)/)).toHaveCount(0)
  await page.getByPlaceholder('Message the room…').fill('who is at the bar')
  await page.getByPlaceholder('Message the room…').press('Enter')
  await expect(page.getByText('who is at the bar')).toBeVisible()

  backend.t('pulse_rooms')[0].expires_at = auto(6) // not renewed
  await expect(page.getByText(/Crowd’s moving on · .* left/)).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Close room' }).click()

  await page.getByRole('button', { name: /Start Pulse Room/ }).click()
  await page.getByRole('button', { name: '📡 Start Room' }).click()
  await expect.poll(() => backend.t('pulse_rooms').map(r => r.name)).toContain("HostTest's Room")
  expect(problems).toEqual([])
})
