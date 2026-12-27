// Mapillary street view: token check and nearest-photo lookup. Kept free of the viewer library so the
// app shell can decide whether to show the Street view button without loading ~1 MB of viewer code.
// The viewer itself lives in components/StreetView.tsx and is loaded only when someone opens it.

/** Free Mapillary client token (MLY|...), set in Vercel. Unset means the feature stays hidden. */
export const MAPILLARY_TOKEN = ((import.meta.env.VITE_MAPILLARY_TOKEN as string | undefined) ?? '').trim()
export const streetViewEnabled = MAPILLARY_TOKEN.length > 0

export interface NearestImage { id: string; meters: number }

interface GraphImage { id: string; computed_geometry?: { coordinates: [number, number] }; geometry?: { coordinates: [number, number] } }

// Search outward so a busy block opens on the closest photo and a quiet one still finds something nearby
const RADII_M = [60, 200, 500]
const M_PER_DEG_LAT = 111_320

function metersBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a))
}

function bbox(lat: number, lng: number, radiusM: number): string {
  const dLat = radiusM / M_PER_DEG_LAT
  const dLng = radiusM / (M_PER_DEG_LAT * Math.max(0.01, Math.cos((lat * Math.PI) / 180)))
  return [lng - dLng, lat - dLat, lng + dLng, lat + dLat].map(n => n.toFixed(6)).join(',')
}

function closest(images: GraphImage[], lat: number, lng: number): NearestImage | null {
  let best: NearestImage | null = null
  for (const img of images) {
    const c = img.computed_geometry?.coordinates ?? img.geometry?.coordinates
    if (!c) continue
    const meters = metersBetween(lat, lng, c[1], c[0])
    if (!best || meters < best.meters) best = { id: img.id, meters }
  }
  return best
}

/** Closest Mapillary photo within 500 m, or null when the area has none. Throws on network/API errors. */
export async function findNearestImage(lat: number, lng: number, signal?: AbortSignal): Promise<NearestImage | null> {
  for (const radius of RADII_M) {
    const url = `https://graph.mapillary.com/images?access_token=${encodeURIComponent(MAPILLARY_TOKEN)}`
      + `&fields=id,computed_geometry,geometry&bbox=${bbox(lat, lng, radius)}&limit=100`
    const res = await fetch(url, { signal })
    if (!res.ok) throw new Error(`Mapillary search failed (${res.status})`)
    const body = await res.json() as { data?: GraphImage[] }
    const hit = closest(body.data ?? [], lat, lng)
    if (hit) return hit
  }
  return null
}
