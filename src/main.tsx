import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { isNativeApp, platformName } from './lib/platform'
import './styles.css'

if (isNativeApp()) {
  document.documentElement.classList.add('native-app')
  document.documentElement.dataset.platform = platformName()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
