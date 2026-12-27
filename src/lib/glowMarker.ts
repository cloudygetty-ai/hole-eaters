import { GLOW_MOODS, type Glow } from './afterglow'

/** DOM element for a MapLibre marker: a soft halo whose size and opacity follow the glow's strength.
 *  Built with textContent only: notes are user text. */
export function glowMarkerEl(g: Glow, onClick: () => void): HTMLElement {
  const mood = GLOW_MOODS[g.mood] ?? GLOW_MOODS.curious
  const s = Math.max(0.15, Math.min(1, g.strength))
  const size = Math.round(34 + 26 * s)
  const el = document.createElement('button')
  el.type = 'button'
  el.setAttribute('aria-label', `Glow: ${mood.label}${g.mine ? ' (yours)' : ''}`)
  // Above my own pin (z-index 100): you're usually standing on the glows you'd want to open; halos are translucent
  el.style.cssText = `z-index:150;width:${size}px;height:${size}px;border-radius:50%;cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;`
    + `background:radial-gradient(circle, ${mood.color}${alpha(0.55 * s)} 0%, ${mood.color}${alpha(0.18 * s)} 55%, transparent 72%);`
    + `border:${g.mine ? `1.5px dashed ${mood.color}` : '0'};opacity:${(0.45 + 0.55 * s).toFixed(2)}`
  const icon = document.createElement('span')
  icon.style.cssText = `font-size:${Math.round(14 + 6 * s)}px;line-height:1;filter:drop-shadow(0 0 6px ${mood.color})`
  icon.textContent = mood.icon
  el.appendChild(icon)
  el.addEventListener('click', e => { e.stopPropagation(); onClick() })
  return el
}

const alpha = (a: number) => Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0')
