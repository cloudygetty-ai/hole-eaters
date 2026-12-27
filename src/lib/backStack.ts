// Makes the phone's back button / edge swipe close whatever is on top (photo → profile → tab) instead
// of leaving the site. Every open layer owns one history entry, tagged with its depth in history.state.
import { useEffect, useRef } from 'react'

interface Layer { close: () => void; escape: boolean }

const layers: Layer[] = []
const rawDepth = () => (window.history.state?.heDepth as number | undefined) ?? 0
// After a reload, entries from before it are still underneath. They count as "outside" the app: jumping
// over them with history.go() while the page boots can abort the load and leave a blank screen.
let base = rawDepth()
let depth = 0                 // entries of ours, above `base`, at or below the current position
function readDepth() {
  base = Math.min(base, rawDepth())
  return rawDepth() - base
}
let traversing = false        // our own history.go() is in flight
let timer: ReturnType<typeof setTimeout> | undefined

// Closing is deferred so "close this, open that" in one tap reuses the entry instead of touching history
function scheduleSync() {
  clearTimeout(timer)
  timer = setTimeout(sync, 0)
}

function sync() {
  if (traversing) return
  while (depth < layers.length) {
    depth += 1
    window.history.pushState({ ...window.history.state, heDepth: base + depth }, '')
  }
  if (depth > layers.length) {
    traversing = true
    window.history.go(layers.length - depth)
    // Failsafe: if the browser ignores go(), don't leave back handling stuck
    setTimeout(() => { if (traversing) { traversing = false; depth = readDepth() } }, 1000)
  }
}

window.addEventListener('popstate', () => {
  depth = readDepth()
  if (traversing) traversing = false
  else layers.slice(depth).reverse().forEach(l => l.close())
  scheduleSync() // a layer that refused to close (e.g. "End video?") gets its entry back
})

window.addEventListener('keydown', e => {
  const top = layers.at(-1)
  if (e.key === 'Escape' && !e.defaultPrevented && top?.escape) top.close()
})

/** While `open`, the back button calls `onClose`. Escape does too unless `escape` is false. */
export function useBackClose(onClose: () => void, open = true, escape = true) {
  const latest = useRef(onClose)
  useEffect(() => { latest.current = onClose })
  useEffect(() => {
    if (!open) return
    const layer: Layer = { close: () => latest.current(), escape }
    layers.push(layer)
    if (layers.length > depth) sync() // at once: a quick back press must find this layer's entry
    return () => { layers.splice(layers.indexOf(layer), 1); scheduleSync() }
  }, [open, escape])
}
