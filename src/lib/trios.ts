// 3-way invites: someone invites a third and names their partner; the partner and the third
// both have to accept. Rules live in the database (trio_requests RLS + respond_trio).
import { supabase, type Profile } from './supabase'

export type TrioStatus = 'pending' | 'approved' | 'declined'
type Mini = Pick<Profile, 'id' | 'name' | 'emoji' | 'color' | 'photo_url' | 'online'>

export interface Trio {
  id: string
  initiator_id: string
  partner_id: string
  third_id: string
  partner_ok: boolean | null
  third_ok: boolean | null
  note: string | null
  status: TrioStatus
  expires_at: string
  created_at: string
  initiator: Mini | null
  partner: Mini | null
  third: Mini | null
}

const MINI = 'id,name,emoji,color,photo_url,online'
const SELECT = `*, initiator:profiles!trio_requests_initiator_id_fkey(${MINI}), partner:profiles!trio_requests_partner_id_fkey(${MINI}), third:profiles!trio_requests_third_id_fkey(${MINI})`

/** Requests I'm part of that are still pending, or approved in the last 2 days. */
export async function getMyTrios(): Promise<Trio[]> {
  const since = new Date(Date.now() - 48 * 3600_000).toISOString()
  const { data, error } = await supabase.from('trio_requests').select(SELECT)
    .neq('status', 'declined').gte('created_at', since)
    .order('created_at', { ascending: false }).limit(20)
  if (error) { console.error('[trios] load failed', error); return [] }
  return (data as Trio[]).filter(t => t.status === 'approved' || new Date(t.expires_at).getTime() > Date.now())
}

export async function inviteThird(myId: string, partnerId: string, thirdId: string, note?: string): Promise<string | null> {
  const { error } = await supabase.from('trio_requests')
    .insert({ initiator_id: myId, partner_id: partnerId, third_id: thirdId, note: note?.trim() || null })
  if (!error) return null
  console.error('[trios] invite failed', error)
  return error.code === '42501' ? 'You can only invite with someone you’ve chatted with, and nobody blocked.' : 'Couldn’t send the invite. Try again.'
}

export async function respondTrio(id: string, accept: boolean): Promise<TrioStatus | null> {
  const { data, error } = await supabase.rpc('respond_trio', { p_id: id, p_accept: accept })
  if (error) { console.error('[trios] respond failed', error); return null }
  return data as TrioStatus
}

export async function withdrawTrio(id: string): Promise<boolean> {
  const { error } = await supabase.from('trio_requests').delete().eq('id', id)
  return !error
}

/** What I still have to do on this request, if anything. */
export function myTurn(t: Trio, myId: string): boolean {
  return (t.partner_id === myId && t.partner_ok === null) || (t.third_id === myId && t.third_ok === null)
}
