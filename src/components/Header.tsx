import { BookOpen, Play, Settings, Siren, Sparkles, Square } from 'lucide-react'
import { VaniSetuLogo } from './Icon'

interface HeaderProps {
  demoRunning: boolean
  aiReady: boolean
  onSimulate: () => void
  onStopDemo: () => void
  onGuides: () => void
  onEmergency: () => void
  onSettings: () => void
}

export function Header({
  demoRunning,
  aiReady,
  onSimulate,
  onStopDemo,
  onGuides,
  onEmergency,
  onSettings,
}: HeaderProps) {
  return (
    <header className="app-header">
      <div className="brand">
        <VaniSetuLogo size={38} />
        <div className="brand-copy">
          <div className="brand-line">
            <span className="brand-name">VaniSetu</span>
            <span className="brand-hindi">बोल सेतु</span>
          </div>
          <span className="brand-tagline">A voice bridge for every worker</span>
        </div>
      </div>

      <div className="header-actions">
        <span className={`mode-chip ${aiReady ? 'ai' : 'offline'}`} title={aiReady ? 'AI translator is on. Offline phrasebook is the backup.' : 'Works fully offline with 34 built-in scenarios.'}>
          <span className="mode-dot" />
          <span className="mode-text">{aiReady ? 'AI READY' : 'OFFLINE READY'}</span>
        </span>

        <button
          type="button"
          className={`header-btn simulate-btn ${demoRunning ? 'is-running' : ''}`}
          onClick={demoRunning ? onStopDemo : onSimulate}
          title={demoRunning ? 'Stop the sample conversation' : 'Simulate Sample Conversation'}
          aria-label={demoRunning ? 'Stop sample conversation' : 'Simulate Sample Conversation'}
        >
          {demoRunning ? <Square size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
          <span className="header-btn-label">{demoRunning ? 'Stop' : 'Simulate'}</span>
        </button>

        <button
          type="button"
          className="header-btn guides-btn"
          onClick={onGuides}
          title="Open voice picture guides"
          aria-label="Open picture guides"
        >
          <BookOpen size={17} />
          <span className="header-btn-label">Guides</span>
        </button>

        <button
          type="button"
          className="header-btn emergency-btn"
          onClick={onEmergency}
          title="Emergency mode — urgent help"
          aria-label="Open Emergency Mode"
        >
          <Siren size={18} />
          <span className="emergency-label">
            <span className="emergency-sos">SOS</span>
            <span className="emergency-word">Emergency</span>
          </span>
        </button>

        <button
          type="button"
          className="header-btn settings-btn"
          onClick={onSettings}
          title="Settings and API keys"
          aria-label="Open settings"
        >
          <Settings size={18} />
        </button>
      </div>

      <span className="header-spark" aria-hidden="true">
        <Sparkles size={12} />
      </span>
    </header>
  )
}
