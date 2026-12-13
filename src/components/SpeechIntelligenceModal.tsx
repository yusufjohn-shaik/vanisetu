import { useEffect, useRef } from 'react'
import { Activity, Mic, ShieldCheck, Volume2, Wifi, WifiOff, X } from 'lucide-react'
import type { ChatMessage } from '../lib/chat'
import { LANGUAGES } from '../data/languages'
import { BottomSheet } from './BottomSheet'

interface SpeechIntelligenceModalProps {
  open: boolean
  messages: ChatMessage[]
  offline: boolean
  onlineAiAvailable: boolean
  wisprAvailable: boolean
  micCaptureState: 'not-checked' | 'checking' | 'available' | 'unavailable' | 'device-controlled'
  audioActivity: 'not-listening' | 'monitoring' | 'audio-detected' | 'quiet'
  onClose: () => void
}

export function SpeechIntelligenceModal({
  open,
  messages,
  offline,
  onlineAiAvailable,
  wisprAvailable,
  micCaptureState,
  audioActivity,
  onClose,
}: SpeechIntelligenceModalProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => closeRef.current?.focus(), 120)
    return () => window.clearTimeout(timer)
  }, [open])

  const latest = [...messages].reverse().find((message) => message.speechPipeline)
  const pipeline = latest?.speechPipeline
  const mode = offline
    ? 'Offline Guided'
    : wisprAvailable || onlineAiAvailable
      ? 'Online AI'
      : 'Device Mode'
  const micLabel =
    micCaptureState === 'device-controlled'
      ? 'Device recognizer controls mic'
      : micCaptureState === 'available'
        ? 'Mic available'
        : micCaptureState === 'checking'
          ? 'Checking mic'
          : micCaptureState === 'unavailable'
            ? 'Mic unavailable'
            : 'Not checked'
  const activityLabel =
    audioActivity === 'audio-detected'
      ? 'Voice/activity detected'
      : audioActivity === 'quiet'
        ? 'Quiet / no clear activity'
        : audioActivity === 'monitoring'
          ? 'Monitoring locally'
          : 'Not listening'

  return (
    <BottomSheet
      open={open}
      panelClassName="speech-intelligence-panel"
      ariaLabelledBy="speech-intelligence-title"
      onClose={onClose}
      header={
        <header className="sheet-head">
          <div className="sheet-title-wrap">
            <span className="sheet-title-icon meeting-agent-icon"><Activity size={20} /></span>
            <div>
              <h2 id="speech-intelligence-title">Speech Intelligence</h2>
              <p>Live pipeline inspector · {pipeline?.recognitionSource === 'wispr' ? 'Wispr live' : 'Latest turn'}</p>
            </div>
          </div>
          <button ref={closeRef} type="button" className="icon-btn close-btn" onClick={onClose} aria-label="Close speech intelligence">
            <X size={20} />
          </button>
        </header>
      }
    >
      <div className="speech-inspector-scroll">
        <section className="speech-mode-card" aria-label="Reliability mode">
          <div className="speech-mode-head">
            {offline ? <WifiOff size={18} /> : <Wifi size={18} />}
            <strong>{mode}</strong>
            <span>{offline ? 'Offline readiness on' : 'Network available'}</span>
          </div>
          <p>
            {offline
              ? 'Offline Guided uses built-in scenarios and phrase matching. It is not unrestricted offline speech translation.'
              : mode === 'Online AI'
                ? 'Wispr/AI cloud processing may be active during a live turn.'
                : 'Device speech recognition and available local processing are being used.'}
          </p>
        </section>

        <div className="speech-status-grid">
          <div><Mic size={15} /><strong>{micLabel}</strong><span>{activityLabel}</span></div>
          <div><ShieldCheck size={15} /><strong>{pipeline?.cloudAudioSent ? 'Cloud audio active' : 'No cloud audio sent'}</strong><span>Transcript stored locally: {pipeline?.transcriptStoredLocally ? 'yes' : 'not yet confirmed'}</span></div>
          <div><Volume2 size={15} /><strong>{pipeline?.translationTextSentToCloud ? 'Text sent to AI cloud' : 'No AI text upload'}</strong><span>Local conversation storage remains on this device</span></div>
        </div>

        {pipeline ? (
          <dl className="speech-inspector-list">
            <div><dt>Original speech</dt><dd>{pipeline.originalSpeech || '—'}</dd></div>
            <div><dt>Wispr transcript</dt><dd>{pipeline.wisprTranscript ?? (pipeline.wisprStatus === 'scripted' ? 'Scripted demo — no live API result' : 'Not used / unavailable')}</dd></div>
            <div><dt>Language detection</dt><dd>{pipeline.detectedLanguage ? `${pipeline.detectedLanguage} (provider)` : `${LANGUAGES[pipeline.inputLanguage].name} (selected)`}</dd></div>
            <div><dt>Domain terms</dt><dd>{pipeline.detectedTerms.length ? pipeline.detectedTerms.join(', ') : 'None detected'}</dd></div>
            <div><dt>Final translation</dt><dd>{pipeline.translatedText || '—'}</dd></div>
            <div><dt>Processing time</dt><dd>{pipeline.durationMs !== undefined ? `${pipeline.durationMs} ms` : 'Unavailable'}</dd></div>
            <div><dt>Recognition status</dt><dd>{pipeline.wisprStatus === 'live' ? 'Wispr · Live' : pipeline.wisprStatus === 'failed' ? `Wispr · Failed${pipeline.wisprError ? ` — ${pipeline.wisprError}` : ''}` : pipeline.recognitionSource === 'device' ? 'Device recognition' : pipeline.recognitionSource === 'whisper' ? 'Whisper backup' : 'Scripted/demo'}</dd></div>
            <div><dt>Clarity confidence</dt><dd>{pipeline.clarity === 'not-provided' ? 'Not reported by provider' : pipeline.recognitionConfidence !== undefined ? `${Math.round(pipeline.recognitionConfidence * 100)}% · ${pipeline.clarity === 'measured-low' ? 'low / repeat advised' : 'clear'}` : pipeline.clarity}</dd></div>
          </dl>
        ) : (
          <div className="speech-inspector-empty">
            <strong>No live turn yet</strong>
            <p>Hold Talk, or run a clearly scripted demo. Scripted previews will never be shown as live Wispr evidence.</p>
          </div>
        )}

        {pipeline?.safetyRepeatRequired && (
          <div className="speech-safety-guard" role="alert">
            Clarity guard: repeat the safety instruction before relying on this result. The app did not auto-speak it.
          </div>
        )}
      </div>
    </BottomSheet>
  )
}
