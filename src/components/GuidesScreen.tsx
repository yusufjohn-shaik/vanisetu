import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, PhoneCall, Siren } from 'lucide-react'
import { LANGUAGES, type LangCode } from '../data/languages'
import { GUIDE_SCENARIOS, SCENARIO_BY_ID } from '../data/scenarios'
import type { GuideCategory } from '../data/scenarioTypes'
import { hapticNotify, hapticTap } from '../lib/haptics'
import { GuideIconView } from './Icon'

interface GuidesScreenProps {
  workerLang: LangCode
  localLang: LangCode
  wisprReady: boolean
  aiReady: boolean
  onBack: () => void
  onPick: (scenarioId: string) => void
  onOpenAllGuides: () => void
  onEmergency: () => void
}

const FEATURED_GUIDES = ['helmet-needed', 'cut-bleeding', 'daily-wage-confirm', 'live-wire']

const TILE_ACCENT: Record<GuideCategory, string> = {
  work: 'var(--worker)',
  health: 'var(--red)',
  pay: 'var(--local)',
}

const firstSentence = (text: string) => text.split(/(?<=[।.!?])\s/)[0] ?? text

export function GuidesScreen({
  workerLang,
  localLang,
  wisprReady,
  aiReady,
  onBack,
  onPick,
  onOpenAllGuides,
  onEmergency,
}: GuidesScreenProps) {
  const [holding, setHolding] = useState(false)
  const [progress, setProgress] = useState(0)
  const holdTimerRef = useRef<number | null>(null)
  const tickRef = useRef<number | null>(null)
  const completedRef = useRef(false)
  const holdStartedRef = useRef(0)

  const cloudReady = wisprReady || aiReady
  const worker = LANGUAGES[workerLang]
  const local = LANGUAGES[localLang]
  const guides = FEATURED_GUIDES.map((id) => SCENARIO_BY_ID[id]).filter(Boolean)

  useEffect(
    () => () => {
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current)
      if (tickRef.current) window.clearInterval(tickRef.current)
    },
    [],
  )

  const clearHold = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
    if (tickRef.current) {
      window.clearInterval(tickRef.current)
      tickRef.current = null
    }
  }

  const startHold = () => {
    if (holding) return
    completedRef.current = false
    holdStartedRef.current = performance.now()
    setHolding(true)
    setProgress(0)
    void hapticTap('medium')
    tickRef.current = window.setInterval(() => {
      const elapsed = performance.now() - holdStartedRef.current
      setProgress(Math.min(100, (elapsed / 2000) * 100))
    }, 50)
    holdTimerRef.current = window.setTimeout(() => {
      completedRef.current = true
      clearHold()
      setHolding(false)
      setProgress(0)
      void hapticNotify('warning')
      onEmergency()
    }, 2000)
  }

  const cancelHold = () => {
    if (completedRef.current) return
    clearHold()
    setHolding(false)
    setProgress(0)
  }

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.preventDefault()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Older browsers may not support pointer capture.
    }
    startHold()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    event.preventDefault()
    if (!event.repeat) startHold()
  }

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    event.preventDefault()
    cancelHold()
  }

  return (
    <section className="guides-screen" aria-label="Picture guides">
      <header className="guides-head">
        <button type="button" className="guides-back" onClick={onBack} aria-label="Back to walkie-talkie">
          <ArrowLeft size={20} />
        </button>
        <h1 className="guides-title">Picture Guides</h1>
        <span className={`guides-status ${cloudReady ? 'is-online' : ''}`}>
          <span className="guides-status-dot" aria-hidden="true" />
          {cloudReady ? 'Cloud ready' : 'Offline · device'}
        </span>
      </header>

      <div className="guides-scroll">
        <div className={`guides-offline-banner ${cloudReady ? 'is-online' : ''}`}>
          <strong>{cloudReady ? 'Offline pack + cloud boost ready' : 'No network needed — on-device pack'}</strong>
          <p>
            <strong>{GUIDE_SCENARIOS.length} picture guides</strong> · offline translations · device voice
          </p>
          <p>Auto-boosts with Wispr Flow + AI when a key is saved.</p>
        </div>

        <div className="guide-tile-grid">
          {guides.map((scenario) => (
            <button
              key={scenario.id}
              type="button"
              className="guide-tile"
              style={{ '--tile-accent': TILE_ACCENT[scenario.category] } as CSSProperties}
              onClick={() => {
                void hapticTap('medium')
                onPick(scenario.id)
              }}
              aria-label={`Translate and speak: ${scenario.title}, into ${local.name}`}
            >
              <span className="guide-tile-icon" aria-hidden="true">
                <GuideIconView name={scenario.icon} size={30} />
              </span>
              <span className="guide-tile-title" lang={workerLang}>
                {firstSentence(scenario.phrases[workerLang].text)}
              </span>
              <span className="guide-tile-sub" lang={localLang}>
                {firstSentence(scenario.phrases[localLang].text)}
              </span>
              <span className="guide-tile-cta">Tap to speak</span>
            </button>
          ))}
        </div>

        <button type="button" className="guides-all-btn" onClick={onOpenAllGuides}>
          <BookOpen size={14} aria-hidden="true" />
          All {GUIDE_SCENARIOS.length} picture guides
          <ArrowRight size={13} aria-hidden="true" />
        </button>

        <div className="guides-relay-card">
          <div className="guides-relay-copy">
            <strong>Nearby Two-Phone Relay</strong>
            <span>Link a supervisor phone without internet · native Wi-Fi Direct / BLE</span>
          </div>
          <button
            type="button"
            className="guides-relay-btn"
            disabled
            title="Two-phone relay requires the native Android build. Not available in this web preview."
          >
            Pair
          </button>
        </div>

        <div className={`guides-sos-card ${holding ? 'is-holding' : ''}`}>
          <button
            type="button"
            className="guides-sos-badge"
            onPointerDown={handlePointerDown}
            onPointerUp={cancelHold}
            onPointerCancel={cancelHold}
            onPointerLeave={cancelHold}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            aria-label="Hold for 2 seconds to open Emergency Mode"
          >
            SOS 112
          </button>
          <div className="guides-sos-copy">
            <strong>{holding ? `Keep holding… ${Math.round(progress)}%` : 'Hold 2s for Emergency'}</strong>
            <span>Opens the 112 call card + spoken alert</span>
          </div>
          <PhoneCall size={16} aria-hidden="true" style={{ color: 'var(--red)', flex: 'none' }} />
          {holding && (
            <span className="guides-sos-progress" style={{ width: `${progress}%` }} aria-hidden="true" />
          )}
        </div>

        <p className="guides-footnote" style={{ margin: 0, textAlign: 'center' }}>
          {worker.native} → {local.native} · {GUIDE_SCENARIOS.length} field situations · works offline
        </p>
      </div>
    </section>
  )
}
