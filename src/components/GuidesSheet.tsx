import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import * as m from 'motion/react-m'
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  HardHat,
  HeartPulse,
  IndianRupee,
  Plus,
  Star,
  Trash2,
  Volume2,
  X,
} from 'lucide-react'
import { GUIDE_SCENARIOS, SCENARIO_BY_ID } from '../data/scenarios'
import { CATEGORY_META, type GuideCategory } from '../data/scenarioTypes'
import { LANGUAGES, type LangCode } from '../data/languages'
import { UI_EXTRA, UI_STRINGS } from '../data/uiStrings'
import { BottomSheet } from './BottomSheet'
import { GuideIconView } from './Icon'
import { SPRING_TACTILE } from './MotionProvider'
import { hapticTap } from '../lib/haptics'
import { sortSavedPhrases, type SavedPhrase } from '../lib/storage'
import { tts } from '../lib/tts'

type GuideTab = GuideCategory | 'saved'

interface GuidesSheetProps {
  open: boolean
  workerLang: LangCode
  localLang: LangCode
  uiLang: LangCode
  offline?: boolean
  aiReady?: boolean
  savedPhrases?: SavedPhrase[]
  onClose: () => void
  onPick: (scenarioId: string) => void
  onPickSaved?: (phrase: SavedPhrase) => void
  onToggleFavoriteScenario?: (scenarioId: string) => void
  onToggleFavoriteSaved?: (id: string) => void
  onDeleteSaved?: (id: string) => void
  onAddSavedPhrase?: (
    text: string,
    fromLang: LangCode,
    toLang: LangCode,
  ) => Promise<{ ok: boolean; error?: string }>
}

const TABS: Array<{ key: GuideTab; icon: typeof HardHat }> = [
  { key: 'work', icon: HardHat },
  { key: 'health', icon: HeartPulse },
  { key: 'pay', icon: IndianRupee },
  { key: 'saved', icon: Star },
]

const SAVED_TAB_META = {
  color: '#D97706',
  bg: 'rgba(217, 119, 6, 0.14)',
}

