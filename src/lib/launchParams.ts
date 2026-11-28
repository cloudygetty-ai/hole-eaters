// One-shot flags in the launch URL, used by the Home Screen shortcuts in public/manifest.webmanifest
// (e.g. "Go ghost" opens /app?tab=map&ghost=1). A flag is read once and taken out of the address bar,
// so reloading the app doesn't repeat what the shortcut did.

export function takeLaunchFlag(name: string): boolean {
  try {
    const url = new URL(window.location.href)
    if (url.searchParams.get(name) !== '1') return false
    url.searchParams.delete(name)
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    return true
  } catch { return false }
}
