import './holiday.css'

// Christmas season: Dec 1 – Jan 6 in the visitor's local time. Turns itself off after.
// Preview any time with ?holiday=on, turn off with ?holiday=off (remembered on this device).
const KEY = 'he-holiday'

export function holidayActive(now = new Date()): boolean {
  try {
    const q = new URLSearchParams(location.search).get('holiday')
    if (q === 'on' || q === 'off') localStorage.setItem(KEY, q)
    const pref = localStorage.getItem(KEY)
    if (pref === 'on') return true
    if (pref === 'off') return false
  } catch { /* storage blocked: fall back to the calendar */ }
  const m = now.getMonth()
  const d = now.getDate()
  return m === 11 || (m === 0 && d <= 6)
}

function addSnow(fadeAfterMs?: number) {
  const snow = document.createElement('div')
  snow.className = 'xmas-snow'
  snow.setAttribute('aria-hidden', 'true')
  document.body.appendChild(snow)
  if (fadeAfterMs) {
    // On the map, snow is a welcome flourish, not a permanent overlay.
    setTimeout(() => {
      snow.classList.add('xmas-snow--out')
      setTimeout(() => snow.remove(), 2000)
    }, fadeAfterMs)
  }
}

function addLights() {
  const lights = document.createElement('div')
  lights.className = 'xmas-lights'
  lights.setAttribute('aria-hidden', 'true')
  document.body.appendChild(lights)
}

function addGreeting() {
  const title = document.getElementById('gate-title')
  if (!title || document.querySelector('.xmas-greeting')) return
  const p = document.createElement('p')
  p.className = 'xmas-greeting reveal'
  p.style.setProperty('--d', '1')
  p.textContent = 'Happy Hole-idays'
  title.before(p)
}

export function initHoliday(where: 'landing' | 'app') {
  if (!holidayActive()) return
  document.documentElement.classList.add('is-holiday')
  const run = () => {
    addLights()
    if (where === 'landing') { addSnow(); addGreeting() }
    else addSnow(12000)
  }
  if (document.body) run()
  else document.addEventListener('DOMContentLoaded', run, { once: true })
}
