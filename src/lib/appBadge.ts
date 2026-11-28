// Unread chat count on the installed app's icon (Badging API).
// Shows on installed apps in Android Chrome, desktop Chrome/Edge, and iPhone/iPad (iOS 16.4+, once
// notifications are allowed). Everywhere else these calls are no-ops.
//
// public/sw-push.js bumps the same count when a chat push arrives while the app is closed. Neither side can
// read the badge back, so the count lives in Cache Storage, which the page and the service worker share.
// Keep BADGE_CACHE and BADGE_KEY in step with sw-push.js.

const BADGE_CACHE = 'he-badge'
const BADGE_KEY = '/__he-badge-count'

type BadgeApi = { setAppBadge(contents?: number): Promise<void>; clearAppBadge(): Promise<void> }

/** Shows `count` on the app icon (0 clears it) and records it for the service worker. Never throws. */
export async function setUnreadBadge(count: number): Promise<void> {
  if (!('setAppBadge' in navigator)) return
  const nav = navigator as unknown as BadgeApi
  const n = Math.max(0, Math.floor(count))
  try {
    if (n > 0) await nav.setAppBadge(n)
    else await nav.clearAppBadge()
  } catch { /* not installed, or notifications not allowed: the icon just has no badge */ }
  try {
    const cache = await caches.open(BADGE_CACHE)
    await cache.put(BADGE_KEY, new Response(String(n)))
  } catch { /* no Cache Storage (private mode): the next push starts from 1 */ }
}
