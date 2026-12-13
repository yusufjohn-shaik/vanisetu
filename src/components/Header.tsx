import { useRef, useState } from 'react'
import { BookOpen, ChevronDown, Globe, HelpCircle, LockKeyhole, Play, Settings, Siren, Square } from 'lucide-react'
import { LANGUAGES, type LangCode } from '../data/languages'
import { getTourUiCopy } from '../data/tourLines'
import { UI_STRINGS } from '../data/uiStrings'
import { VaniSetuLogo, FaceToFaceIcon } from './Icon'
import { hapticTap } from '../lib/haptics'

interface HeaderProps {
  demoRunning: boolean
  flipped: boolean
  uiLang: LangCode
  showReplayTour?: boolean
  onToggleFlip: () => void
  onSimulate: () => void
  onStopDemo: () => void
  onGuides: () => void
  onEmergency: () => void
  onSettings: () => void
  onSettingsTap: () => void
  onOpenUiLang: () => void
  onReplayTour?: () => void
}

export function Header({
  demoRunning,
  flipped,
  uiLang,
  showReplayTour = false,
  onToggleFlip,
  onSimulate,
  onStopDemo,
  onGuides,
  onEmergency,
  onSettings,
  onSettingsTap,
  onOpenUiLang,
  onReplayTour,
}: HeaderProps) {
  const ui = UI_STRINGS[uiLang]
  const tourCopy = getTourUiCopy(uiLang)
  const currentUiLang = LANGUAGES[uiLang]
  const holdTimerRef = useRef<number | null>(null)
  const heldOpenRef = useRef(false)
  const [holdingSettings, setHoldingSettings] = useState(false)

  const clearHold = () => {
    setHoldingSettings(false)
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
  }

  const startHold = () => {
    clearHold()
    heldOpenRef.current = false
    setHoldingSettings(true)
    holdTimerRef.current = window.setTimeout(() => {
      heldOpenRef.current = true
      holdTimerRef.current = null
      setHoldingSettings(false)
      void hapticTap('medium')
      onSettings()
    }, 780)
  }

  const endHold = () => {
    const didHold = heldOpenRef.current
    clearHold()
    if (!didHold) {
      void hapticTap('light')
      onSettingsTap()
    }
    heldOpenRef.current = false
  }

  return (
    <header className="app-header">
      <div className="header-left">
        <div className="brand">
          <VaniSetuLogo size={34} />
          <div className="brand-copy">
            <span className="brand-name">VaniSetu</span>
            <span className="brand-hindi">वाणीसेतु</span>
          </div>
        </div>

        <button
          type="button"
          className="ui-lang-btn"
          onClick={() => {
            void hapticTap('light')
            onOpenUiLang()
          }}
          title={`${ui.changeUiLang}: ${currentUiLang.native} (${currentUiLang.name})`}
          aria-label={`${ui.changeUiLang} — ${currentUiLang.native}`}
        >
          <Globe size={13} aria-hidden="true" />
          <span className="ui-lang-btn-name">{currentUiLang.native}</span>
          <span className="ui-lang-btn-tag">{currentUiLang.tag}</span>
          <ChevronDown size={12} aria-hidden="true" />
        </button>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className={`header-btn simulate-btn ${demoRunning ? 'is-running' : ''}`}
          onClick={demoRunning ? onStopDemo : onSimulate}
          title={demoRunning ? 'Stop sample conversation' : 'Simulate Sample Conversation'}
          aria-label={demoRunning ? 'Stop — Stop sample conversation' : 'Demo — Simulate Sample Conversation'}
        >
          {demoRunning ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
          <span className="header-btn-label">{demoRunning ? ui.stopDemoLabel : ui.headerSample}</span>
        </button>

        <button
          type="button"
          className="header-btn guides-btn"
          data-tour-target="header-guides"
          onClick={onGuides}
          title="Open picture guides"
          aria-label="Guides — Open picture guides"
        >
          <BookOpen size={16} />
          <span className="header-btn-label">{ui.headerGuides}</span>
        </button>

        {showReplayTour && onReplayTour && (
          <button
            type="button"
            className="header-btn icon-only-btn tour-replay-header-btn"
            onClick={() => {
              void hapticTap('light')
              onReplayTour()
            }}
            title={tourCopy.replayTour}
            aria-label={`Replay tour — ${tourCopy.replayTour}`}
          >
            <HelpCircle size={16} />
          </button>
        )}

        <button
          type="button"
          className={`header-btn icon-only-btn flip-btn ${flipped ? 'is-active' : ''}`}
          onClick={() => {
            void hapticTap('light')
            onToggleFlip()
          }}
          aria-pressed={flipped}
          aria-label="Flip the conversation area 180 degrees for face-to-face table conversation"
          title="Face-to-face table mode"
        >
          <FaceToFaceIcon size={18} />
        </button>

        <button
          type="button"
          className="header-btn emergency-btn"
          onClick={onEmergency}
          title="Emergency mode — urgent help"
          aria-label="SOS — Open Emergency Mode"
        >
          <Siren size={16} />
          <span>SOS</span>
        </button>

        <button
          type="button"
          className={`header-btn icon-only-btn settings-lock-btn ${holdingSettings ? 'is-holding' : ''}`}
          onPointerDown={(event) => {
            if (event.button !== 0 && event.pointerType === 'mouse') return
            startHold()
          }}
          onPointerUp={endHold}
          onPointerLeave={clearHold}
          onPointerCancel={clearHold}
          onClick={(event) => {
            if (event.detail === 0) onSettings()
          }}
          title="Caregiver Setup — hold 1 second to open Settings"
          aria-label="Open settings"
        >
          <Settings size={16} />
          <LockKeyhole size={9} className="settings-lock-dot" aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}
