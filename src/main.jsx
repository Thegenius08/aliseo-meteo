import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './components/glass/liquid-glass.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { getA11ySettings, applyA11ySettings } from './services/accessibility.js'
import { resolveQuality, applyPerfClass } from './services/perfQuality.js'
import { applyLiquidGlassAttributes } from './services/liquidGlass.js'

// Applica le preferenze salvate PRIMA del primo render: niente sfarfallii
// di font/contrasto/qualità all'apertura (fondamentale in PWA su iPhone).
try {
  const saved = getA11ySettings();
  applyA11ySettings(saved);
  applyPerfClass(resolveQuality(saved.quality));
  // Liquid Glass iOS 27: attributi su <html> prima del paint (localStorage).
  applyLiquidGlassAttributes();
} catch {
  // preferenze illeggibili: si parte dai default, l'app resta usabile
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {/* ErrorBoundary fuori da App: intercetta anche i crash del primo render */}
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
