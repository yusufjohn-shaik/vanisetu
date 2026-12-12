import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { Ambulance, AudioLines, PhoneCall, Siren, TriangleAlert, Volume2, X } from 'lucide-react'
import {
  EMERGENCY_PHONETIC,
  EMERGENCY_PHRASES,
  LANGUAGES,
  LOCAL_LANGS,
  type LangCode,
} from '../data/languages'
import { UI_EXTRA } from '../data/uiStrings'
import { playAlarm, stopAlarm, vibrate } from '../lib/audio'
import { hapticNotify, hapticTap } from '../lib/haptics'
import { tts } from '../lib/tts'
import { EASE_OUT, SPRING_TACTILE } from './MotionProvider'

const HOLD_DIAL_MS = 1100

interface HoldDialButtonProps {
  number: string
  subtitle: string
  className: string
  ariaLabel: string
  icon: ReactNode
  onActivate: () => void
}

function HoldDialButton({ number, subtitle, className, ariaLabel, icon, onActivate }: HoldDialButtonProps) {
  const [progress, setProgress] = useState(0)
  const [hint, setHint] = useState(false)
  const rafRef = useRef<number | null>(null)
  const hintTimerRef = useRef<number | null>(null)
  const confirmedRef = useRef(false)

  const clearHold = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    setProgress(0)
  }

  useEffect(() => {
    return () => {
      clearHold()
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current)
    }
  }, [])

  const showHoldHint = () => {
    setHint(true)
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current)
    hintTimerRef.current = window.setTimeout(() => setHint(false), 2000)
  }

  const startHold = () => {
    if (rafRef.current !== null) return
    confirmedRef.current = false
    setHint(false)
    void hapticTap('light')
    const startedAt = performance.now()
    const step = (now: number) => {
      const ratio = Math.min(1, (now - startedAt) / HOLD_DIAL_MS)
      setProgress(ratio)
      if (ratio >= 1) {
        rafRef.current = null
        confirmedRef.current = true
        void hapticNotify('success')
        onActivate()
        window.location.href = `tel:${number}`
        return
      }
      rafRef.current = requestAnimationFrame(step)
    }
    rafRef.current = requestAnimationFrame(step)
  }

  const cancelHold = () => {
    if (rafRef.current === null) return
    clearHold()
    if (!confirmedRef.current) showHoldHint()
  }

  return (
    <m.a
      className={`${className}${progress > 0 ? ' is-holding' : ''}`}
      href={`tel:${number}`}
      aria-label={ariaLabel}
      onPointerDown={(event) => {
        if (event.button !== 0 && event.pointerType === 'mouse') return
        startHold()
      }}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
      onClick={(event) => {
        if (!confirmedRef.current) {
          event.preventDefault()
          showHoldHint()
        }
        confirmedRef.current = false
      }}
      whileTap={{ scale: 0.97 }}
      transition={SPRING_TACTILE}
    >
      <span className="dial-hold-fill" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
      <span className="dial-icon">{icon}</span>
      <span className="dial-copy">
        <strong>{number}</strong>
        <small>{progress > 0 ? 'Keep holding…' : hint ? `Hold 1s to call ${number}` : subtitle}</small>
      </span>
      <PhoneCall size={20} className="dial-call" />
    </m.a>
  )
}

interface EmergencyOverlayProps {
  open: boolean
  workerLang: LangCode
  localLang: LangCode
  uiLang: LangCode
  onClose: () => void
  onLangChange: (lang: LangCode) => void
}

const ENGLISH_MESSAGE = 'Emergency: a worker needs urgent medical or safety help.'

