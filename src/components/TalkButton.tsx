import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import * as m from 'motion/react-m'
import { AudioLines, Mic, Volume2 } from 'lucide-react'
import { LANGUAGES, type LangCode, type Side } from '../data/languages'
import { SPRING_TACTILE } from './MotionProvider'
import { OrganicWaveform } from './OrganicWaveform'
import { hapticTap } from '../lib/haptics'
import { getAnalyser, readEnergy } from '../lib/audio'

interface TalkButtonProps {
  side: Side
  lang: LangCode
  targetLang: LangCode
  listening: boolean
  processing: boolean
  disabled: boolean
  demoActive: boolean
  showInlineWave?: boolean
  variant?: 'compact' | 'panel'
  onStart: () => void
  onStop: () => void
}

export function TalkButton({
  side,
  lang,
  targetLang,
  listening,
  processing,
  disabled,
  demoActive,
  showInlineWave = false,
  variant = 'compact',
  onStart,
  onStop,
}: TalkButtonProps) {
  const language = LANGUAGES[lang]
  const target = LANGUAGES[targetLang]
  const [haloScale, setHaloScale] = useState(1)
  const pressedRef = useRef(false)
  const roleLabel = side === 'labour' ? 'Worker' : 'Local'
  const waveColor = side === 'labour' ? '#FFF3E4' : '#F2F7F0'
  const panel = variant === 'panel'
  const panelTitle = listening
    ? language.releaseHint
    : processing
      ? 'Working…'
      : side === 'labour'
        ? language.holdHint
        : 'Hold to talk'
  const panelSub = listening
    ? 'Release to translate'
    : processing
      ? 'Translating…'
      : side === 'labour'
        ? 'Hold to talk'
        : language.holdHint

  useEffect(() => {
    if (!listening) {
      setHaloScale(1)
      return
    }
    let frame = 0
    const tickHalo = () => {
      frame = requestAnimationFrame(tickHalo)
      const energy = readEnergy(getAnalyser())
      setHaloScale(1.01 + energy * 0.06)
    }
    tickHalo()
    return () => cancelAnimationFrame(frame)
  }, [listening])

  const begin = () => {
    if (disabled || listening || processing || demoActive || pressedRef.current) return
    pressedRef.current = true
    void hapticTap('medium')
    onStart()
  }

  const end = () => {
    if (!pressedRef.current) return
    pressedRef.current = false
    void hapticTap('light')
    onStop()
  }

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.preventDefault()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Older browsers may not support pointer capture.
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

  return (
    <div className="talk-button-wrap">
      {(listening || demoActive) && (
        <m.span
          className="talk-halo"
          aria-hidden="true"
          animate={{
            scale: listening ? haloScale : [1, 1.03, 1],
            opacity: listening ? 0.34 : [0.16, 0.28, 0.16],
          }}
          transition={
            listening
              ? { duration: 0.08, ease: 'linear' }
              : { duration: 1.4, repeat: Infinity, ease: 'easeInOut' }
          }
        />
      )}

      <m.button
        type="button"
        className={`talk-button ${listening ? 'is-active' : ''} ${panel ? 'is-panel' : ''}`}
        aria-label={
          panel
            ? `Hold to talk in ${language.name}. Release to translate into ${target.name}. ${language.holdHint}`
            : `Hold to talk in ${language.name}. Release to translate into ${target.name}.`
        }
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
        whileTap={!disabled && !processing && !demoActive ? { scale: 0.97 } : undefined}
        transition={SPRING_TACTILE}
      >
        <span className="talk-button-inner">
          {listening ? (
            <AudioLines size={panel ? 26 : 20} strokeWidth={2.3} />
          ) : demoActive ? (
            <Volume2 size={panel ? 26 : 20} strokeWidth={2.3} />
          ) : (
            <Mic size={panel ? 26 : 20} strokeWidth={2.3} />
          )}

          {showInlineWave && (listening || demoActive) ? (
            <>
              <span className="talk-button-copy is-compact">
                <span className="talk-button-title">{language.native}</span>
              </span>
              <div className="talk-button-wave">
                <OrganicWaveform active demo={demoActive} color={waveColor} />
              </div>
              <span className="talk-button-release">
                {listening ? language.releaseHint : 'Playing'}
              </span>
            </>
          ) : panel ? (
            <>
              <span className="talk-button-copy">
                <span className="talk-button-title">{panelTitle}</span>
                <span className="talk-button-sub">{panelSub}</span>
              </span>
              {(listening || demoActive) && (
                <div className="talk-button-wave">
                  <OrganicWaveform active demo={demoActive} color={waveColor} />
                </div>
              )}
            </>
          ) : (
            <span className="talk-button-copy">
              <span className="talk-button-title">{language.native}</span>
              <span className="talk-button-sub">
                {processing ? 'Working…' : `${roleLabel} · ${language.holdHint}`}
              </span>
            </span>
          )}
        </span>
      </m.button>
    </div>
  )
}
