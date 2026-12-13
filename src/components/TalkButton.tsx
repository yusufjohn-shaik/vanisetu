import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import * as m from 'motion/react-m'
import { AudioLines, Mic, Volume2 } from 'lucide-react'
import { LANGUAGES, SIDE_LABEL, type LangCode, type Side } from '../data/languages'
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
  onStart,
  onStop,
}: TalkButtonProps) {
  const language = LANGUAGES[lang]
  const target = LANGUAGES[targetLang]
  const [haloScale, setHaloScale] = useState(1)
  const pressedRef = useRef(false)
  const roleLabel = SIDE_LABEL[side]
  const waveColor = side === 'labour' ? '#1D1404' : '#042421'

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
        className={`talk-button ${listening ? 'is-active' : ''}`}
        data-tour-target={side === 'labour' ? 'worker-talk' : 'local-talk'}
        aria-label={`${language.native} — ${roleLabel} · ${language.holdHint}. Hold to talk in ${language.name}. Release to translate into ${target.name}.`}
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
            <AudioLines size={20} strokeWidth={2.3} />
          ) : demoActive ? (
            <Volume2 size={20} strokeWidth={2.3} />
          ) : (
            <Mic size={20} strokeWidth={2.3} />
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
          ) : (
            <span className="talk-button-copy">
              <span className="talk-button-title">{language.native}</span>
              <span className="talk-button-sub">
                {processing ? (
                  'Working…'
                ) : (
                  <>
                    <span className="talk-role-prefix">{roleLabel} · </span>
                    {language.holdHint}
                  </>
                )}
              </span>
            </span>
          )}
        </span>
      </m.button>
    </div>
  )
}
