import { useEffect, useRef, useState } from 'react'
import { Ambulance, AudioLines, PhoneCall, Siren, TriangleAlert, Volume2, X } from 'lucide-react'
import {
  EMERGENCY_PHONETIC,
  EMERGENCY_PHRASES,
  LANGUAGES,
  LOCAL_LANGS,
  type LangCode,
} from '../data/languages'
import { playAlarm, stopAlarm, vibrate } from '../lib/audio'
import { tts } from '../lib/tts'

interface EmergencyOverlayProps {
  open: boolean
  workerLang: LangCode
  localLang: LangCode
  onClose: () => void
  onLangChange: (lang: LangCode) => void
}

const ENGLISH_MESSAGE = 'Emergency! A worker needs urgent medical or safety help!'

export function EmergencyOverlay({ open, workerLang, localLang, onClose, onLangChange }: EmergencyOverlayProps) {
  const [speaking, setSpeaking] = useState(false)
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const localLangRef = useRef(localLang)
  const onCloseRef = useRef(onClose)
  localLangRef.current = localLang
  onCloseRef.current = onClose
  const local = LANGUAGES[localLang]
  const worker = LANGUAGES[workerLang]

  const speakNow = (lang: LangCode) => {
    tts.stop()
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
      return
    }
    vibrate([120, 80, 120, 80, 220])
    playAlarm()
    const timer = window.setTimeout(() => speakNow(localLangRef.current), 1900)
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 80)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        stopAlarm()
        tts.stop()
        onCloseRef.current()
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
    // The overlay only starts the alarm when it opens. Language changes use the pill handler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null

  const chooseLanguage = (lang: LangCode) => {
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
    <div className="emergency-screen" role="dialog" aria-modal="true" aria-labelledby="emergency-title">
      <div className="emergency-stripes" aria-hidden="true" />
      <header className="emergency-head">
        <span className="sos-badge">
          <Siren size={20} />
          SOS
        </span>
        <span className="emergency-head-title">EMERGENCY MODE · आपातकाल</span>
        <button ref={closeRef} type="button" className="emergency-close" onClick={close} aria-label="Close emergency mode">
          <X size={24} />
        </button>
      </header>

      <main className="emergency-main">
        <div className="emergency-alert">
          <span className="emergency-alert-icon">
            <TriangleAlert size={30} />
          </span>
          <div>
            <h1 id="emergency-title">Emergency!</h1>
            <p>A worker needs urgent medical or safety help.</p>
          </div>
          <span className={`emergency-speaking ${speaking ? 'on' : ''}`} role="status">
            <AudioLines size={16} className={speaking ? 'pulse-icon' : ''} />
            {speaking ? 'Speaking' : 'Sound on'}
          </span>
        </div>

        <div className="emergency-message-card">
          <span className="emergency-message-label">ENGLISH</span>
          <p>{ENGLISH_MESSAGE}</p>
        </div>

        <div className="emergency-message-card is-local" lang={local.code}>
          <span className="emergency-message-label">
            {local.native} · {local.name}
          </span>
          <p>{EMERGENCY_PHRASES[localLang]}</p>
          <small>{EMERGENCY_PHONETIC[localLang]}</small>
        </div>

        <div className="emergency-worker-line" lang={worker.code}>
          <span>{worker.native} · worker language</span>
          <p>{EMERGENCY_PHRASES[workerLang]}</p>
        </div>

        <div className="emergency-dials">
          <a
            className="dial-btn ambulance"
            href="tel:108"
            onClick={() => {
              stopAlarm()
              tts.stop()
            }}
            aria-label="Call 108 ambulance"
          >
            <span className="dial-icon">
              <Ambulance size={30} />
            </span>
            <span className="dial-copy">
              <strong>108</strong>
              <small>Ambulance</small>
            </span>
            <PhoneCall size={21} className="dial-call" />
          </a>
          <a
            className="dial-btn all-emergency"
            href="tel:112"
            onClick={() => {
              stopAlarm()
              tts.stop()
            }}
            aria-label="Call 112 national emergency number"
          >
            <span className="dial-icon">
              <Siren size={30} />
            </span>
            <span className="dial-copy">
              <strong>112</strong>
              <small>Emergency</small>
            </span>
            <PhoneCall size={21} className="dial-call" />
          </a>
        </div>

        <div className="emergency-controls">
          <button type="button" className="speak-again-btn" onClick={() => speakNow(localLang)}>
            <Volume2 size={18} />
            Speak again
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

        <p className="emergency-note">Show this screen to a supervisor, security guard or anyone nearby.</p>
      </main>
    </div>
  )
}
