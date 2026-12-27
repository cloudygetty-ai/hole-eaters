import { useEffect, useRef, useState } from 'react'
import { Viewer } from 'mapillary-js'
import 'mapillary-js/dist/mapillary.css'
import { MAPILLARY_TOKEN, findNearestImage } from '../lib/mapillary'

// Mapillary street-level viewer. Loaded on demand (React.lazy) because the viewer library is large.
// Only ever opened at a public spot or the point the viewer picked on the map, never at a member's location.
// Mapillary blurs faces and plates in its photos; its attribution stays visible in the viewer.

export interface StreetViewTheme { text: string; dim: string; accent: string }

type Phase = { kind: 'searching' } | { kind: 'none' } | { kind: 'error' } | { kind: 'ready'; imageId: string }

export default function StreetViewPane({ lat, lng, theme: t }: { lat: number; lng: number; theme: StreetViewTheme }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'searching' })
  const [attempt, setAttempt] = useState(0)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    setPhase({ kind: 'searching' })
    findNearestImage(lat, lng, ctrl.signal)
      .then(hit => setPhase(hit ? { kind: 'ready', imageId: hit.id } : { kind: 'none' }))
      .catch(err => {
        if (ctrl.signal.aborted) return
        console.warn('[street-view] search failed', err)
        setPhase({ kind: 'error' })
      })
    return () => ctrl.abort()
  }, [lat, lng, attempt])

  const imageId = phase.kind === 'ready' ? phase.imageId : null
  useEffect(() => {
    if (!imageId || !containerRef.current) return
    let viewer: Viewer | null = null
    try {
      viewer = new Viewer({ accessToken: MAPILLARY_TOKEN, container: containerRef.current, imageId, component: { cover: false } })
    } catch (err) {
      console.warn('[street-view] viewer failed', err)
      setPhase({ kind: 'error' })
    }
    return () => { viewer?.remove() }
  }, [imageId])

  if (phase.kind === 'ready') return <div ref={containerRef} style={{ flex: 1, position: 'relative', minHeight: 0 }} />

  const message = phase.kind === 'searching' ? 'Finding street photos…'
    : phase.kind === 'none' ? 'No street photos within 500 m of here yet.'
    : "Street view couldn't load. Check your connection and try again."
  return (
    <div role="status" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32, textAlign: 'center' }}>
      <div style={{ fontSize: 44 }} aria-hidden>📷</div>
      <div style={{ color: t.text, fontWeight: 700, fontSize: 15, lineHeight: 1.5 }}>{message}</div>
      {phase.kind === 'error' && (
        <button onClick={() => setAttempt(a => a + 1)} style={{ background: t.accent, color: '#fff', padding: '10px 20px', borderRadius: 12, fontWeight: 700, fontSize: 14 }}>Try again</button>
      )}
      <div style={{ color: t.dim, fontSize: 11 }}>Street photos from Mapillary</div>
    </div>
  )
}
