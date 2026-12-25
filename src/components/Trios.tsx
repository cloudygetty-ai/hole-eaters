import { useBackClose } from '../lib/backStack'
import { useEffect, useState } from 'react'
import { getMatches, type Profile } from '../lib/supabase'
import { getMyTrios, inviteThird, myTurn, respondTrio, withdrawTrio, type Trio } from '../lib/trios'

// 3-way invites: the invite sheet (opened from a profile) and the inbox section. Logic in lib/trios.ts.

export interface TrioTheme { surface: string; surf2: string; surf3: string; border: string; border2: string; text: string; muted: string; dim: string; accent: string; green: string; amber: string }
type Mini = Pick<Profile, 'id' | 'name' | 'emoji' | 'color' | 'photo_url'>

function Face({ p, size = 36, t }: { p: Mini | null; size?: number; t: TrioTheme }) {
  const color = p?.color ?? t.dim
  return p?.photo_url
    ? <img src={p.photo_url} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', border: `2px solid ${color}`, flexShrink: 0 }} />
    : <div style={{ width: size, height: size, borderRadius: '50%', background: `${color}33`, border: `2px solid ${color}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.45, flexShrink: 0 }}>{p?.emoji ?? '🔥'}</div>
}

/** Bottom sheet: pick which of your chats is your partner for this 3-way with `third`. */
export function TrioInviteSheet({ theme: t, myId, third, onClose, onSent }: { theme: TrioTheme; myId: string; third: Mini; onClose: () => void; onSent: () => void }) {
  useBackClose(onClose)
  const [partners, setPartners] = useState<Mini[] | null>(null)
  const [pick, setPick] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    getMatches(myId).then(({ data }) => {
      type Row = { user_a: string; user_a_profile: Mini | null; user_b_profile: Mini | null }
      const list = ((data ?? []) as Row[])
        .map(m => (m.user_a === myId ? m.user_b_profile : m.user_a_profile))
        .filter((p): p is Mini => !!p && p.id !== third.id)
      setPartners(list)
    })
  }, [myId, third.id])

  const send = async () => {
    if (!pick) return
    setSending(true); setErr(null)
    const e = await inviteThird(myId, pick, third.id, note)
    setSending(false)
    if (e) setErr(e); else onSent()
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 700, background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'flex-end' }} onClick={onClose}>
      <div role="dialog" aria-label={`Invite ${third.name} to a 3-way`} onClick={e => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 480, margin: '0 auto', background: t.surface, borderRadius: '22px 22px 0 0', padding: '20px 20px calc(24px + env(safe-area-inset-bottom))', borderTop: `1px solid ${t.border2}`, maxHeight: '80vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
          <Face p={third} t={t} />
          <div style={{ fontWeight: 800, fontSize: 18, color: t.text }}>Invite {third.name} to a 3-way</div>
        </div>
        <div style={{ fontSize: 13, color: t.muted, margin: '6px 0 14px' }}>Who are you with? Your partner and {third.name} both have to say yes. Nobody's in until everyone does.</div>

        {partners === null ? <div style={{ color: t.dim, fontSize: 13, padding: '12px 0' }}>Loading your chats…</div>
          : partners.length === 0 ? <div style={{ color: t.dim, fontSize: 13, padding: '12px 0' }}>Start a chat with your partner on here first, then come back.</div>
          : <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
              {partners.map(p => (
                <button key={p.id} onClick={() => setPick(p.id)} aria-pressed={pick === p.id}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, background: pick === p.id ? `${t.accent}22` : t.surf2, border: `1px solid ${pick === p.id ? t.accent : t.border}`, color: t.text, textAlign: 'left' }}>
                  <Face p={p} size={32} t={t} /><span style={{ fontWeight: 700, fontSize: 14 }}>{p.name}</span>
                </button>
              ))}
            </div>}

        <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={280} rows={2} placeholder="Add a note (optional)"
          style={{ width: '100%', background: t.surf3, border: `1px solid ${t.border2}`, borderRadius: 12, padding: '10px 12px', color: t.text, fontSize: 14, resize: 'none', outline: 'none', marginBottom: 10 }} />
        {err && <div role="alert" style={{ color: '#ef4444', fontSize: 13, marginBottom: 10 }}>{err}</div>}
        <button onClick={send} disabled={!pick || sending}
          style={{ width: '100%', padding: 14, borderRadius: 14, background: t.accent, color: '#fff', fontWeight: 800, fontSize: 15, opacity: !pick || sending ? 0.5 : 1 }}>
          {sending ? 'Sending…' : 'Send invite'}
        </button>
      </div>
    </div>
  )
}

function statusLine(tr: Trio, myId: string): string {
  if (tr.status === 'approved') return '🔥 Everyone’s in. Sort out the details in your chats.'
  const waiting = [tr.partner_ok === null && tr.partner_id !== myId ? tr.partner?.name : null,
                   tr.third_ok === null && tr.third_id !== myId ? tr.third?.name : null].filter(Boolean)
  return waiting.length ? `Waiting on ${waiting.join(' and ')}` : 'Waiting…'
}

/** Inbox section: pending and recently approved 3-ways you're part of. Renders nothing when empty. */
export function TrioInbox({ theme: t, myId, blockedIds }: { theme: TrioTheme; myId: string; blockedIds: Set<string> }) {
  const [trios, setTrios] = useState<Trio[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const load = () => getMyTrios().then(setTrios)
  useEffect(() => { load() }, [myId])

  const visible = trios.filter(tr => ![tr.initiator_id, tr.partner_id, tr.third_id].some(id => blockedIds.has(id)))
  if (visible.length === 0) return null

  const act = async (id: string, fn: () => Promise<unknown>) => { setBusy(id); await fn(); await load(); setBusy(null) }

  return (
    <div style={{ marginBottom: 22 }}>
      <div style={{ fontSize: 11, color: t.dim, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>👥 3-way invites · {visible.length}</div>
      {visible.map(tr => {
        const mine = myTurn(tr, myId)
        const people = [tr.initiator, tr.partner, tr.third]
        return (
          <div key={tr.id} style={{ background: t.surf2, border: `1px solid ${tr.status === 'approved' ? t.green : mine ? t.amber : t.border}`, borderRadius: 14, padding: 12, marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex' }}>{people.map((p, i) => <div key={i} style={{ marginLeft: i ? -10 : 0 }}><Face p={p} size={34} t={t} /></div>)}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: t.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {people.map(p => (p?.id === myId ? 'You' : p?.name ?? '?')).join(' + ')}
                </div>
                <div style={{ fontSize: 12, color: mine ? t.amber : t.dim, marginTop: 2 }}>{mine ? (tr.third_id === myId ? `${tr.initiator?.name} invited you` : `Approve ${tr.third?.name}?`) : statusLine(tr, myId)}</div>
              </div>
            </div>
            {tr.note && <div style={{ fontSize: 13, color: t.muted, marginTop: 8, fontStyle: 'italic' }}>“{tr.note}”</div>}
            {mine && (
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button disabled={busy === tr.id} onClick={() => act(tr.id, () => respondTrio(tr.id, false))} style={{ flex: 1, padding: 10, borderRadius: 10, background: t.surf3, border: `1px solid ${t.border2}`, color: t.text, fontWeight: 700, fontSize: 13 }}>Pass</button>
                <button disabled={busy === tr.id} onClick={() => act(tr.id, () => respondTrio(tr.id, true))} style={{ flex: 1, padding: 10, borderRadius: 10, background: t.accent, color: '#fff', fontWeight: 800, fontSize: 13 }}>I’m in</button>
              </div>
            )}
            {!mine && tr.status === 'pending' && tr.initiator_id === myId && (
              <button disabled={busy === tr.id} onClick={() => act(tr.id, () => withdrawTrio(tr.id))} style={{ marginTop: 8, fontSize: 12, color: t.dim, textDecoration: 'underline' }}>Withdraw</button>
            )}
          </div>
        )
      })}
    </div>
  )
}
