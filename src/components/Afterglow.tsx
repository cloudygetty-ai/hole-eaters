import { useState } from 'react'
import { useBackClose } from '../lib/backStack'
import { NavButton } from './NavButton'
import type { SpotsTheme } from './Spots'
import { AnonPostSheet } from './SafetyActions'
import { GLOW_MOODS, GLOW_HOURS, GLOW_NOTE_MAX, GLOW_DELAY_MIN, dropGlow, resonateGlow, revealToGlow, removeGlow, hideGlow, glowNoteProblem,
  type Glow, type GlowMood } from '../lib/afterglow'

// Afterglow UI: the glow sheet and the leave-a-glow sheet. Map layer: lib/useGlowLayer.ts. Data: lib/afterglow.ts

const sheet = (t: SpotsTheme) => ({ width: '100%', maxHeight: '86dvh', overflowY: 'auto' as const, background: t.surface, borderRadius: '22px 22px 0 0', padding: '18px 18px calc(22px + env(safe-area-inset-bottom))', borderTop: `1px solid ${t.border2}` })
const overlay = { position: 'fixed' as const, inset: 0, zIndex: 870, background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'flex-end' }
function fadeLabel(strength: number) {
  return strength > 0.66 ? 'Fresh' : strength > 0.33 ? 'Fading' : 'Almost gone'
}

