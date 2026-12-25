import { test, expect } from '@playwright/test'
import { FakeBackend } from './fake-backend'
import { openAs, openProfile, uid } from './helpers'

const ME = { id: uid(41) }, PARTNER = { id: uid(42) }, THIRD = { id: uid(43) }

function seed() {
  const b = new FakeBackend()
  b.addProfile({ id: ME.id, name: 'MeTest', location: { lat: 40.7515, lng: -73.9885 } })
  b.addProfile({ id: PARTNER.id, name: 'PartnerTest', location: { lat: 40.7455, lng: -73.9825 } })
  b.addProfile({ id: THIRD.id, name: 'ThirdTest', location: { lat: 40.7480, lng: -73.9850 } })
  b.insert('matches', { user_a: ME.id, user_b: PARTNER.id })
  // Mirrors set_available / clear_available / respond_trio in the database
  b.rpc.set_available = (a, user) => {
    const until = new Date(Date.now() + a.p_minutes * 60_000).toISOString()
    Object.assign(b.t('profiles').find(p => p.id === user)!, { cruising_status: a.p_kind, available_until: until })
    return until
  }
  b.rpc.clear_available = (_a, user) => { Object.assign(b.t('profiles').find(p => p.id === user)!, { cruising_status: null, available_until: null }); return null }
  b.rpc.respond_trio = (a, user) => {
    const t = b.t('trio_requests').find(x => x.id === a.p_id)!
    if (user === t.partner_id) t.partner_ok = a.p_accept
    if (user === t.third_id) t.third_ok = a.p_accept
    t.status = t.partner_ok === false || t.third_ok === false ? 'declined' : t.partner_ok && t.third_ok ? 'approved' : 'pending'
    return t.status
  }
  return b
}

test('status is saved with an expiry and can be cleared', async ({ browser }) => {
  const backend = seed()
  const { page, problems } = await openAs(browser, backend, ME)
  await page.getByText('Me', { exact: true }).last().click()
  await page.getByRole('button', { name: '2h', exact: true }).click()
  await page.getByRole('button', { name: 'Hosting now' }).click()
  await expect.poll(() => backend.rpcCalls.find(c => c.name === 'set_available')?.args).toEqual({ p_kind: 'Hosting now', p_minutes: 120 })
  await expect(page.getByText(/1h 5\dm left|2h 0m left/)).toBeVisible()
  await page.getByRole('button', { name: 'Clear status Hosting now' }).click()
  await expect.poll(() => backend.t('profiles').find(p => p.id === ME.id)?.cruising_status).toBeNull()
  expect(problems).toEqual([])
})

test('Available filter shows only people with a live status', async ({ browser }) => {
  const backend = seed()
  Object.assign(backend.t('profiles').find(p => p.id === THIRD.id)!, { cruising_status: 'Come find me', available_until: new Date(Date.now() + 3600_000).toISOString() })
  // Expired status: must not count
  Object.assign(backend.t('profiles').find(p => p.id === PARTNER.id)!, { cruising_status: 'In my car', available_until: new Date(Date.now() - 60_000).toISOString() })
  const { page } = await openAs(browser, backend, ME)
  await page.getByText('Nearby', { exact: true }).last().click()
  await page.getByRole('button', { name: '● Available · 1' }).click()
  await expect(page.getByText('ThirdTest', { exact: true })).toBeVisible()
  await expect(page.getByText('PartnerTest', { exact: true })).toHaveCount(0)
})

test('3-way invite: sent with a partner, both accept, everyone sees it approved', async ({ browser }) => {
  const backend = seed()
  const { page, problems } = await openAs(browser, backend, ME)
  await openProfile(page, 'ThirdTest')
  await page.getByRole('button', { name: 'Invite ThirdTest to a 3-way' }).click()
  await page.getByRole('dialog', { name: 'Invite ThirdTest to a 3-way' }).getByRole('button', { name: 'PartnerTest' }).click()
  await page.getByPlaceholder('Add a note (optional)').fill('Tonight?')
  await page.getByRole('button', { name: 'Send invite' }).click()
  await expect.poll(() => backend.t('trio_requests')[0]).toMatchObject({ initiator_id: ME.id, partner_id: PARTNER.id, third_id: THIRD.id, note: 'Tonight?' })
  const trio = backend.t('trio_requests')[0]
  Object.assign(trio, { status: 'pending', partner_ok: null, third_ok: null, expires_at: new Date(Date.now() + 48 * 3600_000).toISOString() })
  expect(problems).toEqual([])

  // Partner approves from the inbox
  const p2 = await openAs(browser, backend, PARTNER)
  await p2.page.getByText('Inbox', { exact: true }).last().click()
  await expect(p2.page.getByText('Approve ThirdTest?')).toBeVisible()
  await p2.page.getByRole('button', { name: 'I’m in' }).click()
  await expect.poll(() => trio.partner_ok).toBe(true)
  await expect(p2.page.getByText('Waiting on ThirdTest')).toBeVisible()

  // Third accepts → approved
  const p3 = await openAs(browser, backend, THIRD)
  await p3.page.getByText('Inbox', { exact: true }).last().click()
  await expect(p3.page.getByText('MeTest invited you')).toBeVisible()
  await p3.page.getByRole('button', { name: 'I’m in' }).click()
  await expect.poll(() => trio.status).toBe('approved')
  await expect(p3.page.getByText(/Everyone’s in/)).toBeVisible()
})
