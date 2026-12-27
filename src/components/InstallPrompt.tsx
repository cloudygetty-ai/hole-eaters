import { useBackClose } from '../lib/backStack'
import { useEffect, useState } from 'react'
import { onInAppNotification } from '../lib/push'

// Reminds people to add Hole Eaters to their Home Screen, the only way iPhone delivers notifications to a web app.
// iPhone has no install API, so it gets step-by-step instructions; Android and desktop Chrome/Edge use the
// browser's own install prompt when it's offered.

type Platform = 'ios-safari' | 'ios-other' | 'in-app' | 'android' | 'desktop'
interface Device {
  platform: Platform
  ipad: boolean
  /** Safari 26 (iOS 26) moved Share behind the ⋯ button next to the address bar. */
  safariUnderMore: boolean
}
type InstallEvent = { prompt: () => Promise<void> | void; userChoice: Promise<{ outcome: string }> }

export interface InstallTheme { accent: string; surface: string; surf3: string; border: string; text: string; muted: string; dim: string }

const SNOOZE_KEY = 'he_install_snooze_until'
const VISITS_KEY = 'he_visits'
const DAY = 24 * 60 * 60 * 1000

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

function detectDevice(): Device {
  const ua = navigator.userAgent
  const ipad = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const ios = ipad || /iPhone|iPod/.test(ua)
  // iOS 26 froze the OS number in the user agent at 18.x; Safari's own Version/ number is the reliable one.
  const safariMajor = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0)
  const platform: Platform =
    /FBAN|FBAV|Instagram|Snapchat|TikTok|Twitter|Line\/|GSA\/|Grindr/i.test(ua) ? 'in-app'
    : ios ? (/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? 'ios-other' : 'ios-safari')
    : /Android/i.test(ua) ? 'android'
    : 'desktop'
  return { platform, ipad, safariUnderMore: platform === 'ios-safari' && !ipad && safariMajor >= 26 }
}

function snoozed(): boolean {
  try { return Number(localStorage.getItem(SNOOZE_KEY) ?? 0) > Date.now() } catch { return false }
}
/** Counts sessions (not reloads). Returns the count including this one. */
function countVisit(): number {
  try {
    if (sessionStorage.getItem(VISITS_KEY)) return Number(localStorage.getItem(VISITS_KEY) ?? 1)
    const n = Number(localStorage.getItem(VISITS_KEY) ?? 0) + 1
    localStorage.setItem(VISITS_KEY, String(n)); sessionStorage.setItem(VISITS_KEY, '1')
    return n
  } catch { return 1 }
}
function snooze(days: number) {
  try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + days * DAY)) } catch { /* private mode */ }
}

