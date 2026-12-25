// "Available now": the cruising status, saved with an expiry so others see it on the map.
// The database caps a status at 4 h and clears expired ones every 15 min (profiles_clamp_available, cron).
import { supabase } from './supabase'

export const AVAIL_DURATIONS = [30, 60, 120, 240] as const
export type AvailMinutes = typeof AVAIL_DURATIONS[number]

export const durationLabel = (m: number) => (m < 60 ? `${m}m` : `${m / 60}h`)

/** Saves the status for `minutes`; returns the expiry time, or null if the save failed. */
export async function setAvailable(status: string, minutes: AvailMinutes): Promise<number | null> {
  const { data, error } = await supabase.rpc('set_available', { p_kind: status, p_minutes: minutes })
  if (error) { console.error('[available] set failed', error); return null }
  return new Date(data as string).getTime()
}

export async function clearAvailable(): Promise<boolean> {
  const { error } = await supabase.rpc('clear_available')
  if (error) console.error('[available] clear failed', error)
  return !error
}

/** A saved status counts only until it expires; the cron cleanup can lag by up to 15 min. */
export function liveStatus(p: { cruising_status?: string | null; available_until?: string | null }): string | null {
  if (!p.cruising_status) return null
  if (p.available_until && new Date(p.available_until).getTime() <= Date.now()) return null
  return p.cruising_status
}

/** "47m left" / "2h 5m left" */
export function timeLeft(untilMs: number, now = Date.now()): string {
  const mins = Math.max(0, Math.round((untilMs - now) / 60_000))
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m left` : `${mins}m left`
}
