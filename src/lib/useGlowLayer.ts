import { useCallback, useEffect, useRef, useState } from 'react'
import type * as maplibregl from 'maplibre-gl'
import type { MapLib } from './mapLib'
import { getGlows, type Glow } from './afterglow'
import { glowMarkerEl } from './glowMarker'

const REFRESH_MS = 60_000 // strengths fade and new glows pass their delay; a minute is plenty

async function glowsInView(map: maplibregl.Map): Promise<Glow[]> {
  // Zoomed out past neighbourhood level, glows would just be noise
  if (map.getZoom() < 11) return []
  const b = map.getBounds()
  return getGlows({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() })
}

/** Loads glows in view after each pan/zoom (and once a minute) and keeps their markers on the map.
 *  `ml` is the lazily loaded map library (see mapLib.ts): a static import would put MapLibre back in the app shell. */
export function useGlowLayer(ml: MapLib | null, map: maplibregl.Map | null, ready: boolean, enabled: boolean, onOpen: (g: Glow) => void) {
  const [glows, setGlows] = useState<Glow[]>([])
  const markers = useRef<maplibregl.Marker[]>([])
  const openRef = useRef(onOpen)
  useEffect(() => { openRef.current = onOpen }, [onOpen])

  const load = useCallback(async () => {
    if (!map || !enabled) return
    setGlows(await glowsInView(map))
  }, [map, enabled])

  useEffect(() => {
    if (!map || !ready || !enabled) return
    let t: ReturnType<typeof setTimeout> | undefined
    const onMove = () => { clearTimeout(t); t = setTimeout(load, 400) }
    map.on('moveend', onMove)
    const poll = setInterval(load, REFRESH_MS)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first fetch for this view; state is only set after the network call
    void load()
    return () => { clearTimeout(t); clearInterval(poll); map.off('moveend', onMove) }
  }, [map, ready, enabled, load])

  useEffect(() => {
    markers.current.forEach(m => m.remove())
    markers.current = []
    if (!ml || !map || !ready || !enabled) return
    markers.current = glows.map(g => new ml.Marker({ element: glowMarkerEl(g, () => openRef.current(g)) }).setLngLat([g.lng, g.lat]).addTo(map))
    return () => { markers.current.forEach(m => m.remove()); markers.current = [] }
  }, [ml, glows, map, ready, enabled])

  return { glows: enabled ? glows : [], reload: load }
}
