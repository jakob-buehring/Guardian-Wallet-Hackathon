import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Beim (Neu-)Laden immer oben auf der Landingpage starten.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
if (window.location.hash && !window.location.hash.startsWith('#/')) history.replaceState(null, '', window.location.pathname + window.location.search)
window.scrollTo(0, 0)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
