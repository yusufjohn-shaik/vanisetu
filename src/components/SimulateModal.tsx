import { useEffect, useRef } from 'react'
import { AudioLines, HardHat, MicOff, Play, Stethoscope, Volume2, X } from 'lucide-react'
import { SAMPLE_CONVERSATIONS, type SampleConversation } from '../data/samples'
import { tts } from '../lib/tts'

interface SimulateModalProps {
  open: boolean
  onClose: () => void
  onRun: (sample: SampleConversation) => void
}

export function SimulateModal({ open, onClose, onRun }: SimulateModalProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => closeRef.current?.focus(), 80)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!open) return null

  return (
    <div className="overlay sheet-overlay" onMouseDown={onClose}>
      <section
        className="sheet-panel simulate-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="simulate-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="sheet-grabber" aria-hidden="true" />
        <header className="sheet-head">
          <div className="sheet-title-wrap">
            <span className="sheet-title-icon simulate-icon">
              <AudioLines size={22} />
            </span>
            <div>
              <h2 id="simulate-title">Simulate Sample Conversation</h2>
              <p>No microphone. No typing. Turn your sound on and watch the whole system work.</p>
            </div>
          </div>
          <button ref={closeRef} type="button" className="icon-btn close-btn" onClick={onClose} aria-label="Close samples">
            <X size={22} />
          </button>
        </header>

        <div className="simulate-scroll">
          <div className="simulate-note">
            <Volume2 size={18} />
            <p>
              Each line appears as a bilingual card, animates the correct voice spectrum, translates into easy everyday
              language and is spoken automatically.
            </p>
          </div>

          {!tts.isSupported() && (
            <div className="simulate-warning">
              <MicOff size={16} />
              This browser cannot speak. Cards will still appear, and you can use the picture guides.
            </div>
          )}

          <div className="sample-list">
            {SAMPLE_CONVERSATIONS.map((sample) => {
              const isWorker = sample.id === 'team-leader'
              const Icon = isWorker ? HardHat : Stethoscope
              return (
                <button
                  key={sample.id}
                  type="button"
                  className={`sample-card sample-${sample.accent}`}
                  onClick={() => onRun(sample)}
                  aria-label={`Play sample conversation: ${sample.title}`}
                >
                  <span className="sample-icon">
                    <Icon size={30} />
                  </span>
                  <span className="sample-copy">
                    <span className="sample-topline">
                      <span className="sample-tag">SAMPLE {isWorker ? '01' : '02'}</span>
                      <span className="sample-turns">6 turns · auto voice</span>
                    </span>
                    <strong>{sample.title}</strong>
                    <span className="sample-subtitle">{sample.subtitle}</span>
                    <span className="sample-description">{sample.description}</span>
                  </span>
                  <span className="sample-play">
                    <Play size={18} fill="currentColor" />
                    Play
                  </span>
                </button>
              )
            })}
          </div>

          <p className="simulate-foot">
            Tip: start with Sample 01 to see scaffold safety, daily pay and overtime. Sample 02 shows fever, stomach ache
            and morning / evening dosage.
          </p>
        </div>
      </section>
    </div>
  )
}