const ShareIcon = ({ color }: { color: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 3v12" /><path d="M8 7l4-4 4 4" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </svg>
)
const AddIcon = ({ color }: { color: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" aria-hidden>
    <rect x="3" y="3" width="18" height="18" rx="4" /><path d="M12 8v8M8 12h8" />
  </svg>
)
const MoreIcon = ({ color }: { color: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill={color} aria-hidden>
    <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
  </svg>
)

/**
 * Bottom-sheet reminder, asked at a good moment instead of on arrival: the first in-app like, tap or
 * message, or `delayMs` into a second visit. Never when installed or snoozed; on desktop only when the
 * browser offers its install prompt.
 * `open` forces it open (e.g. from the Notifications row); `onClose` fires when it closes.
 */
export function InstallPrompt({ theme: t, delayMs = 12000, open, onClose }: { theme: InstallTheme; delayMs?: number; open?: boolean; onClose?: () => void }) {
  const [{ platform, ipad, safariUnderMore }] = useState<Device>(detectDevice)
  const [visits] = useState(countVisit)
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const offered = (e: Event) => { e.preventDefault(); setInstallEvent(e as unknown as InstallEvent) }
    // Installed from the browser's own menu or our button: never ask again.
    const installed = () => { snooze(365); setInstallEvent(null); setVisible(false) }
    window.addEventListener('beforeinstallprompt', offered)
    window.addEventListener('appinstalled', installed)
    return () => { window.removeEventListener('beforeinstallprompt', offered); window.removeEventListener('appinstalled', installed) }
  }, [])

  // Desktop has nothing to show unless the browser can install the app in one click.
  const canAsk = platform !== 'desktop' || installEvent !== null
  useEffect(() => {
    if (isStandalone() || !canAsk || snoozed()) return
    // Someone just tapped/liked/messaged: the moment the value of alerts is obvious. Let the toast land first.
    let momentTimer: ReturnType<typeof setTimeout> | undefined
    const stop = onInAppNotification(() => { if (!snoozed()) momentTimer ??= setTimeout(() => setVisible(true), 4500) })
    const visitTimer = visits >= 2 ? setTimeout(() => setVisible(true), delayMs) : undefined
    return () => { stop(); clearTimeout(momentTimer); clearTimeout(visitTimer) }
  }, [canAsk, visits, delayMs])

  useEffect(() => { if (open && !isStandalone()) setVisible(true) }, [open])

  const close = (days: number) => { snooze(days); setVisible(false); onClose?.() }
  useBackClose(() => close(3), visible)
  if (!visible) return null

  // The browser's prompt can only be shown once per event, so drop it whatever the answer.
  const install = async () => {
    if (!installEvent) return
    await installEvent.prompt()
    const { outcome } = await installEvent.userChoice
    setInstallEvent(null)
    close(outcome === 'accepted' ? 365 : 3)
  }

  const step = (n: number, icon: React.ReactNode, title: React.ReactNode, sub?: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0' }}>
      <div style={{ width: 26, height: 26, borderRadius: '50%', background: `${t.accent}22`, color: t.accent, fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{n}</div>
      <div style={{ width: 38, height: 38, borderRadius: 10, background: t.surf3, border: `1px solid ${t.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{icon}</div>
      <div>
        <div style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{title}</div>
        {sub && <div style={{ fontSize: 12, color: t.dim, marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  )
  const hl = (s: string) => <span style={{ color: t.accent }}>{s}</span>
  const appIcon = <img src="/icons/icon-192.png" alt="" width={30} height={30} style={{ borderRadius: 7 }} />
  const installButton = (
    <button onClick={() => void install()}
      style={{ width: '100%', marginTop: 8, padding: '14px', borderRadius: 14, background: t.accent, color: '#fff', fontWeight: 800, fontSize: 15 }}>
      Install the app
    </button>
  )
  const openStep = (n: number) => step(n, appIcon, 'Open Hole Eaters from your Home Screen', 'Then turn on notifications in Me')

  const iosSteps = safariUnderMore ? (
    <>
      {step(1, <MoreIcon color={t.accent} />, <>Tap {hl('⋯')} next to the address bar</>, 'If you see the Share button there instead, tap that')}
      {step(2, <ShareIcon color={t.accent} />, <>Tap {hl('Share')}</>)}
      {step(3, <AddIcon color={t.accent} />, <>Choose {hl('Add to Home Screen')}, then {hl('Add')}</>, 'Scroll down if you don’t see it. Leave “Open as Web App” on')}
      {openStep(4)}
    </>
  ) : (
    <>
      {step(1, <ShareIcon color={t.accent} />, <>Tap the {hl('Share')} button</>,
        ipad ? 'The square with an arrow, near the address bar'
          : platform === 'ios-safari' ? 'The square with an arrow, at the bottom of Safari'
            : 'The square with an arrow, next to the address bar')}
      {step(2, <AddIcon color={t.accent} />, <>Choose {hl('Add to Home Screen')}</>, 'Scroll down the menu if you don’t see it')}
      {openStep(3)}
    </>
  )

  // Points at the button the first step names, where Safari draws it on iPhone.
  const nudge = platform === 'ios-safari' && !ipad
    ? (safariUnderMore ? { right: 14 } : { left: '50%', marginLeft: -14 })
    : null

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 950, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
      <style>{`@keyframes he-nudge { 0%,100% { transform: translateY(0) } 50% { transform: translateY(8px) } }`}</style>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)' }} onClick={() => close(3)} />
      <div role="dialog" aria-label="Add Hole Eaters to your Home Screen" style={{ position: 'relative', background: t.surface, borderTop: `1px solid ${t.accent}44`, borderRadius: '22px 22px 0 0', padding: '20px 20px calc(24px + env(safe-area-inset-bottom))', animation: 'slideUp 0.25s ease' }}>
        <button aria-label="Remind me later" onClick={() => close(3)} style={{ position: 'absolute', top: 14, right: 16, color: t.dim, fontSize: 18, padding: 4 }}>✕</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          {appIcon}
          <div style={{ fontWeight: 800, fontSize: 18, color: t.text }}>Don’t miss the next one.</div>
        </div>
        <div style={{ fontSize: 13, color: t.muted, lineHeight: 1.5, marginBottom: 8 }}>
          {platform === 'desktop'
            ? 'Install Hole Eaters to open it in its own window, with your unread chats on the icon.'
            : 'Add Hole Eaters to your Home Screen to get pinged when someone taps or messages you. It opens full screen, like any app.'}
        </div>

        {platform === 'in-app' && (
          <>
            {step(1, <span style={{ fontSize: 18 }}>⋯</span>, 'Open this page in your browser', 'Tap the ⋯ menu, then "Open in Safari" or "Open in Chrome"')}
            {step(2, <ShareIcon color={t.accent} />, 'Then tap Share → Add to Home Screen')}
          </>
        )}

        {(platform === 'ios-safari' || platform === 'ios-other') && iosSteps}

        {platform === 'android' && (installEvent ? installButton : (
          <>
            {step(1, <span style={{ fontSize: 20, color: t.accent }}>⋮</span>, 'Tap the ⋮ menu', 'Top-right corner of Chrome')}
            {step(2, <AddIcon color={t.accent} />, <>Choose {hl('Install app')} or {hl('Add to Home screen')}</>)}
          </>
        ))}

        {platform === 'desktop' && (installEvent ? installButton : (
          step(1, <AddIcon color={t.accent} />, 'Use your browser’s install option', 'Chrome or Edge: the install icon in the address bar. Safari on Mac: File, then Add to Dock')
        ))}

        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button onClick={() => close(30)} style={{ flex: 1, padding: '12px', borderRadius: 12, background: t.surf3, border: `1px solid ${t.border}`, color: t.text, fontWeight: 700, fontSize: 14 }}>I’ve added it</button>
          <button onClick={() => close(3)} style={{ flex: 1, padding: '12px', borderRadius: 12, background: 'transparent', border: `1px solid ${t.border}`, color: t.dim, fontWeight: 600, fontSize: 14 }}>Remind me later</button>
        </div>

        {nudge && (
          <div aria-hidden style={{ position: 'fixed', bottom: 6, ...nudge, fontSize: 26, color: t.accent, animation: 'he-nudge 1.2s ease-in-out infinite', pointerEvents: 'none', textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}>↓</div>
        )}
      </div>
    </div>
  )
}
