import { useEffect, useRef, useState } from 'react'
import { Sparkles, Type, X } from 'lucide-react'
import { LANGUAGES, type LangCode } from '../data/languages'
import { getPhrase } from '../data/scenarios'

const SAMPLE_SCENARIOS = [
  { id: 'helmet-needed', label: 'Safety helmet' },
  { id: 'pay-wage-ot-upi', label: 'Wage + overtime' },
  { id: 'fever', label: 'Fever / sick' },
  { id: 'leave-request', label: 'Leave request' },
] as const

interface TextTrialPopupProps {
  open: boolean
  suspended: boolean
  workerLang: LangCode
  localLang: LangCode
  onOpenChange: (open: boolean) => void
  onRun: (text: string) => void
}

export function TextTrialPopup({ open, suspended, workerLang, localLang, onOpenChange, onRun }: TextTrialPopupProps) {
  const [text, setText] = useState('')
  const rootRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const worker = LANGUAGES[workerLang]
  const local = LANGUAGES[localLang]
  const samples = SAMPLE_SCENARIOS.map((sample) => ({
    ...sample,
    phrase: getPhrase(sample.id, workerLang).text,
  })).filter((sample) => sample.phrase)

  useEffect(() => {
    if (!open) return
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 60)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChange(false)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open, onOpenChange])

  useEffect(() => {
    setText('')
  }, [workerLang])

  const submit = () => {
    const value = text.trim()
    if (!value) return
    onOpenChange(false)
    setText('')
    onRun(value)
  }

  return (
    <div className={`text-trial-root ${suspended ? 'is-suspended' : ''}`} ref={rootRef}>
      <button
        type="button"
        className={`text-trial-launcher ${open ? 'is-open' : ''}`}
        onClick={() => onOpenChange(!open)}
        aria-label="Open assessor text trial"
        aria-expanded={open}
        aria-controls="text-trial-panel"
        title="Type a phrase to test translation without a microphone"
      >
        <Type size={16} aria-hidden="true" />
        <span>Text trial</span>
      </button>

      <aside
        id="text-trial-panel"
        className={`text-trial-popup ${open ? 'is-open' : ''}`}
        role="dialog"
        aria-modal="false"
        aria-labelledby="text-trial-title"
        aria-hidden={!open}
        inert={!open || undefined}
      >
        <div className="text-trial-head">
          <span className="text-trial-icon" aria-hidden="true">
            <Type size={17} />
          </span>
          <div className="text-trial-copy">
            <h2 id="text-trial-title">Assessor text trial</h2>
            <p>Type a phrase or pick a sample. The result appears in the conversation.</p>
          </div>
          <button
            type="button"
            className="text-trial-close"
            onClick={() => onOpenChange(false)}
            aria-label="Close text trial"
          >
            <X size={16} />
          </button>
        </div>

        <div className="text-trial-route">
          <span>{worker.tag} · {worker.native}</span>
          <span aria-hidden="true">→</span>
          <span>{local.tag} · {local.native}</span>
        </div>

        {samples.length > 0 && (
          <div className="text-trial-samples">
            <span className="text-trial-samples-label">Samples in {worker.name}</span>
            <div className="text-trial-sample-grid">
              {samples.map((sample) => (
                <button
                  type="button"
                  key={sample.id}
                  className="text-trial-sample"
                  onClick={() => {
                    setText(sample.phrase)
                    inputRef.current?.focus()
                  }}
                  title={sample.phrase}
                >
                  <strong>{sample.label}</strong>
                  <span>{sample.phrase}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="trial-row text-trial-row">
          <div className="input-wrap">
            <Type size={16} className="trial-type-icon" />
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={`Type in ${worker.name} or English…`}
              aria-label="Text trial input"
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                submit()
              }}
            />
          </div>
          <button type="button" className="trial-go" onClick={submit} disabled={!text.trim()}>
            <Sparkles size={15} /> Try
          </button>
        </div>
      </aside>
    </div>
  )
}
