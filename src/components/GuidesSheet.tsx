import { useEffect, useRef, useState, type CSSProperties } from 'react'
import * as m from 'motion/react-m'
import { ArrowLeftRight, ArrowRight, BookOpen, HeartPulse, HardHat, IndianRupee, Save, Star, Volume2, X } from 'lucide-react'
import { GUIDE_SCENARIOS } from '../data/scenarios'
import { CATEGORY_META, type GuideCategory } from '../data/scenarioTypes'
import { ALL_LANGS, LANGUAGES, type LangCode } from '../data/languages'
import { SAVED_PHRASE_STRINGS, UI_STRINGS } from '../data/uiStrings'
import { BottomSheet } from './BottomSheet'
import { GuideIconView } from './Icon'
import { SPRING_TACTILE } from './MotionProvider'
import { hapticTap } from '../lib/haptics'
import { tts } from '../lib/tts'
import { savedPhraseIdentity, sortSavedPhrases, type SavedPhrase } from '../lib/storage'

interface GuidesSheetProps {
  open: boolean
  workerLang: LangCode
  localLang: LangCode
  uiLang: LangCode
  savedPhrases: SavedPhrase[]
  onlineAiAvailable: boolean
  offline: boolean
  onClose: () => void
  onPick: (scenarioId: string) => void
  onToggleFavorite: (scenarioId: string, sourceLang: LangCode, targetLang: LangCode) => void
  onToggleSavedFavorite: (id: string) => void
  onRemoveSavedPhrase: (id: string) => void
  onTranslateAndSave: (text: string, sourceLang: LangCode, targetLang: LangCode) => Promise<boolean>
}

const TABS: Array<{ key: GuideCategory; icon: typeof HardHat }> = [
  { key: 'work', icon: HardHat },
  { key: 'health', icon: HeartPulse },
  { key: 'pay', icon: IndianRupee },
]

