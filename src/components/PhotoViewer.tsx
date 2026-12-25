import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { MediaImg, MediaVideo } from './Media'
import { NavButton } from './NavButton'
import { useBackClose } from '../lib/backStack'

interface Person { name?: string; photo_url?: string | null; video_url?: string | null }
interface View { s: number; x: number; y: number }

const REST: View = { s: 1, x: 0, y: 0 }
const MAX_ZOOM = 4, TAP_ZOOM = 2.5, SWIPE_CLOSE = 110
const media = { width: '100%', height: '100%', objectFit: 'contain' } as const

/** Keeps the zoomed picture from being dragged off screen. */
function clamp({ s, x, y }: View): View {
  const mx = (s - 1) * window.innerWidth / 2, my = (s - 1) * window.innerHeight / 2
  return { s, x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) }
}

/** Pinch or double-tap to zoom, drag to pan, swipe down to close. */
function usePhotoGestures(onClose: () => void) {
  const [view, setView] = useState(REST)
  const [active, setActive] = useState(false)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const from = useRef({ view: REST, x: 0, y: 0, dist: 0 })
  const lastTap = useRef(0)
  const moved = useRef(false)

  const measure = () => {
    const [a, b = a] = [...fingers.current.values()]
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) }
  }
  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    if (fingers.current.size === 0) moved.current = false
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    from.current = { view, ...measure() }
    setActive(true)
  }
  const move = (e: PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const now = measure(), start = from.current
    const dx = now.x - start.x, dy = now.y - start.y
    if (fingers.current.size > 1 || Math.hypot(dx, dy) > 8) moved.current = true
    const s = start.dist ? Math.max(1, Math.min(MAX_ZOOM, start.view.s * now.dist / start.dist)) : start.view.s
    if (s === 1 && !start.dist) setView({ s, x: 0, y: Math.max(0, dy) })
    else setView(clamp({ s, x: start.view.x + dx, y: start.view.y + dy }))
  }
  const up = (e: PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return
    if (fingers.current.size) { from.current = { view, ...measure() }; return }
    setActive(false)
    if (view.s === 1 && view.y > SWIPE_CLOSE && e.type === 'pointerup') { onClose(); return }
    if (view.s === 1) setView(REST)
    if (moved.current) return
    const doubleTap = e.timeStamp - lastTap.current < 300
    lastTap.current = doubleTap ? 0 : e.timeStamp
    if (doubleTap) setView(view.s > 1 ? REST : { ...REST, s: TAP_ZOOM })
  }
  return { view, active, handlers: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } }
}

function PhotoViewer({ person, onClose }: { person: Person; onClose: () => void }) {
  useBackClose(onClose)
  const { view, active, handlers } = usePhotoGestures(onClose)
  const title = `${person.name ?? 'Profile'}'s photo`
  // Portal: a sheet's slide-in transform would otherwise trap this fixed layer inside the sheet
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
      style={{ position: 'fixed', inset: 0, zIndex: 960, background: '#000', overflow: 'hidden', animation: 'fadeIn 0.15s ease' }}>
      <div {...handlers} style={{ position: 'absolute', inset: 0, touchAction: 'none', transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`, transition: active ? 'none' : 'transform 0.2s ease' }}>
        {person.photo_url
          ? <MediaImg src={person.photo_url} alt={title} style={media} />
          : <MediaVideo src={person.video_url} style={media} autoPlay muted loop playsInline fallback={<p style={{ color: '#9497aa', textAlign: 'center', paddingTop: '45vh' }}>Add an email to your account to watch videos.</p>} />}
      </div>
      <NavButton kind="close" label="Close photo" onClick={onClose}
        style={{ position: 'absolute', top: 'calc(12px + env(safe-area-inset-top))', right: 12, background: 'rgba(0,0,0,0.6)' }} />
    </div>,
    document.body,
  )
}

/** Wrap an avatar to make it open full screen. Emoji-only profiles have nothing to enlarge, so they stay plain. */
export function EnlargeablePhoto({ person, children }: { person: Person; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  if (!person.photo_url && !person.video_url) return <>{children}</>
  return (
    <>
      <button type="button" aria-label={`View ${person.name ?? 'profile'}'s photo`} onClick={() => setOpen(true)}
        style={{ display: 'block', padding: 0, borderRadius: '50%', cursor: 'zoom-in', flexShrink: 0 }}>{children}</button>
      {open && <PhotoViewer person={person} onClose={() => setOpen(false)} />}
    </>
  )
}
