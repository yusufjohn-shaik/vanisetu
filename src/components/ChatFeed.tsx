import { useEffect, useRef } from 'react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  FileText,
  IndianRupee,
  ListTodo,
  Maximize2,
  Play,
  Reply,
  ShieldAlert,
  Sparkles,
  Star,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TriangleAlert,
  Volume2,
} from 'lucide-react'
import { LANGUAGES, SIDE_LABEL, otherSide, type LangCode, type Side } from '../data/languages'
import { getLocalizedReplyLabel, getQuickReplies } from '../data/replies'
import { SCENARIO_BY_ID } from '../data/scenarios'
import { SAVED_PHRASE_STRINGS, UI_STRINGS } from '../data/uiStrings'
import { GuideIconView } from './Icon'
import { OrganicWaveform } from './OrganicWaveform'
import { EASE_OUT, SPRING_GENTLE, SPRING_TACTILE } from './MotionProvider'
import { hapticTap } from '../lib/haptics'
import type { ChatMessage } from '../lib/chat'
import { isSavableChatMessage, savedPhraseIdentity, type SavedPhrase } from '../lib/storage'

interface ChatFeedProps {
  messages: ChatMessage[]
  savedPhrases: SavedPhrase[]
  workerLang: LangCode
  localLang: LangCode
  uiLang: LangCode
  interim: { side: Side; text: string } | null
  processingSide: Side | null
  speakingId: string | null
  demoLabel: string | null
  demoTurn: { current: number; total: number } | null
  wisprReady: boolean
  aiReady: boolean
  needsOnboarding: boolean
  onReplay: (message: ChatMessage) => void
  onStopSpeech: () => void
  onFeedback: (id: string, value: 'up' | 'down') => void
  onClear: () => void
  onOpenGuides: () => void
  onOpenSettings: () => void
  onOpenSimulate: () => void
  onStopDemo: () => void
  onQuickPhrase: (scenarioId: string) => void
  onSpeakWelcome: () => void
  onShowBillboard: (message: ChatMessage) => void
  onQuickReply: (scenarioId: string, replySide: Side) => void
  onConfirmSuggestion: (messageId: string, scenarioId: string) => void
  onOpenShiftLog: () => void
  onOpenMeetingAgent: () => void
  onOpenSpeechInspector: () => void
  onToggleSavedPhrase: (message: ChatMessage) => void
  onOpenUiLang: () => void
}

const QUICK_STARTERS = ['helmet-needed', 'fever', 'daily-wage-confirm'] as const

