// Afterglow: anonymous traces people leave where they've been; they fade over a few hours.
// Everything goes through database functions; see supabase/migrations/20261226120000_afterglow.sql.
// The server snaps a glow to a ~150 m cell and hides it from others for 10 minutes, so it never shows
// anyone's live position. Authors are never sent to the client.
import { supabase } from './supabase'
import type { Bounds } from './spots'

export const GLOW_MOODS = {
  looking: { icon: '👀', label: 'Looking', color: '#ff4d6d' },
  chill: { icon: '🌙', label: 'Chilling', color: '#7c9cff' },
  party: { icon: '🪩', label: 'Out tonight', color: '#f59e0b' },
  curious: { icon: '✨', label: 'Curious', color: '#b57cff' },
  leaving: { icon: '👋', label: 'Heading out', color: '#64ffda' },
} as const
export type GlowMood = keyof typeof GLOW_MOODS

export const GLOW_HOURS = [1, 3, 6, 12, 24] as const
export const GLOW_NOTE_MAX = 80
/** Others see a glow this long after it's left (enforced by the server; used here only for copy). */
export const GLOW_DELAY_MIN = 10

export interface Glow {
  id: string; lat: number; lng: number; mood: GlowMood; note: string
  /** 1 when fresh, fading toward 0 at expiry */
  strength: number
  mine: boolean; resonated: boolean
  /** Only on my own glows */
  resonances: number | null
}

const msg = (e: { message?: string } | null) => e ? (e.message ?? 'Something went wrong') : null

// Same rule as the spots form: no phone numbers or links in public text
const CONTACT = /(https?:\/\/|www\.|\d{3}[\s.()-]*\d{3}[\s.-]*\d{4})/i
export function glowNoteProblem(note: string): string | null {
  if (note.length > GLOW_NOTE_MAX) return `Keep it under ${GLOW_NOTE_MAX} characters.`
  if (CONTACT.test(note)) return 'No phone numbers or links in glows.'
  return null
}

export async function getGlows(b: Bounds): Promise<Glow[]> {
  const { data, error } = await supabase.rpc('glows_in_view', { p_south: b.south, p_west: b.west, p_north: b.north, p_east: b.east })
  if (error) console.warn('[glows] view', error.message)
  return (data as Glow[] | null) ?? []
}

export async function dropGlow(g: { lat: number; lng: number; mood: GlowMood; note: string; hours: number }) {
  const { data, error } = await supabase.rpc('drop_glow', { p_lat: g.lat, p_lng: g.lng, p_mood: g.mood, p_note: g.note.trim(), p_hours: g.hours })
  if (error && /check constraint/.test(error.message)) return { id: null, error: 'No phone numbers, links or odd characters in glows.' }
  return { id: data as string | null, error: msg(error) }
}

/** false means the glow faded, or you can't reach its author (blocked) */
export async function resonateGlow(id: string) {
  const { data, error } = await supabase.rpc('resonate_glow', { p_glow: id })
  return { ok: data === true, error: msg(error) }
}
export async function revealToGlow(id: string) {
  const { data, error } = await supabase.rpc('reveal_to_glow', { p_glow: id })
  return { ok: data === true, error: msg(error) }
}
/** Hide a glow for me only; false when it faded or isn't reachable */
export async function hideGlow(id: string) {
  const { data, error } = await supabase.rpc('hide_glow', { p_glow: id })
  return { ok: data === true, error: msg(error) }
}
export async function removeGlow(id: string) { return msg((await supabase.rpc('remove_glow', { p_glow: id })).error) }
