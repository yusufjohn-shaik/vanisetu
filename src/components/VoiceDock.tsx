import { useEffect, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { ArrowLeftRight } from 'lucide-react'
import { LANGUAGES, SIDE_LABEL, type LangCode, type Side } from '../data/languages'
import { EASE_OUT } from './MotionProvider'
import { LanguagePicker } from './LanguagePicker'
import { TalkButton } from './TalkButton'

interface VoiceDockProps {
  workerLang: LangCode
  localLang: LangCode
  uiLang: LangCode
  listeningSide: Side | null
  processingSide: Side | null
  demoSide: Side | null
  interim: { side: Side; text: string } | null
  disabled: boolean
  wisprReady?: boolean
  onWorkerLangChange: (lang: LangCode) => void
  onLocalLangChange: (lang: LangCode) => void
  onStart: (side: Side) => void
  onStop: () => void
}

/**
 * Unified floating Wispr-style bottom voice capsule. Shows two compact
 * language chips and twin hold-to-talk capsules when idle, and smoothly
 * expands the pressed capsule with an audio-reactive waveform when active.
 */
export function VoiceDock({
  workerLang,
  localLang,
  uiLang,
  listeningSide,
  processingSide,
  demoSide,
  interim,
  disabled,
  wisprReady = false,
  onWorkerLangChange,
  onLocalLangChange,
  onStart,
  onStop,
}: VoiceDockProps) {
  const [openPicker, setOpenPicker] = useState<Side | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const activeSide: Side | null = listeningSide ?? processingSide ?? demoSide

  useEffect(() => {
    if (activeSide) setOpenPicker(null)
  }, [activeSide])

  useEffect(() => {
    if (!listeningSide) {
      setElapsed(0)
      return
    }
    const started = Date.now()
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000))
    }, 500)
    return () => window.clearInterval(timer)
  }, [listeningSide])

  const activeSource = activeSide ? LANGUAGES[activeSide === 'labour' ? workerLang : localLang] : null
  const activeTarget = activeSide ? LANGUAGES[activeSide === 'labour' ? localLang : workerLang] : null

  return (
    <div className="voice-dock-wrap">
      <section id="talk-dock" className="voice-dock" aria-label="Voice controls">
        <AnimatePresence mode="wait" initial={false}>
          {activeSide && activeSource && activeTarget ? (
            <m.div
              key="live-strip"
              className="dock-live-strip"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
            >
              <span className={`dock-live-dot is-${activeSide}`} aria-hidden="true" />
              <span className="dock-live-text">
                {processingSide
                  ? wisprReady
                    ? `Wispr Flow → ${activeTarget.native}…`
                    : `Translating ${activeSource.native} → ${activeTarget.native}…`
                  : interim?.text
                    ? `“${interim.text}”`
                    : demoSide
                      ? `${activeSource.native} → ${activeTarget.native}`
                      : wisprReady
                        ? `Wispr Flow listening (${activeSource.name})…`
                        : `Listening in ${activeSource.name}…`}
              </span>
              {listeningSide && <span className="dock-live-timer">{elapsed}s</span>}
            </m.div>
          ) : (
            <m.div
              key="bridge-strip"
              className="dock-bridge-row"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
            >
              <LanguagePicker
                side="labour"
                selectedLang={workerLang}
                excludeLang={localLang}
                uiLang={uiLang}
                open={openPicker === 'labour'}
                disabled={disabled}
                align="left"
                layoutScope="dock"
                onToggleOpen={() => setOpenPicker((cur) => (cur === 'labour' ? null : 'labour'))}
                onClose={() => setOpenPicker((cur) => (cur === 'labour' ? null : cur))}
                onChange={onWorkerLangChange}
              />
              <ArrowLeftRight size={14} className="bridge-arrow" aria-hidden="true" />
              <LanguagePicker
                side="local"
                selectedLang={localLang}
                excludeLang={workerLang}
                uiLang={uiLang}
                open={openPicker === 'local'}
                disabled={disabled}
                align="right"
                layoutScope="dock"
                onToggleOpen={() => setOpenPicker((cur) => (cur === 'local' ? null : 'local'))}
                onClose={() => setOpenPicker((cur) => (cur === 'local' ? null : cur))}
                onChange={onLocalLangChange}
              />
            </m.div>
          )}
        </AnimatePresence>

        <div className="dock-buttons-row">
          <div
            className={`talk-slot talk-zone zone-labour ${listeningSide === 'labour' ? 'is-listening is-expanded' : ''} ${
              demoSide === 'labour' ? 'is-demo is-expanded' : ''
            } ${listeningSide === 'local' || demoSide === 'local' ? 'is-collapsed' : ''}`}
            aria-label={`${SIDE_LABEL.labour} area`}
          >
            <TalkButton
              side="labour"
              lang={workerLang}
              targetLang={localLang}
              listening={listeningSide === 'labour'}
              processing={processingSide === 'labour'}
              disabled={disabled}
              demoActive={demoSide === 'labour'}
              showInlineWave
              onStart={() => onStart('labour')}
              onStop={onStop}
            />
          </div>

          <div
            className={`talk-slot talk-zone zone-local ${listeningSide === 'local' ? 'is-listening is-expanded' : ''} ${
              demoSide === 'local' ? 'is-demo is-expanded' : ''
            } ${listeningSide === 'labour' || demoSide === 'labour' ? 'is-collapsed' : ''}`}
            aria-label={`${SIDE_LABEL.local} area`}
          >
            <TalkButton
              side="local"
              lang={localLang}
              targetLang={workerLang}
              listening={listeningSide === 'local'}
              processing={processingSide === 'local'}
              disabled={disabled}
              demoActive={demoSide === 'local'}
              showInlineWave
              onStart={() => onStart('local')}
              onStop={onStop}
            />
          </div>
        </div>
      </section>
    </div>
  )
}
