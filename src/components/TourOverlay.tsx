import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { AudioLines, Volume2, X } from 'lucide-react'
import { LANGUAGES, type LangCode } from '../data/languages'
import { TOUR_LINES, TOUR_STEP_ORDER, getTourUiCopy, type TourActiveStep } from '../data/tourLines'
import type { TourStep } from '../lib/tour'
import { tts } from '../lib/tts'
import { hapticTap } from '../lib/haptics'
import { EASE_OUT, SPRING_GENTLE } from './MotionProvider'

interface TourOverlayProps {
  step: TourStep
  lang: LangCode
  autoSkipAfterMs?: number
  onAdvance: () => void
  onSkip: () => void
  onHindiFallback?: () => void
}

interface SpotlightBox {
  top: number
  left: number
  width: number
  height: number
  radius: number
}

const STEP_ACCENT: Record<TourActiveStep, 'worker' | 'local' | 'neutral'> = {
  1: 'worker',
  2: 'local',
  3: 'neutral',
  4: 'neutral',
}

function findTargetElement(step: TourActiveStep): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const selectorsByStep: Record<TourActiveStep, string[]> = {
    1: ['[data-tour-target="worker-talk"]', '.zone-labour .talk-button'],
    2: ['[data-tour-target="local-talk"]', '.zone-local .talk-button'],
    3: ['.chat-card:last-of-type', '[data-tour-target="translation-stage"]', '.chat-shell'],
    4: [
      '[data-tour-target="guides-grid"]',
      '[data-tour-target="guides-entry"]',
      '[data-tour-target="header-guides"]',
      '.guides-btn',
    ],
  }
  for (const selector of selectorsByStep[step]) {
    const el = document.querySelector<HTMLElement>(selector)
    if (!el) continue
    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) return el
  }
  return null
}

function measureSpotlight(step: TourActiveStep): SpotlightBox | null {
  const el = findTargetElement(step)
  if (!el) return null
  const rect = el.getBoundingClientRect()
  const padX = step <= 2 ? 7 : 10
  const padY = step <= 2 ? 7 : 8
  const vw = window.innerWidth
  const vh = window.innerHeight
  const left = Math.max(6, rect.left - padX)
  const top = Math.max(6, rect.top - padY)
  const right = Math.min(vw - 6, rect.right + padX)
  const bottom = Math.min(vh - 6, rect.bottom + padY)
  return {
    top,
    left,
    width: Math.max(24, right - left),
    height: Math.max(24, bottom - top),
    radius: step <= 2 ? 26 : step === 3 ? 20 : 18,
  }
}

