// When to ask for alerts. Most members sign up as guests with no email, so a push alert is the only way
// to bring them back. Ask at a moment with a reason (they just liked someone, opened a chat, sent a tap),
// never cold: one ask per reason, at most one per visit. iPhone Safari tabs can't get push at all, so they
// get the same ask pointing at Add to Home Screen.
export type AlertReason = 'like' | 'chat' | 'tap' | 'idle'
export type AskablePushState = 'off' | 'ios-install'

// 'idle' keeps the old key so members already asked by the previous 8-second prompt aren't asked again.
const KEYS: Record<AlertReason, string> = { like: 'he_alert_ask_like', chat: 'he_alert_ask_chat', tap: 'he_alert_ask_tap', idle: 'he_push_prompted' }
let askedThisVisit = false

function asked(reason: AlertReason): boolean {
  try { return localStorage.getItem(KEYS[reason]) === '1' } catch { return true } // private mode: don't nag
}

export function canAskForAlerts(state: string, reason: AlertReason): state is AskablePushState {
  return (state === 'off' || state === 'ios-install') && !askedThisVisit && !asked(reason)
}

export function markAlertAsked(reason: AlertReason): void {
  askedThisVisit = true
  try { localStorage.setItem(KEYS[reason], '1') } catch { /* private mode */ }
}

export function alertAskCopy(reason: AlertReason, name?: string): { title: string; body: string } {
  const who = name?.trim() || 'they'
  switch (reason) {
    case 'like': return { title: `Know when ${who} likes you back`, body: "We'll ping you the moment it's a match, so you don't miss them." }
    case 'chat': return { title: `Know when ${who} answers`, body: "We'll ping you when a message comes in, even with the app closed." }
    case 'tap': return { title: `Know when ${who} taps back`, body: "We'll ping you when they answer, even with the app closed." }
    case 'idle': return { title: 'Get pinged when someone near you is out', body: 'Likes, messages and profile views reach you even with the app closed. Nothing else.' }
  }
}
