import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import { Globe, Mic, RotateCcw } from 'lucide-react'
import { LANGUAGES, type LangCode } from '../data/languages'
import { UI_STRINGS } from '../data/uiStrings'
import { EASE_OUT } from './MotionProvider'
import { hapticTap } from '../lib/haptics'

interface IntroStageProps {
  open: boolean
  uiLang: LangCode
  workerLang: LangCode
  localLang: LangCode
  /** Auto-open the UI language popup shortly after the bounce settles unless user interacts first. */
  suppressAutoPrompt: boolean
  /** Increment to replay the bounce from outside the stage (e.g. the language modal). */
  replaySignal?: number
  onStartSpeaking: () => void
  onExploreVoices: () => void
  onAutoPromptLang: () => void
}

const AUTO_LANG_POPUP_MS = 2400

export function IntroStage({
  open,
  uiLang,
  workerLang,
  localLang,
  suppressAutoPrompt,
  replaySignal = 0,
  onStartSpeaking,
  onExploreVoices,
  onAutoPromptLang,
}: IntroStageProps) {
  const ui = UI_STRINGS[uiLang]
  const pairLabel = `${LANGUAGES[workerLang].native} ⇄ ${LANGUAGES[localLang].native}`
  const prefersReducedMotion = useReducedMotion()
  const stageRef = useRef<HTMLElement | null>(null)
  const [replayingManually, setReplayingManually] = useState(false)

  const runReplay = useCallback(() => {
    setReplayingManually(true)
    const stage = stageRef.current
    if (stage) {
      stage.classList.remove('is-playing')
      void stage.offsetWidth
      stage.classList.add('is-playing')
    }
  }, [])

  useEffect(() => {
    if (!open || suppressAutoPrompt || replayingManually) return
    const delay = prefersReducedMotion ? 900 : AUTO_LANG_POPUP_MS
    const timer = window.setTimeout(() => {
      onAutoPromptLang()
    }, delay)
    return () => window.clearTimeout(timer)
  }, [open, suppressAutoPrompt, replayingManually, prefersReducedMotion, onAutoPromptLang])

  useEffect(() => {
    if (!replaySignal) return
    runReplay()
  }, [replaySignal, runReplay])

  useEffect(() => {
    if (!open) setReplayingManually(false)
  }, [open])

  const handleReplay = () => {
    void hapticTap('light')
    runReplay()
  }

  return (
    <AnimatePresence>
      {open && (
        <m.div
          className="intro-fullscreen"
          aria-label="VaniSetu animated intro"
          inert={suppressAutoPrompt || undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
        >
          <section ref={stageRef} id="intro-stage" className="intro-stage is-playing">
            <header className="intro-header anim-header">
              <div className="intro-pill">
                <span className="intro-pill-dot" aria-hidden="true" />
                <span>{pairLabel}</span>
              </div>

              <button
                id="replay-btn"
                type="button"
                className="intro-secondary-chip-btn"
                onClick={handleReplay}
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span>{ui.replayIntro}</span>
              </button>
            </header>

            <section className="intro-hero-section">
              <div className="intro-mic-rig">
                <span aria-hidden="true" className="intro-ripple anim-ripple-1" />
                <span aria-hidden="true" className="intro-ripple anim-ripple-2" />
                <span aria-hidden="true" className="intro-ripple anim-ripple-3" />
                <span aria-hidden="true" className="intro-mic-shadow anim-mic-shadow" />

                <div className="intro-mic-logo-box anim-logo">
                  <svg viewBox="0 0 120 120" className="intro-mic-svg" role="img" aria-label="Vanisetu microphone logo">
                    <rect x="44" y="20" width="32" height="52" rx="16" className="anim-mic-capsule" />
                    <path
                      d="M32 54 C32 72 44.5 85 60 85 C75.5 85 88 72 88 54"
                      fill="none"
                      strokeWidth="11"
                      strokeLinecap="round"
                      className="anim-mic-cradle"
                    />
                    <line
                      x1="60"
                      y1="85"
                      x2="60"
                      y2="100"
                      strokeWidth="11"
                      strokeLinecap="round"
                      className="anim-mic-stem"
                    />
                  </svg>
                </div>
              </div>

              <div className="intro-wave-bars anim-wave-group" aria-hidden="true">
                <span className="intro-wave-bar is-teal h-sm anim-wave-1" />
                <span className="intro-wave-bar is-amber h-lg anim-wave-2" />
                <span className="intro-wave-bar is-teal h-md anim-wave-3" />
                <span className="intro-wave-bar is-amber h-lg anim-wave-4" />
                <span className="intro-wave-bar is-teal h-sm anim-wave-5" />
              </div>

              <div className="intro-wordmark-stack">
                <h1 className="intro-wordmark anim-wordmark">VaniSetu</h1>
                <div className="intro-bridge-line anim-bridge" aria-hidden="true" />
                <p className="intro-tagline anim-tagline">
                  {uiLang === 'eng'
                    ? 'Speak naturally. Bridge every conversation in real time.'
                    : `${ui.emptyHeadline} — ${ui.emptySubheadline}`}
                </p>
              </div>

              <div className="intro-actions anim-actions">
                <button
                  type="button"
                  className="intro-cta-primary"
                  onClick={() => {
                    void hapticTap('medium')
                    onStartSpeaking()
                  }}
                >
                  <Mic size={18} aria-hidden="true" />
                  <span>{uiLang === 'eng' ? 'Start speaking' : ui.continueBtn}</span>
                </button>

                <button
                  type="button"
                  className="intro-cta-secondary"
                  onClick={() => {
                    void hapticTap('light')
                    onExploreVoices()
                  }}
                >
                  <Globe size={18} aria-hidden="true" />
                  <span>{uiLang === 'eng' ? 'Explore voices' : ui.changeUiLang}</span>
                </button>
              </div>
            </section>

            <footer className="intro-footer anim-footer">
              <span className="intro-footer-note">Press Start speaking or Replay intro anytime</span>
            </footer>
          </section>
        </m.div>
      )}
    </AnimatePresence>
  )
}
