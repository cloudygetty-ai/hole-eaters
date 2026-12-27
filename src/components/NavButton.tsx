import type { CSSProperties } from 'react'
import { ChevronLeft, X } from 'lucide-react'

// The one back/close control for every screen and sheet: 44px, the smallest size a thumb hits reliably.
export function NavButton({ kind, label, onClick, style }: { kind: 'back' | 'close'; label: string; onClick: () => void; style?: CSSProperties }) {
  const Icon = kind === 'back' ? ChevronLeft : X
  return (
    <button type="button" aria-label={label} onClick={onClick}
      style={{ width: 44, height: 44, flexShrink: 0, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', color: '#f0f0f5', display: 'flex', alignItems: 'center', justifyContent: 'center', ...style }}>
      <Icon size={kind === 'back' ? 26 : 22} strokeWidth={2.25} aria-hidden />
    </button>
  )
}

/** Close button pinned to the top-right corner of a scrolling sheet. Render it as the sheet's first child. */
export function StickyClose({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div style={{ position: 'sticky', top: 0, height: 0, zIndex: 5 }}>
      <NavButton kind="close" label={label} onClick={onClick} style={{ position: 'absolute', top: 10, right: 10, background: 'rgba(0,0,0,0.6)' }} />
    </div>
  )
}
