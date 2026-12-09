import { useState } from 'react'
import { BookOpen, RotateCw, Siren, Square, Volume2 } from 'lucide-react'
import { LANGUAGES, type LangCode, type Side } from '../data/languages'
import { SCENARIO_BY_ID } from '../data/scenarios'
import type { ChatMessage } from '../lib/chat'
import { hapticTap } from '../lib/haptics'
import { GuideIconView } from './Icon'
import { LanguagePicker } from './LanguagePicker'
import { TalkButton } from './TalkButton'

interface WalkieScreenProps {
  workerLang: LangCode
  localLang: LangCode
  messages: ChatMessage[]
  listeningSide: Side | null
  processingSide: Side | null
  flipped: boolean
  wisprReady: boolean
  aiReady: boolean
  demoRunning: boolean
  demoSide: Side | null
  demoTitle: string | null
  demoTurn: { current: number; total: number } | null
  speakingSide: Side | null
  onWorkerLangChange: (lang: LangCode) => void
  onLocalLangChange: (lang: LangCode) => void
  onStart: (side: Side) => void
  onStop: () => void
  onToggleFlip: () => void
  onOpenGuides: () => void
  onEmergency: () => void
  onOpenSettings: () => void
  onReplay: (side: Side, text: string, lang: LangCode) => void
  onShowBillboard: (message: ChatMessage) => void
  onQuickPhrase: (scenarioId: string) => void
  onStopDemo: () => void
}

const CATEGORY_CHIPS: Array<{ scenarioId: string; labels: Record<LangCode, string> }> = [
  {
    scenarioId: 'helmet-needed',
    labels: { bho: 'सुरक्षा', hin: 'सुरक्षा', ori: 'ସୁରକ୍ଷା', ben: 'সুরক্ষা', tam: 'பாதுகாப்பு', kan: 'ಸುರಕ್ಷತೆ', mal: 'സുരക്ഷ', mar: 'सुरक्षा', guj: 'સલામતી', tel: 'సురక్ష', eng: 'Safety' },
  },
  {
    scenarioId: 'fever',
    labels: { bho: 'सेहत', hin: 'स्वास्थ्य', ori: 'ସ୍ୱାସ୍ଥ୍ୟ', ben: 'স্বাস্থ্য', tam: 'உடல்நலம்', kan: 'ಆರೋಗ್ಯ', mal: 'ആരോഗ്യം', mar: 'आरोग्य', guj: 'આરોગ્ય', tel: 'ఆరోగ్యం', eng: 'Health' },
  },
  {
    scenarioId: 'daily-wage-confirm',
    labels: { bho: 'मजदूरी', hin: 'मजदूरी', ori: 'ମଜୁରୀ', ben: 'মজুরি', tam: 'கூலி', kan: 'ಕೂಲಿ', mal: 'കൂലി', mar: 'मजुरी', guj: 'મજૂરી', tel: 'కూలి', eng: 'Wages' },
  },
  {
    scenarioId: 'ration-card',
    labels: { bho: 'राशन', hin: 'राशन', ori: 'ରେସନ', ben: 'রেশন', tam: 'ரேஷன்', kan: 'ರೇಷನ್', mal: 'റേഷൻ', mar: 'रेशन', guj: 'રાશન', tel: 'రేషన్', eng: 'Ration' },
  },
]

const latencyLabel = (message: ChatMessage | null): string | null => {
  if (!message || typeof message.durationMs !== 'number') return null
  return message.durationMs < 1000 ? `${message.durationMs}ms` : `${(message.durationMs / 1000).toFixed(1)}s`
}

