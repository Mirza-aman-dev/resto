import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

const rootElement = document.getElementById('root')
const root = createRoot(rootElement)

window.__restoUnmountRoot = () => {
  try {
    root.unmount()
  } catch (_e) {
    // Ignore if already unmounted
  }
}

root.render(
  <StrictMode>
    <App />
  </StrictMode>
)