export function TourOverlay({
  step,
  lang,
  autoSkipAfterMs = 30_000,
  onAdvance,
  onSkip,
  onHindiFallback,
}: TourOverlayProps) {
  const activeStep = step >= 1 && step <= 4 ? (step as TourActiveStep) : null
  const [spotlight, setSpotlight] = useState<SpotlightBox | null>(null)
  const [speaking, setSpeaking] = useState(false)
  const [usedFallbackHere, setUsedFallbackHere] = useState(false)
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)
  const onSkipRef = useRef(onSkip)
  const onAdvanceRef = useRef(onAdvance)
  const onHindiFallbackRef = useRef(onHindiFallback)
  onSkipRef.current = onSkip
  onAdvanceRef.current = onAdvance
  onHindiFallbackRef.current = onHindiFallback

  const speakCurrentStep = useCallback(
    async (targetStep: TourActiveStep, cancelled: { current: boolean }) => {
      const line = TOUR_LINES[lang][targetStep]
      setSpeaking(false)
      setUsedFallbackHere(false)
      if (!tts.isSupported()) return

      const ok = await tts.speak(line, lang, {
        preferBundled: true,
        onStart: () => {
          if (!cancelled.current) setSpeaking(true)
        },
        onEnd: () => {
          if (!cancelled.current) setSpeaking(false)
        },
      })
      if (cancelled.current) return
      if (!ok && lang !== 'hin') {
        setUsedFallbackHere(true)
        onHindiFallbackRef.current?.()
        await tts.speak(TOUR_LINES.hin[targetStep], 'hin', {
          preferBundled: true,
          onStart: () => {
            if (!cancelled.current) setSpeaking(true)
          },
          onEnd: () => {
            if (!cancelled.current) setSpeaking(false)
          },
        })
      }
      if (!cancelled.current) setSpeaking(false)
    },
    [lang],
  )

  useEffect(() => {
    if (!activeStep) return
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusTimer = window.setTimeout(() => {
      overlayRef.current?.focus()
    }, 50)
    return () => {
      window.clearTimeout(focusTimer)
      tts.stop()
      restoreFocusRef.current?.focus?.()
    }
  }, [Boolean(activeStep)])

  useEffect(() => {
    if (!activeStep) {
      setSpotlight(null)
      setSpeaking(false)
      return
    }

    const update = () => setSpotlight(measureSpotlight(activeStep))
    update()
    const raf = window.requestAnimationFrame(update)
    const settleTimer = window.setTimeout(update, 180)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(settleTimer)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [activeStep, lang])

  useEffect(() => {
    if (!activeStep) return
    const cancelled = { current: false }
    void speakCurrentStep(activeStep, cancelled)
    return () => {
      cancelled.current = true
      tts.stop()
    }
  }, [activeStep, speakCurrentStep])

  useEffect(() => {
    if (!activeStep || autoSkipAfterMs <= 0) return
    const timer = window.setTimeout(() => {
      onSkipRef.current()
    }, autoSkipAfterMs)
    return () => window.clearTimeout(timer)
  }, [activeStep, autoSkipAfterMs])

  useEffect(() => {
    if (!activeStep) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onSkipRef.current()
        return
      }
      if (event.key === 'Enter' || event.key === ' ') {
        const target = event.target as HTMLElement | null
        if (target?.closest('button')) return
        event.preventDefault()
        onAdvanceRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeStep])

  const copy = getTourUiCopy(lang)
  const spokenLine = activeStep ? TOUR_LINES[usedFallbackHere ? 'hin' : lang][activeStep] : ''
  const accent = activeStep ? STEP_ACCENT[activeStep] : 'neutral'

  const vh = typeof window !== 'undefined' ? window.innerHeight : 844
  const spotlightNearBottom = Boolean(spotlight && spotlight.top + spotlight.height > vh - 92)
  const dotsStyle: CSSProperties | undefined = spotlightNearBottom && spotlight
    ? { bottom: Math.max(18, vh - spotlight.top + 14) }
    : undefined

  let cardStyle: CSSProperties
  if (!spotlight) {
    cardStyle = { top: '38%' }
  } else if (spotlightNearBottom) {
    cardStyle = { bottom: Math.max(76, vh - spotlight.top + 14 + 48) }
  } else if (spotlight.top + spotlight.height / 2 > vh * 0.5 && spotlight.top > 190) {
    cardStyle = { bottom: Math.max(84, vh - spotlight.top + 14) }
  } else {
    cardStyle = { top: Math.min(vh - 220, Math.max(68, spotlight.top + spotlight.height + 14)) }
  }

  const handleOverlayClick = () => {
    void hapticTap('light')
    onAdvance()
  }

  const handleSkipClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    void hapticTap('light')
    onSkip()
  }

  const handleReplayStepAudio = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    if (!activeStep) return
    void hapticTap('light')
    void speakCurrentStep(activeStep, { current: false })
  }

  return (
    <AnimatePresence>
      {activeStep && (
        <m.div
          ref={overlayRef}
          className={`tour-overlay is-step-${activeStep} accent-${accent}`}
          role="dialog"
          aria-modal="true"
          aria-label={`Voice walk-through step ${activeStep} of 4 in ${LANGUAGES[lang].name}`}
          data-tour-step={activeStep}
          data-tour-lang={lang}
          tabIndex={-1}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          onClick={handleOverlayClick}
        >
          {spotlight ? (
            <div
              className={`tour-spotlight-cutout accent-${accent}`}
              aria-hidden="true"
              style={{
                top: spotlight.top,
                left: spotlight.left,
                width: spotlight.width,
                height: spotlight.height,
                borderRadius: spotlight.radius,
              }}
            >
              <span className="tour-spotlight-ring" />
            </div>
          ) : (
            <div className="tour-dim-backdrop" aria-hidden="true" />
          )}

          <button
            type="button"
            className="tour-skip-btn"
            data-tour-skip
            onClick={handleSkipClick}
            aria-label={copy.skip}
          >
            <span>{copy.skip}</span>
            <X size={15} aria-hidden="true" />
          </button>

          <m.div
            key={activeStep}
            className={`tour-caption-card accent-${accent}`}
            style={cardStyle}
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={SPRING_GENTLE}
          >
            <div className="tour-caption-head">
              <span className="tour-step-badge">{copy.stepOf(activeStep)}</span>
              <button
                type="button"
                className={`tour-replay-step-btn ${speaking ? 'is-speaking' : ''}`}
                onClick={handleReplayStepAudio}
                aria-label={`Speak step ${activeStep} again`}
              >
                {speaking ? <AudioLines size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                <span>{LANGUAGES[usedFallbackHere ? 'hin' : lang].native}</span>
              </button>
            </div>

            <p className="tour-caption-line" lang={usedFallbackHere ? 'hin' : lang}>
              {spokenLine}
            </p>

            <p className="tour-tap-cue">{copy.tapAnywhere}</p>
          </m.div>

          <div className="tour-dots" role="group" aria-label="Tour progress" style={dotsStyle}>
            {TOUR_STEP_ORDER.map((num) => {
              const isCurrent = num === activeStep
              const isDone = num < activeStep
              return (
                <span
                  key={num}
                  className={`tour-dot ${isCurrent ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={`Step ${num}`}
                >
                  <span className="sr-only">{num}</span>
                </span>
              )
            })}
          </div>
        </m.div>
      )}
    </AnimatePresence>
  )
}
