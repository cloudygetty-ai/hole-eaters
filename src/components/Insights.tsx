import { useBackClose } from '../lib/backStack'
import { NavButton } from './NavButton'
import { useEffect, useState } from 'react'
import { getInsights, type Insights as Data } from '../lib/supabase'
import { optionLabel } from '../lib/profileDetails'

// "Who's into you": the kinds of people who viewed, liked and messaged you. Aggregates only;
// people who opted out of insights are left out of the breakdowns. Nobody is named here.

export interface InsightsTheme { bg: string; surface: string; surf2: string; surf3: string; border: string; text: string; muted: string; dim: string; accent: string; green: string }

const PALETTE = ['#4d79ff', '#ff4d6d', '#f59e0b', '#22c55e', '#a855f7', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#64748b']
const AGE_ORDER = ['18-25', '26-35', '36-45', '46-55', '56+']
const TIME_ORDER = ['Morning', 'Afternoon', 'Evening', 'Late night']
const TIME_HINT: Record<string, string> = { 'Morning': '6am–noon', 'Afternoon': 'noon–5pm', 'Evening': '5–10pm', 'Late night': '10pm–6am' }
const DIST_ORDER = ['Under 1 mi', '1–5 mi', '5–15 mi', '15+ mi']
const EAT_ORDER = ['Eater', 'Get eaten', 'Both']
const EAT_LABEL: Record<string, string> = { 'Eater': 'Eaters', 'Get eaten': 'Like getting eaten', 'Both': 'Both ways' }
const SMALL = 'Shows once at least 3 people who check you out have this on their profile.'

function Gauge({ score, t }: { score: number | null; t: InsightsTheme }) {
  // Half-circle from 1 (selective) to 10 (replies to everyone)
  const v = score ?? 0, frac = score ? (v - 1) / 9 : 0
  const R = 90, cx = 110, cy = 105
  const arc = (from: number, to: number) => {
    const a0 = Math.PI * (1 - from), a1 = Math.PI * (1 - to)
    const x0 = cx + R * Math.cos(a0), y0 = cy - R * Math.sin(a0), x1 = cx + R * Math.cos(a1), y1 = cy - R * Math.sin(a1)
    return `M ${x0} ${y0} A ${R} ${R} 0 ${to - from > 0.5 ? 1 : 0} 1 ${x1} ${y1}`
  }
  const needle = Math.PI * (1 - frac)
  return (
    <svg viewBox="0 0 220 130" role="img" aria-label={score ? `Reply score ${score} out of 10` : 'Not enough chats yet'} style={{ width: '100%', maxWidth: 320, display: 'block', margin: '0 auto' }}>
      <path d={arc(0, 1)} stroke={t.surf3} strokeWidth="26" fill="none" />
      {score && <path d={arc(0, Math.max(frac, 0.02))} stroke="#7fc6bb" strokeWidth="26" fill="none" />}
      {score && <line x1={cx} y1={cy} x2={cx + (R - 4) * Math.cos(needle)} y2={cy - (R - 4) * Math.sin(needle)} stroke={t.text} strokeWidth="5" strokeLinecap="round" />}
      <text x={cx} y={cy - 32} textAnchor="middle" fill={t.text} fontSize="34" fontWeight="800">{score ?? '–'}</text>
      <text x="22" y="126" fill={t.muted} fontSize="11">Selectively</text>
      <text x="198" y="126" fill={t.muted} fontSize="11" textAnchor="end">Frequently</text>
    </svg>
  )
}

function Bars({ data: raw, t, order, labels, empty }: { data: Record<string, number> | undefined; t: InsightsTheme; order?: string[]; labels?: Record<string, string>; empty?: string }) {
  const data = raw ?? {}
  const entries = (order ? order.filter(k => k in data).map(k => [k, data[k]] as [string, number]) : Object.entries(data).sort((a, b) => b[1] - a[1]))
  const total = entries.reduce((s, [, n]) => s + n, 0)
  if (!total) return <div style={{ fontSize: 13, color: t.dim, padding: '8px 0' }}>{empty ?? 'Not enough data yet.'}</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {entries.map(([label, n], i) => {
        const pct = Math.round((n / total) * 100)
        return (
          <div key={label}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: t.text, marginBottom: 4 }}>
              <span>{labels?.[label] ?? optionLabel(label)}</span><span style={{ color: t.muted }}>{pct}%</span>
            </div>
            <div style={{ height: 10, borderRadius: 5, background: t.surf3, overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', borderRadius: 5, background: PALETTE[i % PALETTE.length] }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function Insights({ theme: t, onClose }: { theme: InsightsTheme; onClose: () => void }) {
  useBackClose(onClose)
  const [days, setDays] = useState(30)
  const [data, setData] = useState<Data | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => { setLoading(true); getInsights(days).then(d => { setData(d); setLoading(false) }) }, [days])

  const card = { background: t.surf2, border: `1px solid ${t.border}`, borderRadius: 18, padding: 18, marginBottom: 16 } as const
  const h = { fontSize: 16, fontWeight: 800, color: t.text, margin: '0 0 12px' } as const
  const label = (s: number | null) => s == null ? 'Reply to a few more chats to get a score.' : s >= 8 ? 'You reply to almost everyone.' : s >= 5 ? 'You reply to about half your chats.' : 'You reply selectively.'

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 880, background: t.bg, display: 'flex', flexDirection: 'column' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 'calc(8px + env(safe-area-inset-top)) 16px 8px', borderBottom: `1px solid ${t.border}`, background: t.surface }}>
        <NavButton kind="back" label="Back" onClick={onClose} />
        <h1 style={{ flex: 1, textAlign: 'center', fontSize: 20, fontWeight: 800, color: t.text, marginRight: 44 }}>Insights</h1>
      </header>
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 16px 40px' }}>
        <div role="tablist" aria-label="Period" style={{ display: 'flex', gap: 6, background: t.surf2, borderRadius: 14, padding: 4, marginBottom: 16 }}>
          {[7, 30, 90].map(d => (
            <button key={d} role="tab" aria-selected={days === d} onClick={() => setDays(d)}
              style={{ flex: 1, padding: '9px 0', borderRadius: 10, background: days === d ? t.surf3 : 'transparent', color: days === d ? t.text : t.muted, fontWeight: 700, fontSize: 13 }}>
              {d} days
            </button>
          ))}
        </div>

        {loading && !data ? <div style={{ textAlign: 'center', color: t.dim, padding: 40 }}>Loading…</div> : data && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
              {[['👀', 'Views', data.views], ['🔥', 'Likes', data.likes], ['💬', 'Chats', data.messages]].map(([icon, name, n]) => (
                <div key={name as string} style={{ ...card, marginBottom: 0, padding: 14, textAlign: 'center' }}>
                  <div style={{ fontSize: 20 }}>{icon}</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: t.text }}>{n as number}</div>
                  <div style={{ fontSize: 12, color: t.muted }}>{name as string}</div>
                </div>
              ))}
            </div>

            <section style={card}>
              <h2 style={h}>How you reply</h2>
              <Gauge score={data.responsiveness} t={t} />
              <p style={{ fontSize: 13, color: t.muted, textAlign: 'center', margin: '8px 0 0' }}>{label(data.responsiveness)}</p>
            </section>

            <section style={card}>
              <h2 style={h}>Who's into you · by role</h2>
              <Bars data={data.by_role} t={t} />
            </section>
            <section style={card}>
              <h2 style={h}>By body type</h2>
              <Bars data={data.by_body} t={t} />
            </section>
            <section style={card}>
              <h2 style={h}>By age</h2>
              <Bars data={data.by_age} t={t} order={AGE_ORDER} />
            </section>
            <section style={card}>
              <h2 style={h}>Vibes into you</h2>
              <Bars data={data.by_vibe} t={t} empty={SMALL} />
            </section>
            <section style={card}>
              <h2 style={h}>What they're into</h2>
              {data.top_interests?.length ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {data.top_interests.map((x, i) => (
                    <span key={x.tag} style={{ fontSize: 13, color: t.text, background: t.surf3, border: `1px solid ${PALETTE[i % PALETTE.length]}55`, padding: '6px 12px', borderRadius: 14 }}>
                      {optionLabel(x.tag)} <span style={{ color: t.muted }}>· {x.n}</span>
                    </span>
                  ))}
                </div>
              ) : <div style={{ fontSize: 13, color: t.dim, padding: '8px 0' }}>{SMALL}</div>}
              <p style={{ fontSize: 12, color: t.dim, margin: '10px 0 0' }}>Top kinks, fetishes and interests among people checking you out · number of people</p>
            </section>
            <section style={card}>
              <h2 style={h}>When you get noticed</h2>
              {(() => {
                const top = Object.entries(data.by_time ?? {}).sort((a, b) => b[1] - a[1])[0]
                return top && top[1] >= 3 ? <p style={{ fontSize: 14, color: t.text, margin: '0 0 12px' }}>Most views and likes come in the <strong>{top[0].toLowerCase()}</strong> ({TIME_HINT[top[0]]}). Be online then.</p> : null
              })()}
              <Bars data={data.by_time} t={t} order={TIME_ORDER} />
            </section>
            <section style={card}>
              <h2 style={h}>How far away they are</h2>
              <Bars data={data.by_distance} t={t} order={DIST_ORDER} empty="Shows once at least 3 people who share their distance check you out." />
            </section>
            <section style={card}>
              <h2 style={h}>Eat or get eaten</h2>
              <Bars data={data.by_eat} t={t} order={EAT_ORDER} labels={EAT_LABEL} empty={SMALL} />
            </section>
            <section style={card}>
              <h2 style={h}>Host or travel</h2>
              <Bars data={data.by_host} t={t} empty={SMALL} />
            </section>

            <p style={{ fontSize: 12, color: t.dim, lineHeight: 1.5 }}>
              Based on the {data.people} {data.people === 1 ? 'person' : 'people'} who viewed, liked or messaged you in the last {data.days} days.
              People who chose to stay out of insights aren't counted, nobody is named, and breakdowns built from other people's profiles need at least 3 of them before they show. Your reply score compares the chats someone else started with how many you answered within a day.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