export function WalkieScreen({
  workerLang,
  localLang,
  messages,
  listeningSide,
  processingSide,
  flipped,
  wisprReady,
  aiReady,
  demoRunning,
  demoSide,
  demoTitle,
  demoTurn,
  speakingSide,
  onWorkerLangChange,
  onLocalLangChange,
  onStart,
  onStop,
  onToggleFlip,
  onOpenGuides,
  onEmergency,
  onOpenSettings,
  onReplay,
  onShowBillboard,
  onQuickPhrase,
  onStopDemo,
}: WalkieScreenProps) {
  const [openPicker, setOpenPicker] = useState<Side | null>(null)
  const latest = messages.length ? messages[messages.length - 1] : null
  const empty = SCENARIO_BY_ID['helmet-needed']
  const worker = LANGUAGES[workerLang]
  const local = LANGUAGES[localLang]

  const latestIsWorker = latest?.side === 'labour'
  const localText = latest ? (latestIsWorker ? latest.translatedText : latest.sourceText) : empty.phrases[localLang].text
  const localPhon = latest ? (latestIsWorker ? latest.phonetic : '') : empty.phrases[localLang].phon
  const workerText = latest ? (latestIsWorker ? latest.sourceText : latest.translatedText) : empty.phrases[workerLang].text
  const workerPhon = latest ? (latestIsWorker ? '' : latest.phonetic) : empty.phrases[workerLang].phon

  const localMeta = latest
    ? latest.engine === 'ai'
      ? 'AI translated · device voice'
      : latest.speechEngine === 'wispr'
        ? 'Wispr Flow cleaned · cached'
        : 'Cached offline · device voice'
    : 'Cached offline · device voice'

  const workerMeta = latest
    ? latest.title
      ? `Matched: ${latest.title}`
      : latest.noMatch
        ? 'Free-form · no guide match'
        : 'Live speech · free-form'
    : `Matched: ${empty.title}`

  const workerLatency = latencyLabel(latest)
  const statusOn = wisprReady || aiReady
  const statusLabel =
    wisprReady && aiReady
      ? 'Wispr + AI on'
      : wisprReady
        ? 'Wispr on'
        : aiReady
          ? 'AI on'
          : 'Offline · guided'

  const replayLocal = () => {
    if (!localText) return
    void hapticTap('light')
    onReplay('local', localText, localLang)
  }

  const panelFor = (side: Side) => {
    const isLocal = side === 'local'
    const lang = isLocal ? localLang : workerLang
    const language = LANGUAGES[lang]
    const text = isLocal ? localText : workerText
    const phon = isLocal ? localPhon : workerPhon
    const meta = isLocal ? localMeta : workerMeta
    const latency = isLocal ? null : workerLatency
    const listening = listeningSide === side
    const processing = processingSide === side
    const demoActive = demoRunning && demoSide === side

    return (
      <section
        key={side}
        className={`walk-panel talk-zone is-${isLocal ? 'local' : 'labour'} zone-${isLocal ? 'local' : 'labour'} ${
          isLocal && flipped ? 'is-flipped' : ''
        }`}
        aria-label={isLocal ? 'Local language panel' : 'Worker language panel'}
      >
        <div className="walk-panel-head">
          <LanguagePicker
            side={isLocal ? 'local' : 'labour'}
            selectedLang={lang}
            open={openPicker === side}
            disabled={Boolean(listeningSide) || Boolean(processingSide) || demoRunning}
            align={isLocal ? 'left' : 'right'}
            dropDown={isLocal}
            variant="panel"
            layoutScope={`walk-${side}`}
            onToggleOpen={() => setOpenPicker((current) => (current === side ? null : side))}
            onClose={() => setOpenPicker((current) => (current === side ? null : current))}
            onChange={(next) => {
              if (isLocal) onLocalLangChange(next)
              else onWorkerLangChange(next)
              setOpenPicker(null)
            }}
          />

          {isLocal ? (
            <button
              type="button"
              className={`walk-replay ${speakingSide === 'local' ? 'is-speaking' : ''}`}
              onClick={replayLocal}
              aria-label={`Replay the ${language.name} card`}
            >
              {speakingSide === 'local' ? (
                <Square size={12} fill="currentColor" aria-hidden="true" />
              ) : (
                <Volume2 size={14} aria-hidden="true" />
              )}
              {speakingSide === 'local' ? 'Stop' : 'Replay'}
            </button>
          ) : (
            <span
              className="walk-phone-pill"
              title="Two-phone relay needs the native Nearby Connections build. This browser version is single-device."
            >
              2-phone: off
            </span>
          )}
        </div>

        <button
          type="button"
          className="walk-card"
          onClick={() => {
            if (!latest) return
            void hapticTap('light')
            onShowBillboard(latest)
          }}
          aria-label={`Latest ${language.name} translation: ${text}. ${latest ? 'Open full-screen card.' : ''}`}
        >
          <p className="walk-card-text" lang={language.code}>
            {text}
          </p>
          {phon && <p className="walk-card-phon">{phon}</p>}
          <span className="walk-card-divider" aria-hidden="true" />
          <div className="walk-card-foot">
            <span className="walk-card-meta">{meta}</span>
            {latency && <span className="walk-latency">{latency}</span>}
          </div>
        </button>

        {!isLocal && (
          <div className="walk-chips" role="group" aria-label="Quick worker phrases">
            {CATEGORY_CHIPS.map((chip) => {
              const scenario = SCENARIO_BY_ID[chip.scenarioId]
              if (!scenario) return null
              const label = chip.labels[workerLang] ?? scenario.title
              return (
                <button
                  key={chip.scenarioId}
                  type="button"
                  className="walk-chip"
                  onClick={() => {
                    void hapticTap('light')
                    onQuickPhrase(chip.scenarioId)
                  }}
                  aria-label={`Speak ${scenario.title}`}
                >
                  <GuideIconView name={scenario.icon} size={16} />
                  <span lang={workerLang}>{label}</span>
                </button>
              )
            })}
          </div>
        )}

        <TalkButton
          side={side}
          lang={lang}
          targetLang={isLocal ? workerLang : localLang}
          listening={listening}
          processing={processing}
          disabled={demoRunning || Boolean(processingSide)}
          demoActive={demoActive}
          variant="panel"
          onStart={() => onStart(side)}
          onStop={onStop}
        />
      </section>
    )
  }

  return (
    <main className="walkie-screen" aria-label="VaniSetu voice walkie-talkie">
      {demoRunning && (
        <div className="walk-demo-strip" role="status">
          <span>
            Sample {demoTurn ? `${demoTurn.current}/${demoTurn.total}` : ''} · {demoTitle ?? 'playing'}
          </span>
          <button type="button" onClick={onStopDemo}>
            Stop
          </button>
        </div>
      )}

      {panelFor('local')}

      <div className="walk-controls" role="group" aria-label="Walkie-talkie controls">
        <button
          type="button"
          className={`walk-status ${statusOn ? 'is-on' : ''}`}
          onClick={onOpenSettings}
          aria-label="Open settings"
          title={
            wisprReady && aiReady
              ? 'Wispr Flow and AI translator are on. Open settings.'
              : wisprReady
                ? 'Wispr Flow is on. Open settings.'
                : aiReady
                  ? 'AI translator is on. Open settings.'
                  : 'Guided offline phrasebook. Tap to add a voice or AI key.'
          }
        >
          <span className="walk-status-dot" aria-hidden="true" />
          <span className="walk-status-text">{statusLabel}</span>
        </button>

        <button
          type="button"
          className="walk-ctrl"
          onClick={() => {
            void hapticTap('light')
            onToggleFlip()
          }}
          aria-pressed={flipped}
          aria-label="Flip the local area 180 degrees for face-to-face table conversation"
          title="Face-to-face table mode"
        >
          <RotateCw size={13} aria-hidden="true" />
          180° Flip
        </button>

        <button type="button" className="walk-ctrl" onClick={onOpenGuides} aria-label="Open picture guides">
          <BookOpen size={13} aria-hidden="true" />
          Guides
        </button>

        <button type="button" className="walk-sos" onClick={onEmergency} aria-label="Open Emergency Mode">
          <Siren size={13} aria-hidden="true" />
          SOS
        </button>
      </div>

      {panelFor('labour')}
    </main>
  )
}
