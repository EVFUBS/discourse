import { createRoot } from 'react-dom/client'
import { startGlow } from './glow'
import { SettingsApp } from './SettingsApp'
import './styles.css'

const root = document.getElementById('root')!

// Both windows load this page; the hash says which one this is.
if (location.hash === '#glow') {
  document.documentElement.classList.add('overlay')
  startGlow(root)
} else createRoot(root).render(<SettingsApp />)