export function EmergencyOverlay({
  open,
  workerLang,
  localLang,
  uiLang,
  onClose,
  onLangChange,
}: EmergencyOverlayProps) {
  const [speaking, setSpeaking] = useState(false)
  const [muted, setMuted] = useState(false)
  const screenRef = useRef<HTMLDivElement | null>(null)
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const localLangRef = useRef(localLang)
  const onCloseRef = useRef(onClose)
  localLangRef.current = localLang
  onCloseRef.current = onClose
  const local = LANGUAGES[localLang]
  const worker = LANGUAGES[workerLang]
  const extra = UI_EXTRA[uiLang]

  const speakNow = (lang: LangCode) => {
    tts.stop()
    setMuted(false)
    setSpeaking(true)
    void tts.speak(EMERGENCY_PHRASES[lang], lang, {
      rate: 1.04,
      pitch: 1.03,
      volume: 1,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    })
  }

  useEffect(() => {
    if (!open) {
      stopAlarm()
      tts.stop()
      setSpeaking(false)
      setMuted(false)
      return
    }
    setMuted(false)
    void hapticNotify('error')
    vibrate([120, 80, 120, 80, 220])
    playAlarm()
    const timer = window.setTimeout(() => speakNow(localLangRef.current), 1900)
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 100)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        stopAlarm()
        tts.stop()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const container = screenRef.current
      if (!container) return
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((node) => node.offsetParent !== null)
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', onKey)
      stopAlarm()
      tts.stop()
    }
  }, [open])

  const toggleSound = () => {
    void hapticTap('light')
    if (muted) {
      setMuted(false)
      playAlarm()
    } else {
      stopAlarm()
      tts.stop()
      setSpeaking(false)
      setMuted(true)
    }
  }

  const chooseLanguage = (lang: LangCode) => {
    void hapticTap('light')
    onLangChange(lang)
    speakNow(lang)
  }

  const close = () => {
    stopAlarm()
    tts.stop()
    setSpeaking(false)
    onClose()
  }

  return (
    <AnimatePresence>
      {open && (
        <m.div
          ref={screenRef}
          className="emergency-screen"
          role="dialog"
          aria-modal="true"
          aria-labelledby="emergency-title"
          initial={{ opacity: 0, scale: 0.985 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.985 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
        >
          <header className="emergency-head">
            <span className="sos-badge">
              <Siren size={18} />
              SOS
            </span>
            <span className="emergency-head-title">{extra.emergencyModeLabel}</span>
            <button ref={closeRef} type="button" className="emergency-close" onClick={close} aria-label="Close emergency mode">
              <X size={22} />
            </button>
          </header>

          <main className="emergency-main">
            <div className="emergency-alert">
              <span className="emergency-alert-icon">
                <TriangleAlert size={26} />
              </span>
              <div>
                <h1 id="emergency-title">{extra.emergencyTitle}</h1>
                <p>{extra.emergencySub}</p>
              </div>
              <button
                type="button"
                className={`emergency-speaking ${speaking ? 'on' : ''}`}
                aria-pressed={!muted}
                onClick={toggleSound}
              >
                <AudioLines size={15} />
                {muted ? extra.emergencySoundMuted : speaking ? extra.emergencySpeaking : extra.emergencySoundOn}
              </button>
            </div>

            {uiLang === 'eng' && (
              <div className="emergency-message-card">
                <span className="emergency-message-label">English</span>
                <p>{ENGLISH_MESSAGE}</p>
              </div>
            )}

            <div className="emergency-message-card is-local" lang={local.code}>
              <span className="emergency-message-label">
                {local.native} · {local.name}
              </span>
              <p>{EMERGENCY_PHRASES[localLang]}</p>
              <small>{EMERGENCY_PHONETIC[localLang]}</small>
            </div>

            <div className="emergency-worker-line" lang={worker.code}>
              <span>{worker.native}</span>
              <p>{EMERGENCY_PHRASES[workerLang]}</p>
            </div>

            <div className="emergency-dials">
              <HoldDialButton
                number="108"
                subtitle="Ambulance · hold"
                className="dial-btn ambulance"
                ariaLabel="Call 108 ambulance"
                icon={<Ambulance size={26} />}
                onActivate={() => {
                  stopAlarm()
                  tts.stop()
                }}
              />
              <HoldDialButton
                number="112"
                subtitle="Emergency · hold"
                className="dial-btn all-emergency"
                ariaLabel="Call 112 national emergency number"
                icon={<Siren size={26} />}
                onActivate={() => {
                  stopAlarm()
                  tts.stop()
                }}
              />
            </div>

            <div className="emergency-controls">
              <button type="button" className="speak-again-btn" onClick={() => speakNow(localLang)}>
                <Volume2 size={17} />
                {extra.emergencySpeakAgain}
              </button>
              <div className="emergency-langs" role="group" aria-label="Emergency language">
                {LOCAL_LANGS.map((code) => {
                  const language = LANGUAGES[code]
                  return (
                    <button
                      key={code}
                      type="button"
                      className={`emergency-lang-pill ${code === localLang ? 'is-active' : ''}`}
                      aria-pressed={code === localLang}
                      onClick={() => chooseLanguage(code)}
                    >
                      {language.native}
                    </button>
                  )
                })}
              </div>
            </div>

            <p className="emergency-note">{extra.emergencyNote}</p>
          </main>
        </m.div>
      )}
    </AnimatePresence>
  )
}
