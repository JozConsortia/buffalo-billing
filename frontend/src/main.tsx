import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Clicking into a number box (qty, price…) selects what's there, so typing replaces it
// instead of turning "1" into "14".
let justFocused: HTMLInputElement | null = null
document.addEventListener('focusin', e => {
  const el = e.target
  if (el instanceof HTMLInputElement && el.type === 'number') {
    el.select()
    justFocused = el
  }
})
// the mouse-up that follows a click would otherwise clear the selection again
document.addEventListener('mouseup', e => {
  if (justFocused && e.target === justFocused) e.preventDefault()
  justFocused = null
}, true)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
