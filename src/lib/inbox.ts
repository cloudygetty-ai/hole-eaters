// Inbox row details. Messages are end-to-end encrypted, so rows show who spoke last and when, never text.
import { supabase } from './supabase'

export interface LastActivity { at: string; fromMe: boolean }

/** Newest message per chat (time and sender only). Empty on error: rows fall back to "Say hi". */
export async function getLastActivity(matchIds: string[], myId: string): Promise<Record<string, LastActivity>> {
  if (matchIds.length === 0) return {}
  const { data, error } = await supabase.from('messages').select('match_id,sender_id,created_at')
    .in('match_id', matchIds).order('created_at', { ascending: false }).limit(500)
  if (error) { console.error('[inbox] last activity failed', error); return {} }
  const out: Record<string, LastActivity> = {}
  for (const m of data ?? []) if (!out[m.match_id]) out[m.match_id] = { at: m.created_at, fromMe: m.sender_id === myId }
  return out
}

/** "now", "5m", "3h", "2d", then a date */
export function shortAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
