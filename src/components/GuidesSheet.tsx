import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, BookOpen, HardHat, HeartPulse, IndianRupee, Volume2, X } from 'lucide-react'
import { GUIDE_SCENARIOS } from '../data/scenarios'
import { CATEGORY_META, type GuideCategory } from '../data/scenarioTypes'
import { LANGUAGES, type LangCode } from '../data/languages'
import { GuideIconView } from './Icon'

interface GuidesSheetProps {
  open: boolean
  workerLang: LangCode
  localLang: LangCode
  onClose: () => void
  onPick: (scenarioId: string) => void
}

const TABS: Array<{ key: GuideCategory; icon: typeof HardHat }> = [
  { key: 'work', icon: HardHat },
  { key: 'health', icon: HeartPulse },
  { key: 'pay', icon: IndianRupee },
]

export function GuidesSheet({ open, workerLang, localLang, onClose, onPick }: GuidesSheetProps) {
  const [tab, setTab] = useState<GuideCategory>('work')
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const worker = LANGUAGES[workerLang]
  const local = LANGUAGES[localLang]

  useEffect(() => {
    if (!open) return
    setTab('work')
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
  const guides = GUIDE_SCENARIOS.filter((scenario) => scenario.category === tab)
  const meta = CATEGORY_META[tab]

  return (
    <div className="overlay sheet-overlay" onMouseDown={onClose}>
      <section
        className="sheet-panel guides-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guides-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="sheet-grabber" aria-hidden="true" />
        <header className="sheet-head">
          <div className="sheet-title-wrap">
            <span className="sheet-title-icon" style={{ background: meta.bg, color: meta.color }}>
              <BookOpen size={22} />
            </span>
            <div>
              <h2 id="guides-title">Picture guides</h2>
              <p>
                One tap translates {worker.native} → <strong>{local.native}</strong> and speaks aloud.
              </p>
            </div>
          </div>
          <button ref={closeRef} type="button" className="icon-btn close-btn" onClick={onClose} aria-label="Close guides">
            <X size={22} />
          </button>
        </header>

        <div className="guide-tabs" role="tablist" aria-label="Guide categories">
          {TABS.map(({ key, icon: Icon }) => {
            const count = GUIDE_SCENARIOS.filter((scenario) => scenario.category === key).length
            const active = tab === key
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                className={`guide-tab ${active ? 'is-active' : ''}`}
                onClick={() => setTab(key)}
                style={active ? ({ '--tab-color': CATEGORY_META[key].color } as CSSProperties) : undefined}
              >
                <Icon size={19} />
                <span>{CATEGORY_META[key].label}</span>
                <small>{count}</small>
              </button>
            )
          })}
        </div>

        <div className="guide-scroll">
          <div className="guide-intro">
            <span className="guide-intro-line" style={{ background: meta.color }} />
            <p>
              Tap any picture. The worker’s question is translated into easy <strong>{local.native}</strong> and read
              aloud automatically.
            </p>
            <span className="guide-target-pill">
              <Volume2 size={13} /> {local.native}
            </span>
          </div>

          <div className="guide-grid">
            {guides.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                className="guide-card"
                onClick={() => onPick(scenario.id)}
                aria-label={`Translate and speak: ${scenario.title}, into ${local.name}`}
              >
                <span
                  className="guide-card-icon"
                  style={{ background: CATEGORY_META[scenario.category].bg, color: CATEGORY_META[scenario.category].color }}
                >
                  <GuideIconView name={scenario.icon} size={30} />
                </span>
                <span className="guide-card-copy">
                  <span className="guide-card-title">{scenario.title}</span>
                  <span className="guide-card-native" lang={worker.code}>
                    {scenario.phrases[workerLang].text}
                  </span>
                </span>
                <span className="guide-card-footer">
                  <span className="guide-speak">
                    <Volume2 size={14} /> Tap to speak
                  </span>
                  <span className="guide-arrow">
                    {worker.tag} <ArrowRight size={12} /> {local.tag}
                  </span>
                </span>
              </button>
            ))}
          </div>

          <p className="guide-footnote">
            {GUIDE_SCENARIOS.length} real-life situations built in · works without an API key
          </p>
        </div>
      </section>
    </div>
  )
}
