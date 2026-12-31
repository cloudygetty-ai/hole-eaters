import './holiday.css'

// Christmas Dec 1–26, New Year's Dec 27 – Jan 6, in the visitor's local time. Turns itself off after.
// Preview any time with ?holiday=on, turn off with ?holiday=off (remembered on this device).
const KEY = 'he-holiday'

const isNewYear = (now = new Date()) => now.getMonth() === 0 ? now.getDate() <= 6 : now.getMonth() === 11 && now.getDate() >= 27

export function holidayActive(now = new Date()): boolean {
  try {
    const q = new URLSearchParams(location.search).get('holiday')
    if (q === 'on' || q === 'off') localStorage.setItem(KEY, q)
    const pref = localStorage.getItem(KEY)
    if (pref === 'on') return true
    if (pref === 'off') return false
  } catch { /* storage blocked: fall back to the calendar */ }
  return now.getMonth() === 11 || isNewYear(now)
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

// Original tree art in the Velvet Room palette: pine tiers, brass star, garland, twinkling baubles, gifts.
const TREE_SVG = `<svg viewBox="0 0 120 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Christmas tree">
  <defs>
    <linearGradient id="xt-pine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3F8F68"/><stop offset="1" stop-color="#143A2B"/></linearGradient>
    <radialGradient id="xt-star" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFF4D6"/><stop offset=".55" stop-color="#E0C08A"/><stop offset="1" stop-color="#B18A55"/></radialGradient>
  </defs>
  <ellipse cx="60" cy="160" rx="50" ry="6" fill="#000" opacity=".35"/>
  <rect x="53" y="132" width="14" height="20" rx="2" fill="#4A2A1C"/>
  <path d="M60 48 L100 104 H20 Z" fill="url(#xt-pine)"/>
  <path d="M60 30 L92 78 H28 Z" fill="url(#xt-pine)"/>
  <path d="M60 14 L84 52 H36 Z" fill="url(#xt-pine)"/>
  <path d="M60 64 L110 138 H10 Z" fill="url(#xt-pine)"/>
  <g fill="none" stroke="#E0C08A" stroke-width="1.6" stroke-linecap="round" opacity=".9">
    <path d="M42 46 Q60 56 80 44"/><path d="M34 72 Q60 86 88 70"/><path d="M26 100 Q60 116 96 98"/><path d="M18 130 Q60 146 104 128"/>
  </g>
  <g class="xt-baubles">
    <circle cx="52" cy="40" r="3.4" fill="#D94A63"/><circle cx="70" cy="49" r="3" fill="#EFE6DA"/>
    <circle cx="44" cy="70" r="3.8" fill="#E0C08A"/><circle cx="64" cy="79" r="3.6" fill="#D94A63"/><circle cx="82" cy="70" r="3.2" fill="#EFE6DA"/>
    <circle cx="36" cy="100" r="4" fill="#D94A63"/><circle cx="56" cy="108" r="3.6" fill="#EFE6DA"/><circle cx="78" cy="106" r="4" fill="#E0C08A"/><circle cx="92" cy="98" r="3.2" fill="#D94A63"/>
    <circle cx="26" cy="128" r="4" fill="#E0C08A"/><circle cx="48" cy="138" r="4.2" fill="#D94A63"/><circle cx="72" cy="137" r="4" fill="#EFE6DA"/><circle cx="96" cy="128" r="4" fill="#D94A63"/>
  </g>
  <path class="xt-star" d="M60 0 L64.7 9.5 L75 11 L67.5 18.3 L69.3 28.6 L60 23.7 L50.7 28.6 L52.5 18.3 L45 11 L55.3 9.5 Z" fill="url(#xt-star)"/>
  <rect x="14" y="142" width="22" height="16" rx="1.5" fill="#B22B44"/><rect x="23.5" y="142" width="3" height="16" fill="#E0C08A"/>
  <rect x="84" y="140" width="24" height="18" rx="1.5" fill="#1E4D3A"/><rect x="94.5" y="140" width="3" height="18" fill="#E0C08A"/>
  <rect x="38" y="148" width="16" height="11" rx="1.5" fill="#E0C08A"/><rect x="44.5" y="148" width="3" height="11" fill="#B22B44"/>
</svg>`

// Original mirror ball in the same palette: hangs from the string of lights, facets twinkle.
const BALL_SVG = `<svg viewBox="0 0 120 170" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Disco ball">
  <defs>
    <radialGradient id="ny-ball" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFF4D6"/><stop offset=".45" stop-color="#E0C08A"/><stop offset="1" stop-color="#5A3A22"/></radialGradient>
    <clipPath id="ny-clip"><circle cx="60" cy="112" r="44"/></clipPath>
  </defs>
  <path d="M60 0 V62" stroke="#B18A55" stroke-width="1.5"/>
  <rect x="53" y="60" width="14" height="10" rx="2" fill="#B18A55"/>
  <circle cx="60" cy="112" r="44" fill="url(#ny-ball)"/>
  <g clip-path="url(#ny-clip)">
    <g class="ny-facets">
      <path d="M36 84h11v10H36z" fill="#FFF9EA"/><path d="M62 80h11v10H62z" fill="#D94A63"/><path d="M24 104h11v11H24z" fill="#EFE6DA"/>
      <path d="M50 101h12v11H50z" fill="#FFF9EA"/><path d="M80 98h11v11H80z" fill="#FFF4D6"/><path d="M38 124h11v10H38z" fill="#D94A63"/>
      <path d="M66 122h12v11H66z" fill="#EFE6DA"/><path d="M52 140h11v10H52z" fill="#FFF4D6"/><path d="M88 118h11v10H88z" fill="#D94A63"/>
    </g>
    <g fill="none" stroke="#2A1710" stroke-width="1.2" opacity=".6">
      <path d="M16 79Q60 89 104 79M16 91Q60 102 104 91M16 104Q60 116 104 104M16 118Q60 130 104 118M16 131Q60 142 104 131M16 143Q60 153 104 143"/>
      <path d="M60 68V156"/><ellipse cx="60" cy="112" rx="13" ry="44"/><ellipse cx="60" cy="112" rx="26" ry="44"/><ellipse cx="60" cy="112" rx="37" ry="44"/>
    </g>
  </g>
  <path class="ny-glint" d="M42 80 L45 91 L56 94 L45 97 L42 108 L39 97 L28 94 L39 91 Z" fill="#FFFDF5"/>
</svg>`

function addOrnament(newYear: boolean) {
  const gate = document.querySelector('.gate')
  if (!gate || gate.querySelector('.xmas-tree')) return
  const ornament = document.createElement('div')
  ornament.className = newYear ? 'xmas-tree ny-ball' : 'xmas-tree'
  ornament.innerHTML = newYear ? BALL_SVG : TREE_SVG
  gate.appendChild(ornament)
}

function greetingText(now = new Date()): string {
  if (!isNewYear(now)) return 'Happy Hole-idays'
  return `Happy New Rear ${now.getFullYear() + (now.getMonth() === 11 ? 1 : 0)}`
}

function addGreeting() {
  const title = document.getElementById('gate-title')
  if (!title || document.querySelector('.xmas-greeting')) return
  const p = document.createElement('p')
  p.className = 'xmas-greeting reveal'
  p.style.setProperty('--d', '1')
  p.textContent = greetingText()
  title.before(p)
}

export function initHoliday(where: 'landing' | 'app') {
  if (!holidayActive()) return
  const newYear = isNewYear()
  document.documentElement.classList.add('is-holiday')
  document.documentElement.classList.toggle('is-newyear', newYear)
  const run = () => {
    addLights()
    if (where === 'landing') { addSnow(); addGreeting(); addOrnament(newYear) }
    else addSnow(20000)
  }
  if (document.body) run()
  else document.addEventListener('DOMContentLoaded', run, { once: true })
}