export function GuidesSheet({
  open,
  workerLang,
  localLang,
  uiLang,
  offline = false,
  aiReady = false,
  savedPhrases = [],
  onClose,
  onPick,
  onPickSaved,
  onToggleFavoriteScenario,
  onToggleFavoriteSaved,
  onDeleteSaved,
  onAddSavedPhrase,
}: GuidesSheetProps) {
  const [tab, setTab] = useState<GuideTab>('work')
  const [draftText, setDraftText] = useState('')
  const [draftReverse, setDraftReverse] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)
  const [draftError, setDraftError] = useState('')
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const worker = LANGUAGES[workerLang]
  const local = LANGUAGES[localLang]

  useEffect(() => {
    if (!open) return
    setTab('work')
    setDraftText('')
    setDraftError('')
    setSavingDraft(false)
    const timer = window.setTimeout(() => closeRef.current?.focus(), 120)
    return () => window.clearTimeout(timer)
  }, [open])

  const guides = tab === 'saved' ? [] : GUIDE_SCENARIOS.filter((scenario) => scenario.category === tab)
  const sortedSaved = sortSavedPhrases(savedPhrases)
  const starredScenarioIds = new Set(
    savedPhrases.filter((item) => item.kind === 'guide' && item.scenarioId).map((item) => item.scenarioId!),
  )
  const meta = tab === 'saved' ? SAVED_TAB_META : CATEGORY_META[tab]
  const ui = UI_STRINGS[uiLang]
  const uiExtra = UI_EXTRA[uiLang]
  const draftFromLang = draftReverse ? localLang : workerLang
  const draftToLang = draftReverse ? workerLang : localLang

  const handleAddSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const clean = draftText.trim()
    if (!clean || !onAddSavedPhrase || offline || savingDraft) return
    setSavingDraft(true)
    setDraftError('')
    try {
      const outcome = await onAddSavedPhrase(clean, draftFromLang, draftToLang)
      if (outcome.ok) {
        setDraftText('')
      } else {
        setDraftError(outcome.error || uiExtra.translateFailed)
      }
    } finally {
      setSavingDraft(false)
    }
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
          const count =
            key === 'saved'
              ? sortedSaved.length
              : GUIDE_SCENARIOS.filter((scenario) => scenario.category === key).length
          const tabColor = key === 'saved' ? SAVED_TAB_META.color : CATEGORY_META[key].color
          const tabLabel = key === 'saved' ? uiExtra.savedTab : ui.tabs[key]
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
              style={active ? ({ '--tab-color': tabColor } as CSSProperties) : undefined}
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
              <span>{tabLabel}</span>
              <small>{count}</small>
            </button>
          )
        })}
      </div>

      <div className="guide-scroll">
        {tab === 'saved' ? (
          <>
            {onAddSavedPhrase && (
              <form className="saved-add-form" onSubmit={(event) => void handleAddSubmit(event)}>
                <div className="saved-add-head">
                  <span className="saved-dir-badge">
                    {LANGUAGES[draftFromLang].native} <ArrowRight size={12} aria-hidden="true" />{' '}
                    <strong>{LANGUAGES[draftToLang].native}</strong>
                  </span>
                  <button
                    type="button"
                    className="saved-swap-btn"
                    onClick={() => {
                      void hapticTap('light')
                      setDraftReverse((prev) => !prev)
                    }}
                    aria-label="Swap source and target languages"
                    title="Swap languages"
                  >
                    <ArrowLeftRight size={13} />
                    <span>{LANGUAGES[draftFromLang].tag} ⇄ {LANGUAGES[draftToLang].tag}</span>
                  </button>
                </div>

                <div className="saved-add-row">
                  <input
                    type="text"
                    className="saved-add-input"
                    value={draftText}
                    onChange={(event) => {
                      setDraftText(event.target.value)
                      if (draftError) setDraftError('')
                    }}
                    placeholder={uiExtra.addPhrasePlaceholder}
                    aria-label={uiExtra.addPhrasePlaceholder}
                    disabled={offline || savingDraft}
                  />
                  <button
                    type="submit"
                    className="saved-add-btn"
                    disabled={offline || savingDraft || !draftText.trim()}
                  >
                    <Plus size={15} />
                    <span>{savingDraft ? '…' : uiExtra.translateSaveBtn}</span>
                  </button>
                </div>

                {(offline || !aiReady) && (
                  <p className="saved-add-hint">{uiExtra.offlineAddDisabledHint}</p>
                )}
                {draftError && (
                  <p className="saved-add-error" role="alert">
                    {draftError}
                  </p>
                )}
              </form>
            )}

            {sortedSaved.length === 0 ? (
              <div className="saved-empty">
                <span className="saved-empty-icon" aria-hidden="true">
                  <Star size={22} />
                </span>
                <strong>{uiExtra.savedEmptyTitle}</strong>
                <p>{uiExtra.savedEmptyHint}</p>
              </div>
            ) : (
              <div className="saved-list">
                {sortedSaved.map((item) => {
                  if (item.kind === 'guide' && item.scenarioId) {
                    const scenario = SCENARIO_BY_ID[item.scenarioId]
                    if (!scenario) return null
                    return (
                      <div key={item.id} className="saved-card is-favorite">
                        <button
                          type="button"
                          className="saved-card-main"
                          onClick={() => {
                            tts.stop()
                            void hapticTap('medium')
                            onPick(scenario.id)
                          }}
                          aria-label={`Translate and speak: ${scenario.title}, into ${local.name}`}
                        >
                          <div className="saved-card-top">
                            <span
                              className="saved-card-icon"
                              style={{
                                background: CATEGORY_META[scenario.category].bg,
                                color: CATEGORY_META[scenario.category].color,
                              }}
                            >
                              <GuideIconView name={scenario.icon} size={18} />
                            </span>
                            <span className="saved-route-pill">
                              {worker.tag} <ArrowRight size={10} aria-hidden="true" /> {local.tag}
                            </span>
                          </div>
                          <span className="saved-source" lang={workerLang}>
                            {scenario.phrases[workerLang].text}
                          </span>
                          <span className="saved-target" lang={localLang}>
                            {scenario.phrases[localLang].text}
                          </span>
                          {scenario.phrases[localLang].phon && (
                            <span className="saved-phonetic">{scenario.phrases[localLang].phon}</span>
                          )}
                        </button>

                        <div className="saved-card-footer">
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
                          <div className="saved-card-actions">
                            {onToggleFavoriteScenario && (
                              <button
                                type="button"
                                className="saved-action-btn is-star is-active"
                                aria-pressed={true}
                                aria-label={`${uiExtra.unstarFavorite}: ${scenario.title}`}
                                title={uiExtra.unstarFavorite}
                                onClick={() => {
                                  void hapticTap('light')
                                  onToggleFavoriteScenario(scenario.id)
                                }}
                              >
                                <Star size={14} fill="currentColor" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  }

                  const src = LANGUAGES[item.sourceLang]
                  const tgt = LANGUAGES[item.targetLang]
                  return (
                    <div key={item.id} className={`saved-card ${item.favorite ? 'is-favorite' : ''}`}>
                      <button
                        type="button"
                        className="saved-card-main"
                        onClick={() => {
                          tts.stop()
                          void hapticTap('medium')
                          onPickSaved?.(item)
                        }}
                        aria-label={`Speak saved phrase into ${tgt.name}: ${item.sourceText}`}
                      >
                        <div className="saved-card-top">
                          <span className="saved-card-icon is-custom">
                            {item.icon ? <GuideIconView name={item.icon} size={18} /> : <BookOpen size={17} />}
                          </span>
                          <span className="saved-route-pill">
                            {src.tag} <ArrowRight size={10} aria-hidden="true" /> {tgt.tag}
                          </span>
                        </div>
                        <span className="saved-source" lang={item.sourceLang}>
                          {item.sourceText}
                        </span>
                        <span className="saved-target" lang={item.targetLang}>
                          {item.translatedText}
                        </span>
                        {item.phonetic && <span className="saved-phonetic">{item.phonetic}</span>}
                      </button>

                      <div className="saved-card-footer">
                        <button
                          type="button"
                          className="guide-preview-btn"
                          aria-label={`Hear in ${src.name}: ${item.sourceText}`}
                          title={ui.previewVoice}
                          onClick={() => {
                            void hapticTap('light')
                            void tts.speak(item.sourceText, item.sourceLang)
                          }}
                        >
                          <Volume2 size={13} />
                          <span>{src.tag}</span>
                        </button>
                        <div className="saved-card-actions">
                          {onToggleFavoriteSaved && (
                            <button
                              type="button"
                              className={`saved-action-btn is-star ${item.favorite ? 'is-active' : ''}`}
                              aria-pressed={item.favorite}
                              aria-label={item.favorite ? uiExtra.unstarFavorite : uiExtra.starFavorite}
                              title={item.favorite ? uiExtra.unstarFavorite : uiExtra.starFavorite}
                              onClick={() => {
                                void hapticTap('light')
                                onToggleFavoriteSaved(item.id)
                              }}
                            >
                              <Star size={14} fill={item.favorite ? 'currentColor' : 'none'} />
                            </button>
                          )}
                          {onDeleteSaved && (
                            <button
                              type="button"
                              className="saved-action-btn is-danger"
                              aria-label={`${uiExtra.deleteSavedLabel}: ${item.sourceText}`}
                              title={uiExtra.deleteSavedLabel}
                              onClick={() => {
                                void hapticTap('light')
                                onDeleteSaved(item.id)
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            <p className="guide-footnote">{uiExtra.offlineDeviceVoiceNote}</p>
          </>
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
                const isStarred = starredScenarioIds.has(scenario.id)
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
                        style={{
                          background: CATEGORY_META[scenario.category].bg,
                          color: CATEGORY_META[scenario.category].color,
                        }}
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

                      <div className="guide-card-footer-right">
                        <span className="guide-arrow">
                          {worker.tag} <ArrowRight size={11} /> {local.tag}
                        </span>
                        {onToggleFavoriteScenario && (
                          <button
                            type="button"
                            className={`guide-fav-btn ${isStarred ? 'is-active' : ''}`}
                            aria-pressed={isStarred}
                            aria-label={
                              isStarred
                                ? `${uiExtra.unstarFavorite}: ${scenario.title}`
                                : `${uiExtra.starFavorite}: ${scenario.title}`
                            }
                            title={isStarred ? uiExtra.unstarFavorite : uiExtra.starFavorite}
                            onClick={() => {
                              void hapticTap('light')
                              onToggleFavoriteScenario(scenario.id)
                            }}
                          >
                            <Star size={14} fill={isStarred ? 'currentColor' : 'none'} />
                          </button>
                        )}
                      </div>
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
