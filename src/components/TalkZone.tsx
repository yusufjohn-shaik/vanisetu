import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { AudioLines, HardHat, Mic, Users, Volume2 } from 'lucide-react'
import { LABOUR_LANGS, LOCAL_LANGS, LANGUAGES, type LangCode, type Side } from '../data/languages'
import { Spectrum } from './Spectrum'

interface TalkZoneProps {
  side: Side
  lang: LangCode
  targetLang: LangCode
  listening: boolean
  processing: boolean
  disabled: boolean
  demoActive: boolean
  interim: string
  micError?: string
  onLangChange: (lang: LangCode) => void
  onStart: () => void
  onStop: () => void
}

export function TalkZone({
  side,
  lang,
  targetLang,
  listening,
  processing,
  disabled,
  demoActive,
  interim,
  micError,
  onLangChange,
  onStart,
  onStop,
}: TalkZoneProps) {
  const languages = side === 'labour' ? LABOUR_LANGS : LOCAL_LANGS
  const language = LANGUAGES[lang]
  const target = LANGUAGES[targetLang]
  const [elapsed, setElapsed] = useState(0)
  const pressedRef = useRef(false)
  const accent = side === 'labour' ? '#F59E0B' : '#14B8A6'

  useEffect(() => {
    if (!listening) {
      setElapsed(0)
      return
    }
    const started = Date.now()
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500)
    return () => window.clearInterval(timer)
  }, [listening])

  const begin = () => {
    if (disabled || listening || processing || demoActive || pressedRef.current) return
    pressedRef.current = true
    onStart()
  }

  const end = () => {
    if (!pressedRef.current) return
    pressedRef.current = false
    onStop()
  }

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.preventDefault()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Older browsers may not support capture.
    }
    begin()
  }

  const handlePointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault()
    end()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    event.preventDefault()
    if (!event.repeat) begin()
  }

  const handleKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    event.preventDefault()
    end()
  }

  const status = listening
    ? interim
      ? `“${interim}”`
      : 'Listening… speak now'
    : processing
      ? 'Translating and preparing audio…'
      : demoActive
        ? 'Sample voice playing…'
        : `Speak ${language.native} · hear ${target.native}`

  return (
    <section
      className={`talk-zone zone-${side} ${listening ? 'is-listening' : ''} ${demoActive ? 'is-demo' : ''} ${
        disabled ? 'is-disabled' : ''
      }`}
      style={{ '--zone-accent': accent } as CSSProperties}
      aria-label={side === 'labour' ? 'Labourer area' : 'Local area'}
    >
      <div className="zone-glow" aria-hidden="true" />

      <div className="zone-head">
        <div className="zone-identity">
          <span className="zone-icon">
            {side === 'labour' ? <HardHat size={23} strokeWidth={2.3} /> : <Users size={23} strokeWidth={2.3} />}
          </span>
          <div className="zone-titles">
            <span className="zone-kicker">
              {side === 'labour' ? 'LABOURER AREA' : 'LOCAL AREA'}
            </span>
            <h2>
              {side === 'labour' ? 'Worker' : 'Local'}
              <span className="zone-title-native">
                {side === 'labour' ? '· कामगार' : '· உள்ளூர்'}
              </span>
            </h2>
          </div>
        </div>
        <div className="zone-target" aria-label={`Translated into ${target.name}`}>
          <span className="target-label">HEARS</span>
          <span className="target-native">{target.native}</span>
          <span className="target-tag">{target.tag}</span>
        </div>
      </div>

      <div className="lang-row" role="group" aria-label={`${side === 'labour' ? 'Worker' : 'Local'} language`}>
        {languages.map((code) => {
          const item = LANGUAGES[code]
          const selected = code === lang
          return (
            <button
              key={code}
              type="button"
              className={`lang-pill ${selected ? 'is-selected' : ''}`}
              aria-pressed={selected}
              aria-label={`${item.name}, ${item.native}${selected ? ', selected' : ''}`}
              onClick={() => onLangChange(code)}
              disabled={disabled || listening}
            >
              <span className="lang-script" aria-hidden="true">
                {item.scriptChar}
              </span>
              <span className="lang-copy">
                <span className="lang-native">{item.native}</span>
                <span className="lang-english">{item.name}</span>
              </span>
              {selected && <span className="lang-check" aria-hidden="true">●</span>}
            </button>
          )
        })}
      </div>

      <div className="talk-row">
        <div className="talk-info">
          <span className="talk-info-kicker">
            {processing ? 'PLEASE WAIT' : listening ? 'MICROPHONE OPEN' : demoActive ? 'SIMULATED' : 'PUSH TO TALK'}
          </span>
          <p className={`talk-status ${listening ? 'is-live' : ''}`}>{status}</p>
          <span className="talk-hint">
            {listening
              ? 'Release when finished'
              : processing
                ? 'Creating easy words…'
                : micError ?? 'Hold the big button and speak normally'}
          </span>
        </div>

        <div className="talk-button-wrap">
          <span className="talk-ring ring-one" aria-hidden="true" />
          <span className="talk-ring ring-two" aria-hidden="true" />
          <button
            type="button"
            className={`talk-button ${listening ? 'is-active' : ''}`}
            aria-label={`Hold to talk in ${language.name}. Release to translate into ${target.name}.`}
            aria-pressed={listening}
            disabled={disabled || processing || demoActive}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onLostPointerCapture={end}
            onContextMenu={(event) => event.preventDefault()}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            draggable={false}
          >
            <span className="talk-button-inner">
              {listening ? (
                <AudioLines size={32} strokeWidth={2.4} className="talk-icon" />
              ) : demoActive ? (
                <Volume2 size={32} strokeWidth={2.4} className="talk-icon" />
              ) : (
                <Mic size={32} strokeWidth={2.4} className="talk-icon" />
              )}
              <span className="talk-button-text">
                {listening ? `${elapsed}s · RELEASE` : processing ? 'WORKING' : demoActive ? 'DEMO' : 'HOLD TO TALK'}
              </span>
            </span>
          </button>
          <span className="talk-button-caption">
            {side === 'labour' ? 'Worker speaks' : 'Local replies'}
          </span>
        </div>

        <Spectrum
          active={listening || demoActive}
          demo={demoActive}
          color={accent}
          label="VOICE"
        />
      </div>
    </section>
  )
}