export function GuidesSheet({
  open,
  workerLang,
  localLang,
  uiLang,
  savedPhrases,
  onlineAiAvailable,
  offline,
  onClose,
  onPick,
  onToggleFavorite,
  onToggleSavedFavorite,
  onRemoveSavedPhrase,
  onTranslateAndSave,
}: GuidesSheetProps) {
  const [tab, setTab] = useState<GuideCategory | 'saved'>('work')
  const [sourceLang, setSourceLang] = useState<LangCode>(workerLang)
  const [targetLang, setTargetLang] = useState<LangCode>(localLang)
  const [sourceText, setSourceText] = useState('')
  const [translating, setTranslating] = useState(false)
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const worker = LANGUAGES[workerLang]
  const local = LANGUAGES[localLang]

  useEffect(() => {
    if (!open) return
    setTab('work')
    setSourceLang(workerLang)
    setTargetLang(localLang)
    setSourceText('')
    const timer = window.setTimeout(() => closeRef.current?.focus(), 120)
    return () => window.clearTimeout(timer)
  }, [open, workerLang, localLang])

  const guides = GUIDE_SCENARIOS.filter((scenario) => scenario.category === tab)
  const meta = tab === 'saved' ? CATEGORY_META.pay : CATEGORY_META[tab]
  const ui = UI_STRINGS[uiLang]
  const savedUi = SAVED_PHRASE_STRINGS[uiLang]
  const orderedSavedPhrases = sortSavedPhrases(savedPhrases)

  const submitTranslateAndSave = async () => {
    const phrase = sourceText.trim()
    if (!phrase || translating || offline || !onlineAiAvailable || sourceLang === targetLang) return
    setTranslating(true)
    try {
      await onTranslateAndSave(phrase, sourceLang, targetLang)
    } finally {
      setTranslating(false)
    }
  }

  const swapLanguages = () => {
    setSourceLang(targetLang)
    setTargetLang(sourceLang)
  }

  return (
    <BottomSheet
      open={open}
      panelClassName="guides-panel"
      ariaLabelledBy="guides-title"
      onClose={onClose}
      header={
        <header className="sheet-head">
          <div className="sheet-title-wrap">
            <span className="sheet-title-icon" style={{ background: meta.bg, color: meta.color }}>
              <BookOpen size={20} />
            </span>
            <div>
              <h2 id="guides-title">Picture guides</h2>
              <p>
                Tap once to translate {worker.native} → <strong>{local.native}</strong> and speak aloud.
              </p>
            </div>
          </div>
          <button ref={closeRef} type="button" className="icon-btn close-btn" onClick={onClose} aria-label="Close guides">
            <X size={20} />
          </button>
        </header>
      }
    >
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
              onClick={() => {
                void hapticTap('light')
                setTab(key)
              }}
              style={active ? ({ '--tab-color': CATEGORY_META[key].color } as CSSProperties) : undefined}
            >
              {active && (
                <m.span
                  layoutId="guide-tab-indicator"
                  className="guide-tab-bg"
                  transition={SPRING_TACTILE}
                  aria-hidden="true"
                />
              )}
              <Icon size={17} />
              <span>{ui.tabs[key]}</span>
              <small>{count}</small>
            </button>
          )
        })}
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'saved'}
          className={`guide-tab saved-guide-tab ${tab === 'saved' ? 'is-active' : ''}`}
          onClick={() => {
            void hapticTap('light')
            setTab('saved')
          }}
          style={tab === 'saved' ? ({ '--tab-color': CATEGORY_META.pay.color } as CSSProperties) : undefined}
        >
          <Star size={16} />
          <span>{savedUi.savedTab}</span>
          <small>{savedPhrases.length}</small>
        </button>
      </div>

      <div className="guide-scroll">
        <section className="saved-phrase-composer" aria-label={savedUi.translateAndSave}>
          <h3>{savedUi.translateAndSave}</h3>
          <div className="saved-phrase-direction">
            <label>
              {savedUi.translationDirection}
              <span className="sr-only">{savedUi.sourcePhrase}</span>
              <select aria-label={`${savedUi.sourcePhrase} language`} value={sourceLang} onChange={(event) => setSourceLang(event.target.value as LangCode)}>
                {ALL_LANGS.map((code) => <option key={code} value={code}>{LANGUAGES[code].name}</option>)}
              </select>
            </label>
            <button type="button" className="saved-phrase-swap" aria-label={savedUi.swapDirection} onClick={swapLanguages}>
              <ArrowLeftRight size={17} />
            </button>
            <label>
              <span className="sr-only">{savedUi.translationDirection}</span>
              <select aria-label="Translation target language" value={targetLang} onChange={(event) => setTargetLang(event.target.value as LangCode)}>
                {ALL_LANGS.map((code) => <option key={code} value={code}>{LANGUAGES[code].name}</option>)}
              </select>
            </label>
          </div>
          <label className="saved-phrase-input-label" htmlFor="saved-phrase-source">{savedUi.sourcePhrase}</label>
          <textarea
            id="saved-phrase-source"
            value={sourceText}
            onChange={(event) => setSourceText(event.target.value)}
            maxLength={500}
            rows={2}
          />
          <button
            type="button"
            className="saved-phrase-translate-btn"
            disabled={!sourceText.trim() || sourceLang === targetLang || offline || !onlineAiAvailable || translating}
            onClick={() => void submitTranslateAndSave()}
          >
            <Save size={16} />
            {translating ? `${savedUi.translateAndSave}…` : savedUi.translateAndSave}
          </button>
          <p className="saved-phrase-note">{offline || !onlineAiAvailable ? savedUi.onlineAiRequired : savedUi.savedPhraseOfflineNote}</p>
          <p className="saved-phrase-note">{savedUi.deviceSpeechNote}</p>
        </section>

        {tab === 'saved' ? (
          <section className="saved-phrase-list" aria-label={savedUi.savedTab}>
            {orderedSavedPhrases.length === 0 ? (
              <p className="saved-phrase-empty">{savedUi.noSavedPhrases}</p>
            ) : orderedSavedPhrases.map((phrase) => (
              <article className="saved-phrase-card" key={phrase.id}>
                <div className="saved-phrase-card-head">
                  <span>{LANGUAGES[phrase.sourceLang].tag} → {LANGUAGES[phrase.targetLang].tag}</span>
                  {phrase.favorite && <span className="saved-phrase-favorite">{savedUi.favorite}</span>}
                </div>
                <p lang={LANGUAGES[phrase.sourceLang].code}>{phrase.sourceText}</p>
                <p lang={LANGUAGES[phrase.targetLang].code}>{phrase.translatedText}</p>
                {phrase.phonetic && <small>{phrase.phonetic}</small>}
                <div className="saved-phrase-actions">
                  <button type="button" aria-label={savedUi.favorite} aria-pressed={phrase.favorite} onClick={() => onToggleSavedFavorite(phrase.id)}>
                    <Star size={15} fill={phrase.favorite ? 'currentColor' : 'none'} /> {phrase.favorite ? savedUi.unfavorite : savedUi.favorite}
                  </button>
                  <button type="button" aria-label={savedUi.phraseRemoved} onClick={() => onRemoveSavedPhrase(phrase.id)}>{savedUi.phraseRemoved}</button>
                  <button type="button" aria-label={`${ui.previewVoice}: ${LANGUAGES[phrase.targetLang].name}`} onClick={() => void tts.speak(phrase.translatedText, phrase.targetLang)}>
                    <Volume2 size={15} /> {LANGUAGES[phrase.targetLang].tag}
                  </button>
                </div>
              </article>
            ))}
          </section>
        ) : (
          <>
            <div className="guide-intro">
              <span className="guide-intro-line" style={{ background: meta.color }} />
              <p>
                Tap any picture card. The phrase translates into simple <strong>{local.native}</strong> and plays aloud.
              </p>
              <span className="guide-target-pill">
                <Volume2 size={14} /> {local.native}
              </span>
            </div>

            <div className="guide-grid">
              {guides.map((scenario) => {
                const favoriteIdentity = savedPhraseIdentity({
                  sourceLang: workerLang,
                  targetLang: localLang,
                  sourceText: scenario.phrases[workerLang].text,
                  scenarioId: scenario.id,
                })
                const isFavorite = savedPhrases.some((phrase) => phrase.id === favoriteIdentity && phrase.favorite)
                return (
                  <div key={scenario.id} className="guide-card">
                    <m.button
                      type="button"
                      className="guide-card-main"
                      onClick={() => {
                        tts.stop()
                        void hapticTap('medium')
                        onPick(scenario.id)
                      }}
                      aria-label={`Translate and speak: ${scenario.title}, into ${local.name}`}
                      whileTap={{ scale: 0.97 }}
                      transition={SPRING_TACTILE}
                    >
                      <span
                        className="guide-card-icon"
                        style={{ background: CATEGORY_META[scenario.category].bg, color: CATEGORY_META[scenario.category].color }}
                      >
                        <GuideIconView name={scenario.icon} size={24} />
                      </span>
                      <span className="guide-card-copy">
                        <span className="guide-card-title" lang={worker.code}>
                          {scenario.phrases[workerLang].text}
                        </span>
                        <span className="guide-card-native">{scenario.title}</span>
                      </span>
                    </m.button>

                    <div className="guide-card-footer">
                      <button
                        type="button"
                        className="guide-preview-btn"
                        aria-label={`Hear in ${worker.name}: ${scenario.title}`}
                        title={ui.previewVoice}
                        onClick={() => {
                          void hapticTap('light')
                          void tts.speak(scenario.phrases[workerLang].text, workerLang)
                        }}
                      >
                        <Volume2 size={13} />
                        <span>{worker.tag}</span>
                      </button>
                      <span className="guide-arrow">
                        {worker.tag} <ArrowRight size={11} /> {local.tag}
                      </span>
                      <button
                        type="button"
                        className={`guide-favorite-btn ${isFavorite ? 'is-favorite' : ''}`}
                        aria-label={isFavorite ? savedUi.unfavorite : savedUi.favorite}
                        aria-pressed={isFavorite}
                        onClick={() => onToggleFavorite(scenario.id, workerLang, localLang)}
                      >
                        <Star size={15} fill={isFavorite ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            <p className="guide-footnote">
              {GUIDE_SCENARIOS.length} built-in situations · works completely offline
            </p>
          </>
        )}
      </div>
    </BottomSheet>
  )
}
