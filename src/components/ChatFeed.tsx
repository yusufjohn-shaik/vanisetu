import { useEffect, useRef } from 'react'
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  ChevronRight,
  MessageSquare,
  Play,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TriangleAlert,
  Volume2,
} from 'lucide-react'
import { LANGUAGES } from '../data/languages'
import { GuideIconView } from './Icon'
import type { ChatMessage } from '../lib/chat'
import type { Side } from '../data/languages'

interface ChatFeedProps {
  messages: ChatMessage[]
  interim: { side: Side; text: string } | null
  processingSide: Side | null
  speakingId: string | null
  demoLabel: string | null
  demoTurn: { current: number; total: number } | null
  onReplay: (message: ChatMessage) => void
  onStopSpeech: () => void
  onFeedback: (id: string, value: 'up' | 'down') => void
  onClear: () => void
  onOpenGuides: () => void
  onOpenSimulate: () => void
  onStopDemo: () => void
}

const timeLabel = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export function ChatFeed({
  messages,
  interim,
  processingSide,
  speakingId,
  demoLabel,
  demoTurn,
  onReplay,
  onStopSpeech,
  onFeedback,
  onClear,
  onOpenGuides,
  onOpenSimulate,
  onStopDemo,
}: ChatFeedProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: messages.length > 1 ? 'smooth' : 'auto' })
  }, [messages.length, interim, processingSide])

  const speakingMessage = messages.find((message) => message.id === speakingId)

  return (
    <section className="chat-shell" aria-label="Live translated conversation">
      <div className="chat-topbar">
        <div className="chat-heading">
          <span className="chat-heading-icon">
            <MessageSquare size={15} strokeWidth={2.4} />
          </span>
          <div>
            <span className="chat-kicker">LIVE CONVERSATION</span>
            <span className="chat-title">
              {demoLabel
                ? `Sample · ${demoTurn?.current ?? 1}/${demoTurn?.total ?? 6}`
                : messages.length
                  ? `${messages.length} ${messages.length === 1 ? 'message' : 'messages'}`
                  : 'Nothing said yet'}
            </span>
          </div>
        </div>

        <div className="chat-actions">
          {speakingMessage && (
            <button type="button" className="chat-audio-chip is-speaking" onClick={onStopSpeech}>
              <AudioLines size={14} className="pulse-icon" />
              <span>Speaking</span>
              <Square size={11} fill="currentColor" />
            </button>
          )}
          {demoLabel && (
            <button type="button" className="chat-audio-chip is-demo" onClick={onStopDemo}>
              <Square size={11} fill="currentColor" />
              <span>Stop demo</span>
            </button>
          )}
          {messages.length > 0 && !demoLabel && (
            <button type="button" className="icon-btn subtle" aria-label="Clear conversation" onClick={onClear}>
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="chat-scroll" ref={scrollerRef}>
        {messages.length === 0 && !interim && !processingSide && (
          <div className="chat-empty">
            <div className="empty-orbit" aria-hidden="true">
              <span className="empty-orbit-ring ring-a" />
              <span className="empty-orbit-ring ring-b" />
              <span className="empty-orbit-core">
                <AudioLines size={30} strokeWidth={2.2} />
              </span>
            </div>
            <div className="empty-copy">
              <h3>No reading. No typing.</h3>
              <p>Hold the big button and speak. The phone translates and speaks for you.</p>
            </div>
            <div className="empty-actions">
              <button type="button" className="mini-action" onClick={onOpenSimulate}>
                <Play size={14} fill="currentColor" />
                Try a sample
              </button>
              <button type="button" className="mini-action" onClick={onOpenGuides}>
                <BookOpen size={15} />
                Picture guides
              </button>
            </div>
          </div>
        )}

        {messages.map((message) => (
          <ChatCard
            key={message.id}
            message={message}
            speaking={message.id === speakingId}
            onReplay={() => onReplay(message)}
            onFeedback={(value) => onFeedback(message.id, value)}
            onOpenGuides={onOpenGuides}
          />
        ))}

        {interim && (
          <div className={`live-bubble bubble-${interim.side}`}>
            <div className="live-bubble-head">
              <span className="live-dot" />
              <span>{interim.side === 'labour' ? 'Worker' : 'Local'} is speaking</span>
              <span className="live-wave" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
            </div>
            <p>{interim.text || 'Listening…'}</p>
          </div>
        )}

        {processingSide && (
          <div className={`live-bubble bubble-${processingSide} is-processing`}>
            <div className="live-bubble-head">
              <span className="processing-spinner" aria-hidden="true" />
              <span>Making it easy to understand…</span>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function ChatCard({
  message,
  speaking,
  onReplay,
  onFeedback,
  onOpenGuides,
}: {
  message: ChatMessage
  speaking: boolean
  onReplay: () => void
  onFeedback: (value: 'up' | 'down') => void
  onOpenGuides: () => void
}) {
  const source = LANGUAGES[message.sourceLang]
  const target = LANGUAGES[message.targetLang]
  const originLabel =
    message.origin === 'sample'
      ? 'SAMPLE'
      : message.origin === 'guide'
        ? 'PICTURE GUIDE'
        : message.origin === 'text'
          ? 'TYPED TRIAL'
          : message.engine === 'ai'
            ? 'AI VOICE'
            : 'OFFLINE VOICE'

  return (
    <article className={`chat-card card-${message.side} ${speaking ? 'is-speaking' : ''}`}>
      <div className="card-rail" aria-hidden="true" />
      <div className="card-top">
        <div className="card-route">
          <span className={`route-lang route-${message.side}`}>
            {source.native} <small>{source.tag}</small>
          </span>
          <ArrowRight size={13} className="route-arrow" />
          <span className="route-lang route-target">
            {target.native} <small>{target.tag}</small>
          </span>
        </div>
        <div className="card-badges">
          <span className={`origin-badge origin-${message.origin}`}>{originLabel}</span>
          <span className="card-time">{timeLabel(message.createdAt)}</span>
        </div>
      </div>

      {message.title && message.icon && (
        <div className="matched-chip">
          <GuideIconView name={message.icon} size={13} />
          <span>{message.title}</span>
        </div>
      )}

      <div className="said-block">
        <span className="field-label">SAID</span>
        <p className="said-text" lang={source.code}>
          {message.sourceText || '—'}
        </p>
      </div>

      <div className="translation-block">
        <span className="field-label">
          MEANS IN {target.name.toUpperCase()}
          {message.confidence > 0 && message.origin === 'voice' && (
            <span className={`confidence ${message.confidence < 0.5 ? 'low' : ''}`}>
              {Math.round(message.confidence * 100)}% match
            </span>
          )}
        </span>
        <p className="translation-text" lang={target.code}>
          {message.translatedText}
        </p>
        {message.phonetic && (
          <p className="phonetic-line">
            <span className="phonetic-label">SAY IT</span> {message.phonetic}
          </p>
        )}
      </div>

      {message.noMatch && (
        <div className="card-warning">
          <TriangleAlert size={14} />
          <span>Not sure this was understood.</span>
          <button type="button" onClick={onOpenGuides}>
            Use a picture guide <ChevronRight size={13} />
          </button>
        </div>
      )}

      {message.apiError && (
        <p className="card-api-note">AI unavailable — offline meaning used.</p>
      )}

      <div className="card-footer">
        <button type="button" className={`replay-btn ${speaking ? 'is-speaking' : ''}`} onClick={onReplay}>
          {speaking ? <AudioLines size={18} className="pulse-icon" /> : <Volume2 size={18} />}
          <span>{speaking ? 'Speaking…' : 'Replay Audio'}</span>
        </button>

        <div className="feedback-group" role="group" aria-label="Was this translation understood?">
          <button
            type="button"
            className={`feedback-btn up ${message.feedback === 'up' ? 'is-chosen' : ''}`}
            aria-pressed={message.feedback === 'up'}
            aria-label="Understood — thumbs up"
            onClick={() => onFeedback('up')}
          >
            <ThumbsUp size={15} />
            <span>Got it</span>
          </button>
          <button
            type="button"
            className={`feedback-btn down ${message.feedback === 'down' ? 'is-chosen' : ''}`}
            aria-pressed={message.feedback === 'down'}
            aria-label="Not clear — thumbs down"
            onClick={() => onFeedback('down')}
          >
            <ThumbsDown size={15} />
            <span>Not clear</span>
          </button>
        </div>
      </div>
    </article>
  )
}
