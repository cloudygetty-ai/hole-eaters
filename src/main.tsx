import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/theme.css'
import App from './App.tsx'
import { captureAttribution } from './lib/attribution'
import { initHoliday } from './seasonal/holiday'

// Direct /app links (and boot.js redirects, which keep the query string) count for attribution too.
captureAttribution()
initHoliday('app')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Register service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