export function GlowSheet({ glow, theme: t, myId, onClose, onChanged }: { glow: Glow; theme: SpotsTheme; myId: string; onClose: () => void; onChanged: () => void }) {
  useBackClose(onClose)
  const [safety, setSafety] = useState(false)
  const [g, setG] = useState(glow)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)
  const mood = GLOW_MOODS[g.mood] ?? GLOW_MOODS.curious
  const gone = "This glow has faded, or you can't reach the person who left it."

  const run = async (f: () => Promise<string | null>) => { setBusy(true); setNote(null); const err = await f(); setBusy(false); if (err) setNote(err) }
  const resonate = () => run(async () => {
    const r = await resonateGlow(g.id)
    if (r.error) return r.error
    if (!r.ok) return gone
    setG({ ...g, resonated: true }); onChanged(); return null
  })
  const reveal = () => run(async () => {
    const r = await revealToGlow(g.id)
    if (r.error) return r.error
    if (!r.ok) return gone
    setG({ ...g, resonated: true }); setRevealed(true); onChanged(); return null
  })
  const remove = () => run(async () => {
    const err = await removeGlow(g.id)
    if (!err) { onChanged(); onClose() }
    return err
  })

  const hide = async () => {
    const r = await hideGlow(g.id)
    if (r.error) return r.error
    if (!r.ok) return gone
    onChanged(); onClose(); return null
  }
  const reported = () => { onChanged(); setTimeout(onClose, 1500) }

  const btn = (on: boolean, color = t.green) => ({ flex: 1, padding: '12px 8px', borderRadius: 12, fontWeight: 700, fontSize: 13, background: on ? `${color}22` : t.surf3, border: `1px solid ${on ? color : t.border2}`, color: on ? color : t.text })

  return (
    <div style={overlay} onClick={onClose}>
      <div role="dialog" aria-label={`Glow: ${mood.label}`} onClick={e => e.stopPropagation()} style={sheet(t)}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
          <div style={{ width: 46, height: 46, borderRadius: '50%', background: `radial-gradient(circle, ${mood.color}66, ${mood.color}11 70%)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>{mood.icon}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 18, color: t.text }}>{mood.label}</div>
            <div style={{ fontSize: 12, color: t.muted }}>{g.mine ? 'Your glow' : 'Someone was around here'} · {fadeLabel(g.strength)}</div>
          </div>
          <NavButton kind="close" label="Close" onClick={onClose} />
        </div>

        <div aria-hidden style={{ height: 4, borderRadius: 2, background: t.surf3, marginBottom: 14, overflow: 'hidden' }}>
          <div style={{ width: `${Math.round(g.strength * 100)}%`, height: '100%', background: mood.color }} />
        </div>

        {g.note && <p style={{ fontSize: 15, color: t.text, lineHeight: 1.45, margin: '0 0 14px', overflowWrap: 'anywhere' }}>“{g.note}”</p>}

        {g.mine ? <>
          <div style={{ fontSize: 13, color: t.muted, marginBottom: 12 }}>
            {g.resonances ? `✨ ${g.resonances} ${g.resonances === 1 ? 'person' : 'people'} felt this` : 'Nobody has felt this yet.'} Others see it {GLOW_DELAY_MIN} minutes after you leave it, never your exact spot.
          </div>
          <button disabled={busy} onClick={remove} style={btn(false)}>Take it down</button>
        </> : <>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <button disabled={busy || g.resonated} onClick={resonate} style={btn(g.resonated, mood.color)}>{g.resonated ? '✓ Felt this' : '✨ Felt this'}</button>
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <button disabled={busy || revealed} onClick={reveal} style={btn(revealed)}>{revealed ? '✓ They know it was you' : '👋 Let them know it was me'}</button>
          </div>
          <div style={{ fontSize: 11, color: t.dim, lineHeight: 1.5 }}>
            “Felt this” is anonymous. “Let them know” sends them a like; if they like you back, you match.
          </div>
          <button onClick={() => setSafety(true)} style={{ display: 'block', margin: '10px auto 0', padding: 8, fontSize: 12, fontWeight: 700, color: t.muted }}>🚩 Report or hide this glow</button>
        </>}
        {safety && <AnonPostSheet theme={t} myId={myId} kind="glow" postId={g.id} label="this glow" quote={g.note}
          onHide={hide} onReported={reported} onClose={() => setSafety(false)} />}

        {note && <div role="status" style={{ fontSize: 13, color: t.amber, marginTop: 10 }}>{note}</div>}
      </div>
    </div>
  )
}

export function DropGlowSheet({ at, theme: t, onClose, onDropped }: { at: { lat: number; lng: number }; theme: SpotsTheme; onClose: () => void; onDropped: () => void }) {
  useBackClose(onClose)
  const [mood, setMood] = useState<GlowMood | null>(null)
  const [text, setText] = useState('')
  const [hours, setHours] = useState<number>(6)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const problem = glowNoteProblem(text)
  const ready = !!mood && !problem && !busy
  const submit = async () => {
    if (!ready) return
    setBusy(true); setErr(null)
    const r = await dropGlow({ lat: at.lat, lng: at.lng, mood: mood!, note: text, hours })
    setBusy(false)
    if (r.error) setErr(r.error); else onDropped()
  }
  const chip = (on: boolean, color: string) => ({ padding: '8px 11px', borderRadius: 20, fontSize: 13, background: on ? `${color}22` : t.surf3, border: `1px solid ${on ? color : t.border2}`, color: on ? color : t.text })
  return (
    <div style={overlay} onClick={onClose}>
      <div role="dialog" aria-label="Leave a glow" onClick={e => e.stopPropagation()} style={sheet(t)}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <div style={{ fontWeight: 800, fontSize: 18, color: t.text }}>Leave a glow</div>
          <NavButton kind="close" label="Close" onClick={onClose} />
        </div>
        <div style={{ fontSize: 12, color: t.muted, marginBottom: 12 }}>
          Anonymous. Shown on the block you're on (never your exact spot), {GLOW_DELAY_MIN} minutes from now, and fades away.
        </div>
        <div role="radiogroup" aria-label="Mood" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {(Object.keys(GLOW_MOODS) as GlowMood[]).map(k => (
            <button key={k} role="radio" aria-checked={mood === k} onClick={() => setMood(k)} style={chip(mood === k, GLOW_MOODS[k].color)}>
              {GLOW_MOODS[k].icon} {GLOW_MOODS[k].label}
            </button>
          ))}
        </div>
        <input value={text} maxLength={GLOW_NOTE_MAX} onChange={e => setText(e.target.value)} placeholder="Say something (optional)" aria-label="Glow note"
          style={{ width: '100%', boxSizing: 'border-box', padding: 12, borderRadius: 12, background: t.surf3, border: `1px solid ${t.border2}`, color: t.text, fontSize: 14, marginBottom: 10 }} />
        <div role="radiogroup" aria-label="Fades after" style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontSize: 12, color: t.muted, marginRight: 4 }}>Fades after</span>
          {GLOW_HOURS.map(h => (
            <button key={h} role="radio" aria-checked={hours === h} onClick={() => setHours(h)} style={chip(hours === h, t.accent)}>{h}h</button>
          ))}
        </div>
        <div style={{ fontSize: 12, minHeight: 18, color: '#ef4444', marginBottom: 6 }}>{problem ?? err}</div>
        <button disabled={!ready} onClick={submit}
          style={{ width: '100%', padding: 14, borderRadius: 14, fontWeight: 800, fontSize: 15, background: ready ? t.accent : t.surf3, color: ready ? '#fff' : t.dim, border: 'none' }}>
          {busy ? 'Leaving…' : 'Leave glow'}
        </button>
      </div>
    </div>
  )
}
