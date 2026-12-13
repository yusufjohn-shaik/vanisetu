import { useEffect, useRef } from 'react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { ArrowRight, Check, Compass, Globe, RotateCcw, Volume2, X } from 'lucide-react'
import { LANGUAGES, type LangCode } from '../data/languages'
import { getTourUiCopy } from '../data/tourLines'
import { UI_STRINGS } from '../data/uiStrings'
import { EASE_OUT, SPRING_GENTLE } from './MotionProvider'
import { hapticTap } from '../lib/haptics'
import { tts } from '../lib/tts'

interface IntroLanguageModalProps {
  open: boolean
  uiLang: LangCode
  onSelectLang: (lang: LangCode) => void
  onClose: () => void
  onReplayIntro: () => void
  onReplayTour?: () => void
}

const DISPLAY_LANG_ORDER: LangCode[] = [
  'eng',
  'hin',
  'tel',
  'tam',
  'bho',
  'ben',
  'mar',
  'guj',
  'kan',
  'mal',
  'ori',
]

export function IntroLanguageModal({
  open,
  uiLang,
  onSelectLang,
  onClose,
  onReplayIntro,
  onReplayTour,
}: IntroLanguageModalProps) {
  const cardRef = useRef<HTMLDivElement | null>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const card = cardRef.current
    const target = card?.querySelector<HTMLElement>('.intro-lang-tile-main.is-selected, .intro-lang-tile-main')
    ;(target ?? card?.querySelector<HTMLElement>('.close-btn'))?.focus()
    return () => {
      restoreFocusRef.current?.focus?.()
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const card = cardRef.current
      if (!card) return
      const focusables = Array.from(
        card.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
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
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const active = LANGUAGES[uiLang]
  const ui = UI_STRINGS[uiLang]

  return (
    <AnimatePresence>
      {open && (
        <m.div
          className="overlay intro-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={ui.chooseLanguageTitle}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              onClose()
            }
          }}
        >
          <m.div
            ref={cardRef}
            className="intro-modal-card is-select"
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={SPRING_GENTLE}
          >
            <div className="intro-picker-view">
              <header className="intro-picker-head">
                <div className="intro-picker-title-row">
                  <span className="intro-globe-badge" aria-hidden="true">
                    <Globe size={18} />
                  </span>
                  <div>
                    <h2 id="intro-lang-title">{ui.chooseLanguageTitle}</h2>
                    <p>{ui.chooseLanguageSub}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn close-btn"
                  aria-label="Close app language picker"
                  onClick={onClose}
                >
                  <X size={19} />
                </button>
              </header>

              {/* A listbox may only own options; each tile here also holds a
                  separate "hear greeting" button, so this is a labelled group
                  of toggle buttons instead of an invalid listbox. */}
              <div className="intro-lang-grid" role="group" aria-label="App interface languages">
                {DISPLAY_LANG_ORDER.map((code, index) => {
                  const item = LANGUAGES[code]
                  const selected = code === uiLang
                  return (
                    <m.div
                      key={code}
                      className={`intro-lang-tile ${selected ? 'is-selected' : ''}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16, delay: Math.min(index * 0.018, 0.18), ease: EASE_OUT }}
                    >
                      <button
                        type="button"
                        aria-pressed={selected}
                        className="intro-lang-tile-main"
                        aria-label={`${item.name} — ${item.native}${selected ? ', selected' : ''}`}
                        onClick={() => {
                          void hapticTap('medium')
                          onSelectLang(code)
                        }}
                      >
                        <span className="intro-script-chip" aria-hidden="true">
                          {item.scriptChar}
                        </span>
                        <span className="intro-lang-labels">
                          <strong lang={code}>{item.native}</strong>
                          <small>{item.name}</small>
                        </span>
                        {selected && (
                          <span className="intro-check-badge" aria-hidden="true">
                            <Check size={13} strokeWidth={2.8} />
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        className="intro-tile-speak"
                        aria-label={`Hear ${item.name}`}
                        title={`Listen: ${item.native}`}
                        onClick={() => {
                          void hapticTap('light')
                          // Speak the language's own name so the sound matches
                          // the script written on the tile.
                          void tts.speak(item.native, code)
                        }}
                      >
                        <Volume2 size={13} />
                      </button>
                    </m.div>
                  )
                })}
              </div>

              <footer className="intro-picker-foot">
                <div className="intro-foot-secondary">
                  <button
                    type="button"
                    className="intro-replay-btn"
                    onClick={() => {
                      void hapticTap('light')
                      onReplayIntro()
                    }}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    <span>{ui.replayIntro}</span>
                  </button>
                  {onReplayTour && (
                    <button
                      type="button"
                      className="intro-replay-btn intro-replay-tour-btn"
                      onClick={() => {
                        void hapticTap('light')
                        onReplayTour()
                      }}
                      aria-label={`Replay tour — ${getTourUiCopy(uiLang).replayTour}`}
                    >
                      <Compass size={13} aria-hidden="true" />
                      <span>{getTourUiCopy(uiLang).replayTour}</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="intro-continue-btn"
                  onClick={() => {
                    void hapticTap('light')
                    onClose()
                  }}
                >
                  <span>
                    {ui.continueBtn} · {active.native}
                  </span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </footer>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  )
}