const timeLabel = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export function ChatFeed({
  messages,
  savedPhrases,
  workerLang,
  localLang,
  uiLang,
  interim,
  processingSide,
  speakingId,
  demoLabel,
  demoTurn,
  wisprReady,
  aiReady,
  needsOnboarding,
  onReplay,
  onStopSpeech,
  onFeedback,
  onClear,
  onOpenGuides,
  onOpenSettings,
  onOpenSimulate,
  onStopDemo,
  onQuickPhrase,
  onSpeakWelcome,
  onShowBillboard,
  onQuickReply,
  onConfirmSuggestion,
  onOpenShiftLog,
  onOpenMeetingAgent,
  onOpenSpeechInspector,
  onToggleSavedPhrase,
  onOpenUiLang,
}: ChatFeedProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: messages.length > 1 ? 'smooth' : 'auto' })
  }, [messages.length, interim, processingSide])

  const speakingMessage = messages.find((message) => message.id === speakingId)
  const showStatusBar = messages.length > 0 || Boolean(speakingMessage) || Boolean(demoLabel)
  const ui = UI_STRINGS[uiLang]
  const savedUi = SAVED_PHRASE_STRINGS[uiLang]
  const latestMessage = messages[messages.length - 1]
  const liveAnnouncement = latestMessage
    ? `${SIDE_LABEL[latestMessage.side]} said: ${latestMessage.sourceText}. ${LANGUAGES[latestMessage.targetLang].native} translation: ${latestMessage.translatedText}.`
    : ''

  return (
    <section className="chat-shell" aria-label="Live translated conversation">
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </span>
      {showStatusBar && (
        <div className="chat-status-bar">
          <span className="chat-count">
            {demoLabel
              ? `Sample · ${demoTurn?.current ?? 1}/${demoTurn?.total ?? 6}`
              : `${messages.length} ${messages.length === 1 ? 'translation' : 'translations'}`}
          </span>

          <div className="chat-actions">
            {speakingMessage && (
              <button type="button" className="chat-audio-chip is-speaking" onClick={onStopSpeech}>
                <AudioLines size={13} />
                <span>{ui.speakingStatus}</span>
                <Square size={10} fill="currentColor" />
              </button>
            )}
            {demoLabel && (
              <button type="button" className="chat-audio-chip is-demo" onClick={onStopDemo}>
                <Square size={10} fill="currentColor" />
                <span>{ui.stopDemoLabel}</span>
              </button>
            )}
            {messages.length > 0 && !demoLabel && (
              <>
                <button
                  type="button"
                  className="chat-log-btn"
                  aria-label="Open shift log"
                  onClick={() => {
                    void hapticTap('light')
                    onOpenShiftLog()
                  }}
                >
                  <FileText size={13} />
                  <span>{ui.shiftLogBtn}</span>
                </button>
                <button
                  type="button"
                  className="chat-log-btn meeting-open-btn"
                  aria-label="Open meeting action tracker"
                  onClick={() => {
                    void hapticTap('light')
                    onOpenMeetingAgent()
                  }}
                >
                  <ListTodo size={13} />
                  <span>Meeting → tasks</span>
                </button>
                <button
                  type="button"
                  className="chat-log-btn speech-inspector-open"
                  aria-label="Open speech intelligence inspector"
                  onClick={() => {
                    void hapticTap('light')
                    onOpenSpeechInspector()
                  }}
                >
                  <AudioLines size={13} />
                  <span>Speech intelligence</span>
                </button>
                <button type="button" className="chat-clear-btn" aria-label="Clear conversation" onClick={onClear}>
                  <Trash2 size={13} />
                  <span>{ui.clearBtn}</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="chat-scroll" ref={scrollerRef}>
        {messages.length === 0 && !interim && !processingSide && (
          <m.div
            className="chat-empty"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
          >
            <div className="empty-wave-hero">
              <OrganicWaveform active={false} color="#D97706" secondaryColor="#14B8A6" />
            </div>

            <div className="empty-copy">
              {wisprReady ? (
                <div className="wispr-hero-pill is-ready">
                  <AudioLines size={13} />
                  <span>Wispr Flow configured · live turns are labeled</span>
                </div>
              ) : (
                <button type="button" className="wispr-hero-pill is-setup" onClick={onOpenSettings}>
                  <AudioLines size={13} />
                  <span>{aiReady ? 'Offline speech · Wispr Flow optional' : 'Works offline · 11 languages'}</span>
                </button>
              )}
              <h2 className="empty-headline-native" lang={uiLang}>
                {ui.emptyHeadline}
              </h2>
              <p className="empty-headline-sub">{ui.emptySubheadline}</p>
              <p>
                {LANGUAGES[workerLang].native} → {LANGUAGES[localLang].native} — {ui.emptyInstructionSuffix}
              </p>
              <button type="button" className="empty-ui-lang-link" onClick={onOpenUiLang}>
                {ui.changeUiLang}: <strong>{LANGUAGES[uiLang].native}</strong>
              </button>
            </div>

            <div className="empty-actions">
              <button type="button" className="mini-action is-primary" onClick={onOpenSimulate}>
                <Play size={14} fill="currentColor" />
                {ui.trySample}
              </button>
              <button type="button" className="mini-action" onClick={onOpenMeetingAgent}>
                <ListTodo size={14} />
                Meeting → tasks
              </button>
              <button type="button" className="mini-action" onClick={onOpenGuides}>
                <BookOpen size={14} />
                {ui.pictureGuides}
              </button>
              <button
                type="button"
                className={`mini-action is-voice-guide ${needsOnboarding ? 'is-onboarding-pulse' : ''}`}
                aria-label={`Hear voice guide — ${ui.listenGuide}`}
                onClick={() => {
                  void hapticTap('light')
                  onSpeakWelcome()
                }}
              >
                <Volume2 size={14} />
                {ui.listenGuide}
              </button>
            </div>

            <div className="quick-try-row" aria-label="Quick phrase starters">
              {QUICK_STARTERS.map((id) => {
                const scenario = SCENARIO_BY_ID[id]
                if (!scenario) return null
                return (
                  <button
                    key={id}
                    type="button"
                    className="quick-try-chip"
                    onClick={() => {
                      void hapticTap('light')
                      onQuickPhrase(id)
                    }}
                  >
                    <GuideIconView name={scenario.icon} size={13} />
                    <span lang={workerLang}>{scenario.phrases[workerLang].text.split(/[।?!]/)[0]}</span>
                  </button>
                )
              })}
            </div>
          </m.div>
        )}

        {messages.map((message, index) => (
          <ChatCard
            key={message.id}
            message={message}
            savedPhrases={savedPhrases}
            isLatest={index === messages.length - 1 && !demoLabel && !processingSide}
            workerLang={workerLang}
            localLang={localLang}
            uiLang={uiLang}
            speaking={message.id === speakingId}
            onReplay={() => {
              void hapticTap('light')
              onReplay(message)
            }}
            onShowBillboard={() => {
              void hapticTap('light')
              onShowBillboard(message)
            }}
            onQuickReply={(scenarioId, replySide) => {
              void hapticTap('medium')
              onQuickReply(scenarioId, replySide)
            }}
            onConfirmSuggestion={(scenarioId) => {
              void hapticTap('medium')
              onConfirmSuggestion(message.id, scenarioId)
            }}
            onFeedback={(value) => {
              void hapticTap('light')
              onFeedback(message.id, value)
            }}
            onOpenGuides={onOpenGuides}
            onToggleSavedPhrase={() => onToggleSavedPhrase(message)}
          />
        ))}

        <AnimatePresence>
          {interim && (
            <m.div
              key="interim-bubble"
              className={`live-bubble bubble-${interim.side}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={SPRING_GENTLE}
            >
              <div className="live-bubble-head">
                <span className="live-dot" />
                <span>{SIDE_LABEL[interim.side]} is speaking</span>
              </div>
              <p aria-live="polite" aria-atomic="true">{interim.text || 'Listening…'}</p>
            </m.div>
          )}

          {processingSide && (
            <m.div
              key="processing-bubble"
              className={`live-bubble bubble-${processingSide} is-processing`}
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
            >
              <div className="live-bubble-head">
                <span className="processing-spinner" aria-hidden="true" />
                <span>{wisprReady ? `Wispr Flow · ${ui.translatingLabel}` : ui.translatingLabel}</span>
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  )
}

function ChatCard({
  message,
  savedPhrases,
  isLatest,
  workerLang,
  localLang,
  uiLang,
  speaking,
  onReplay,
  onShowBillboard,
  onQuickReply,
  onConfirmSuggestion,
  onFeedback,
  onOpenGuides,
  onToggleSavedPhrase,
}: {
  message: ChatMessage
  savedPhrases: SavedPhrase[]
  isLatest: boolean
  workerLang: LangCode
  localLang: LangCode
  uiLang: LangCode
  speaking: boolean
  onReplay: () => void
  onShowBillboard: () => void
  onQuickReply: (scenarioId: string, replySide: Side) => void
  onConfirmSuggestion: (scenarioId: string) => void
  onFeedback: (value: 'up' | 'down') => void
  onOpenGuides: () => void
  onToggleSavedPhrase: () => void
}) {
  const source = LANGUAGES[message.sourceLang]
  const target = LANGUAGES[message.targetLang]
  const originLabel =
    message.origin === 'preview'
      ? 'Scripted preview'
      : message.origin === 'sample'
      ? 'Sample'
      : message.origin === 'guide'
        ? 'Guide'
        : message.origin === 'reply'
          ? 'Quick reply'
          : message.origin === 'text'
            ? 'Typed'
            : message.speechEngine === 'wispr'
              ? message.engine === 'ai'
                ? 'Wispr Flow · AI'
                : 'Wispr Flow cleaned'
              : message.speechEngine === 'whisper'
                ? 'Whisper backup'
              : message.engine === 'ai'
                ? 'AI'
                : message.speechEngine === 'device'
                  ? 'Device speech'
                  : 'Guided'
  const replySide = otherSide(message.side)
  const replyLang = LANGUAGES[replySide === 'labour' ? workerLang : localLang]
  const replies =
    isLatest && !message.noMatch && !message.needsConfirmation
      ? getQuickReplies(message.matchedScenarioId, message.category)
      : []
  const suggestions =
    message.needsConfirmation && message.suggestedScenarioIds?.length
      ? message.suggestedScenarioIds.map((id) => SCENARIO_BY_ID[id]).filter(Boolean)
      : []
  const ui = UI_STRINGS[uiLang]
  const savedUi = SAVED_PHRASE_STRINGS[uiLang]
  const latencyLabel =
    typeof message.durationMs === 'number'
      ? message.durationMs < 1000
        ? `${message.durationMs}ms`
        : `${(message.durationMs / 1000).toFixed(1)}s`
      : null
  const canSavePhrase = isSavableChatMessage(message)
  const phraseIdentity = savedPhraseIdentity({
    sourceLang: message.sourceLang,
    targetLang: message.targetLang,
    sourceText: message.sourceText,
  })
  const isSaved = savedPhrases.some((phrase) => phrase.id === phraseIdentity)

  return (
    <m.article
      layout="position"
      className={`chat-card card-${message.side} ${speaking ? 'is-speaking' : ''}`}
      initial={{ opacity: 0, y: 12, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={SPRING_GENTLE}
    >
      <div className="card-rail" aria-hidden="true" />

      <div className="card-top">
        <div className="card-route">
          <span className={`card-speaker-dot is-${message.side}`} aria-hidden="true">
            {message.side === 'labour' ? '1' : '2'}
          </span>
          <span className={`route-lang route-${message.side}`}>
            {source.native} <small>{source.tag}</small>
          </span>
          <ArrowRight size={13} className="route-arrow" />
          <span className={`route-lang route-target`}>
            {target.native} <small>{target.tag}</small>
          </span>
        </div>
        <div className="card-meta-right">
          <span
            className={`origin-tag origin-${message.origin} ${message.speechEngine === 'wispr' ? 'is-wispr' : ''}`}
          >
            {originLabel}
          </span>
          {latencyLabel && <span className="card-latency">{latencyLabel}</span>}
          <span className="card-time">{timeLabel(message.createdAt)}</span>
        </div>
      </div>

      {message.title && message.icon && (
        <div className="matched-line">
          <GuideIconView name={message.icon} size={14} />
          <span>{message.title}</span>
        </div>
      )}

      {message.rawTranscript && (
        <div className="raw-diff-line">
          <span className="raw-diff-tag">{message.origin === 'preview' ? 'Scripted raw' : 'Auto-corrected'}</span>
          <del>{message.rawTranscript}</del>
        </div>
      )}

      {message.origin === 'preview' && (
        <p className="card-preview-note">Scripted example — not a live Wispr recording.</p>
      )}

      <p className="said-text" lang={source.code}>
        {message.sourceText || '—'}
      </p>

      {suggestions.length > 0 ? (
        <div className="confirm-guess-box" role="group" aria-label="Did you mean one of these phrases?">
          <p className="confirm-guess-title">
            <TriangleAlert size={14} aria-hidden="true" />
            <span>{ui.didYouMean}</span>
            <small>(Not auto-spoken)</small>
          </p>
          <div className="confirm-guess-list">
            {suggestions.map((item) => (
              <button
                key={item.id}
                type="button"
                className="confirm-guess-btn"
                onClick={() => onConfirmSuggestion(item.id)}
              >
                <span className="confirm-guess-icon">
                  <GuideIconView name={item.icon} size={16} />
                </span>
                <span className="confirm-guess-copy">
                  <strong lang={message.sourceLang}>{item.phrases[message.sourceLang].text}</strong>
                  <small>{item.title}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="translation-text" lang={target.code}>
          {message.translatedText}
        </p>
      )}

      {message.phonetic && (
        <p className="phonetic-line">
          <span className="phonetic-label">Say it</span>
          <span>{message.phonetic}</span>
          {message.confidence > 0 && message.origin === 'voice' && (
            <span className={`confidence-note ${message.confidence < 0.5 ? 'low' : ''}`}>
              {Math.round(message.confidence * 100)}%
            </span>
          )}
        </p>
      )}

      {(message.detectedTerms?.length ||
        message.entities?.amountInr ||
        message.entities?.overtimeHours ||
        message.entities?.leaveDays ||
        message.entities?.urgency === 'urgent') && (
        <div className="field-terms-row" aria-label="Detected Bharat field terms and shift entities">
          {message.entities?.urgency === 'urgent' && (
            <span className="field-entity-pill is-urgent">
              <ShieldAlert size={11} aria-hidden="true" />
              {ui.urgentTag}
            </span>
          )}
          {message.entities?.amountInr && (
            <span className="field-entity-pill is-money">
              <IndianRupee size={11} aria-hidden="true" />
              {message.entities.amountInr}
            </span>
          )}
          {message.entities?.overtimeHours && (
            <span className="field-entity-pill">{message.entities.overtimeHours}h OT</span>
          )}
          {message.entities?.leaveDays && (
            <span className="field-entity-pill">{message.entities.leaveDays}d leave</span>
          )}
          {message.detectedTerms && message.detectedTerms.length > 0 && (
            <>
              <Sparkles size={12} aria-hidden="true" />
              <span className="field-terms-label">{ui.siteTermsLabel}</span>
              {message.detectedTerms.map((term) => (
                <span key={term} className="field-term-pill">
                  {term}
                </span>
              ))}
            </>
          )}
        </div>
      )}

      {message.noMatch && (
        <div className="card-warning">
          <TriangleAlert size={14} />
          <span>{ui.noMatchInline}</span>
          <button type="button" onClick={onOpenGuides}>
            {ui.useGuideBtn}
          </button>
        </div>
      )}

      {message.entityWarning && (
        <div className="card-warning">
          <TriangleAlert size={14} />
          <span>{message.entityWarning}</span>
          <button type="button" onClick={onOpenGuides}>
            Use a guide
          </button>
        </div>
      )}

      {message.apiError && (
        <p className="card-api-note">AI unavailable — offline phrasebook used.</p>
      )}

      <div className="card-footer">
        <div className="card-footer-left">
          {canSavePhrase && (
            <button
              type="button"
              className={`saved-phrase-toggle ${isSaved ? 'is-saved' : ''}`}
              aria-label={isSaved ? savedUi.savedPhrase : savedUi.savePhrase}
              aria-pressed={isSaved}
              onClick={onToggleSavedPhrase}
              title={isSaved ? savedUi.savedPhrase : savedUi.savePhrase}
            >
              <Star size={15} fill={isSaved ? 'currentColor' : 'none'} />
              <span>{isSaved ? savedUi.savedPhrase : savedUi.savePhrase}</span>
            </button>
          )}
          <m.button
            type="button"
            className={`replay-btn ${speaking ? 'is-speaking' : ''}`}
            aria-label="Replay Audio"
            onClick={onReplay}
            whileTap={{ scale: 0.96 }}
            transition={SPRING_TACTILE}
          >
            {speaking ? <AudioLines size={15} /> : <Volume2 size={15} />}
            <span>{speaking ? ui.speakingStatus : ui.replayLabel}</span>
          </m.button>

          <button
            type="button"
            className="show-card-btn"
            onClick={onShowBillboard}
            aria-label="Show large card"
            title="Full-screen high-contrast card"
          >
            <Maximize2 size={14} />
            <span>{ui.showCardLabel}</span>
          </button>
        </div>

        <div className="feedback-group" role="group" aria-label="Was this translation understood?">
          <m.button
            type="button"
            className={`feedback-btn up ${message.feedback === 'up' ? 'is-chosen' : ''}`}
            aria-pressed={message.feedback === 'up'}
            aria-label="Understood — thumbs up"
            onClick={() => onFeedback('up')}
            whileTap={{ scale: 0.9 }}
            transition={SPRING_TACTILE}
          >
            <ThumbsUp size={15} />
            <span>{ui.gotIt}</span>
          </m.button>
          <m.button
            type="button"
            className={`feedback-btn down ${message.feedback === 'down' ? 'is-chosen' : ''}`}
            aria-pressed={message.feedback === 'down'}
            aria-label="Not clear — thumbs down"
            onClick={() => onFeedback('down')}
            whileTap={{ scale: 0.9 }}
            transition={SPRING_TACTILE}
          >
            <ThumbsDown size={15} />
            <span>{ui.notClear}</span>
          </m.button>
        </div>
      </div>

      {replies.length > 0 && (
        <div className="quick-replies-row" aria-label={`Quick replies from ${replyLang.name}`}>
          <span className="quick-replies-label">
            <Reply size={12} aria-hidden="true" />
            Reply ({replyLang.native})
          </span>
          <div className="quick-replies-list">
            {replies.map((option) => {
              const nativeLabel = getLocalizedReplyLabel(option.scenarioId, replyLang.code)
              return (
                <button
                  key={option.scenarioId}
                  type="button"
                  className={`quick-reply-chip is-${replySide}`}
                  onClick={() => onQuickReply(option.scenarioId, replySide)}
                >
                  {nativeLabel ? (
                    <>
                      <span className="quick-reply-native" lang={replyLang.code}>
                        {nativeLabel}
                      </span>
                      <small className="quick-reply-cue">{option.shortLabel}</small>
                    </>
                  ) : (
                    option.shortLabel
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </m.article>
  )
}
