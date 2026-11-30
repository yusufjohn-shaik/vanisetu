import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  AudioLines,
  Check,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Type,
  Volume2,
  X,
} from 'lucide-react'
import { LANGUAGES, VOICE_TEST_PHRASES, type LangCode } from '../data/languages'
import { GUIDE_SCENARIOS, SCENARIOS } from '../data/scenarios'
import { isNativeApp } from '../lib/platform'
import { tts } from '../lib/tts'
import type { ApiSettings } from '../lib/translate'

interface SettingsDrawerProps {
  open: boolean
  settings: ApiSettings
  workerLang: LangCode
  localLang: LangCode
  onClose: () => void
  onSave: (settings: ApiSettings) => void
  onTextTrial: (text: string) => void
  onClearChat: () => void
}

const DEFAULT_BASE_URL = 'https://api.openai.com/v1'

export function SettingsDrawer({
  open,
  settings,
  workerLang,
  localLang,
  onClose,
  onSave,
  onTextTrial,
  onClearChat,
}: SettingsDrawerProps) {
  const [draft, setDraft] = useState<ApiSettings>(settings)
  const [showLlm, setShowLlm] = useState(false)
  const [showSpeech, setShowSpeech] = useState(false)
  const [showWispr, setShowWispr] = useState(false)
  const nativeApp = isNativeApp()
  const [testingLang, setTestingLang] = useState<LangCode | null>(null)
  const [voiceMessage, setVoiceMessage] = useState('')
  const [trialText, setTrialText] = useState('')
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) {
      tts.stop()
      setTestingLang(null)
      return
    }
    setDraft(settings)
    setVoiceMessage('')
    const timer = window.setTimeout(() => closeRef.current?.focus(), 80)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    }
    // Re-initialise the draft only when the drawer opens, never while typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null

  const update = (patch: Partial<ApiSettings>) => setDraft((current) => ({ ...current, ...patch }))

  const save = (event: FormEvent) => {
    event.preventDefault()
    const clean: ApiSettings = {
      apiKey: draft.apiKey.trim(),
      baseUrl: draft.baseUrl.trim() || DEFAULT_BASE_URL,
      model: draft.model.trim() || 'gpt-4o-mini',
      speechKey: draft.speechKey.trim(),
      wisprKey: draft.wisprKey.trim(),
    }
    tts.stop()
    onSave(clean)
  }

  const testVoice = async (lang: LangCode) => {
    tts.stop()
    setVoiceMessage('')
    setTestingLang(lang)
    const ok = await tts.speak(VOICE_TEST_PHRASES[lang], lang, {
      onEnd: () => setTestingLang(null),
    })
    if (!ok) {
      setTestingLang(null)
      setVoiceMessage('Speech synthesis is not available in this browser. Try Chrome on Android or desktop.')
    }
  }

  const submitTrial = () => {
    if (!trialText.trim()) return
    onTextTrial(trialText.trim())
    setTrialText('')
  }

  const worker = LANGUAGES[workerLang]
  const local = LANGUAGES[localLang]

  return (
    <div className="overlay sheet-overlay drawer-overlay" onMouseDown={onClose}>
      <section
        className="sheet-panel settings-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="sheet-grabber" aria-hidden="true" />
        <header className="sheet-head">
          <div className="sheet-title-wrap">
            <span className="sheet-title-icon settings-icon">
              <Settings size={21} />
            </span>
            <div>
              <h2 id="settings-title">Settings</h2>
              <p>Optional AI keys · voice check · assessor text trial</p>
            </div>
          </div>
          <button ref={closeRef} type="button" className="icon-btn close-btn" onClick={onClose} aria-label="Close settings">
            <X size={22} />
          </button>
        </header>

        <form className="settings-scroll" onSubmit={save}>
          <div className="settings-callout">
            <ShieldCheck size={20} />
            <div>
              <strong>No key needed to use VaniSetu.</strong>
              <p>
                {SCENARIOS.length} on-site, health, pay and ration scenarios, {GUIDE_SCENARIOS.length} picture guides
                and two sample conversations work offline. Speech uses the phone’s own engine unless you add a Wispr
                Flow key for cloud accuracy.
              </p>
            </div>
          </div>

          <section className="settings-section">
            <div className="settings-section-head">
              <span className="settings-number">1</span>
              <div>
                <h3>AI translator <small>optional</small></h3>
                <p>Improves free-form dialect translation and keeps local speech patterns.</p>
              </div>
              <span className={`key-state ${draft.apiKey ? 'on' : ''}`}>{draft.apiKey ? 'KEY SAVED' : 'OFFLINE'}</span>
            </div>

            <label className="field">
              <span className="field-label-text">
                <KeyRound size={14} /> LLM API key
              </span>
              <div className="input-wrap">
                <input
                  type={showLlm ? 'text' : 'password'}
                  value={draft.apiKey}
                  onChange={(event) => update({ apiKey: event.target.value })}
                  placeholder="sk-… (optional)"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="input-eye"
                  onClick={() => setShowLlm((value) => !value)}
                  aria-label={showLlm ? 'Hide LLM key' : 'Show LLM key'}
                >
                  {showLlm ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <small>Stored only in this browser. Sent only to the API address below.</small>
            </label>

            <div className="field-grid">
              <label className="field">
                <span className="field-label-text">API address</span>
                <input
                  type="url"
                  value={draft.baseUrl}
                  onChange={(event) => update({ baseUrl: event.target.value })}
                  placeholder={DEFAULT_BASE_URL}
                  autoComplete="off"
                  spellCheck={false}
                  inputMode="url"
                />
              </label>
              <label className="field">
                <span className="field-label-text">Model</span>
                <input
                  type="text"
                  value={draft.model}
                  onChange={(event) => update({ model: event.target.value })}
                  placeholder="gpt-4o-mini"
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
            </div>
          </section>

          <section className="settings-section">
            <div className="settings-section-head">
              <span className="settings-number">2</span>
              <div>
                <h3>Wispr Flow speech <small>recommended</small></h3>
                <p>Cloud dictation in 100+ languages. Leave empty to use the phone’s own speech engine.</p>
              </div>
              <span className={`key-state ${draft.wisprKey ? 'on' : ''}`}>{draft.wisprKey ? 'WISPR ON' : 'DEVICE'}</span>
            </div>

            <div className="wispr-banner">
              <span className="wispr-mark">
                <Cloud size={18} />
              </span>
              <div>
                <strong>Best accuracy in a noisy site.</strong>
                <span>Audio is sent to Wispr Flow only when this key is saved. The transcript still goes through VaniSetu’s offline phrasebook.</span>
              </div>
            </div>

            <label className="field">
              <span className="field-label-text">
                <KeyRound size={14} /> Wispr Flow API key
              </span>
              <div className="input-wrap">
                <input
                  type={showWispr ? 'text' : 'password'}
                  value={draft.wisprKey}
                  onChange={(event) => update({ wisprKey: event.target.value })}
                  placeholder="Wispr API key (optional)"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="input-eye"
                  onClick={() => setShowWispr((value) => !value)}
                  aria-label={showWispr ? 'Hide Wispr key' : 'Show Wispr key'}
                >
                  {showWispr ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <small>
                Stored only on this device. For production, issue short-lived tokens from a backend instead of shipping
                a long-lived key.
              </small>
            </label>
          </section>

          <section className="settings-section">
            <div className="settings-section-head">
              <span className="settings-number">3</span>
              <div>
                <h3>Whisper fallback <small>advanced</small></h3>
                <p>A second cloud path if Wispr Flow is unavailable, or the primary cloud path when no Wispr key is set.</p>
              </div>
              <span className={`key-state ${draft.speechKey ? 'on' : ''}`}>{draft.speechKey ? 'FALLBACK ON' : 'OFF'}</span>
            </div>

            <label className="field">
              <span className="field-label-text">
                <KeyRound size={14} /> Speech-to-text API key
              </span>
              <div className="input-wrap">
                <input
                  type={showSpeech ? 'text' : 'password'}
                  value={draft.speechKey}
                  onChange={(event) => update({ speechKey: event.target.value })}
                  placeholder="Optional Whisper key"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="input-eye"
                  onClick={() => setShowSpeech((value) => !value)}
                  aria-label={showSpeech ? 'Hide speech key' : 'Show speech key'}
                >
                  {showSpeech ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <small>Uses the API address in section 1. Device speech remains the fallback when this is empty.</small>
            </label>
          </section>

          <section className="settings-section">
            <div className="settings-section-head">
              <span className="settings-number">4</span>
              <div>
                <h3>Voice check</h3>
                <p>Hear the Indian voice your device will use for each side.</p>
              </div>
              <button
                type="button"
                className="tiny-refresh"
                onClick={() => {
                  if (nativeApp) {
                    setVoiceMessage('Android voices are managed in Settings → Text-to-speech output.')
                  } else {
                    window.speechSynthesis?.getVoices()
                  }
                }}
                title="Refresh voices"
              >
                <RefreshCw size={14} /> Refresh
              </button>
            </div>

            {[{ lang: workerLang, role: 'Worker side' }, { lang: localLang, role: 'Local side' }].map(({ lang, role }) => {
              const language = LANGUAGES[lang]
              return (
                <div className="voice-row" key={lang}>
                  <span className="voice-script" aria-hidden="true">{language.scriptChar}</span>
                  <div className="voice-copy">
                    <span className="voice-name">{role} · {language.native} <small>{language.name}</small></span>
                    <span className="voice-engine">{tts.getVoiceLabel(lang)}</span>
                    {language.speechNote && <span className="voice-note">{language.speechNote}</span>}
                  </div>
                  <button
                    type="button"
                    className={`voice-test-btn ${testingLang === lang ? 'is-playing' : ''}`}
                    onClick={() => testVoice(lang)}
                  >
                    {testingLang === lang ? <AudioLines size={16} className="pulse-icon" /> : <Volume2 size={16} />}
                    {testingLang === lang ? 'Playing' : 'Test'}
                  </button>
                </div>
              )
            })}
            {voiceMessage && <p className="voice-message">{voiceMessage}</p>}
            <p className="voice-tip">
              {nativeApp
                ? 'VaniSetu uses the Android system voice. If a language sounds wrong, install its voice in Settings → Text-to-speech output. Bhojpuri uses Hindi.'
                : 'Bhojpuri is spoken with a Hindi voice. For the best Indian voices, use Chrome on Android or desktop.'}
            </p>
          </section>

          <section className="settings-section">
            <div className="settings-section-head">
              <span className="settings-number">5</span>
              <div>
                <h3>Assessor text trial</h3>
                <p>No microphone? Type a line and test the same translator.</p>
              </div>
              <span className="trial-pair">{worker.tag} → {local.tag}</span>
            </div>
            <div className="trial-row">
              <div className="input-wrap">
                <Type size={16} className="trial-type-icon" />
                <input
                  type="text"
                  value={trialText}
                  onChange={(event) => setTrialText(event.target.value)}
                  placeholder={`Type what the worker says in ${worker.name} or English…`}
                  aria-label="Text trial input"
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return
                    event.preventDefault()
                    submitTrial()
                  }}
                />
              </div>
              <button type="button" className="trial-go" onClick={submitTrial} disabled={!trialText.trim()}>
                <Sparkles size={16} /> Try
              </button>
            </div>
          </section>

          <div className="settings-footer-note">
            <LockKeyhole size={15} />
            <p>
              Keys stay in localStorage on this device. Audio leaves the phone only when a Wispr Flow or Whisper key is
              saved and you hold the talk button. The picture guides and offline phrasebook never upload anything.
            </p>
          </div>

          <div className="settings-actions">
            <button type="submit" className="save-btn">
              <Check size={18} /> Save settings
            </button>
            <button
              type="button"
              className="ghost-btn"
              onClick={() => {
                setDraft((current) => ({ ...current, apiKey: '', speechKey: '', wisprKey: '' }))
                setVoiceMessage('Keys cleared. Press Save settings to confirm.')
              }}
            >
              Clear keys
            </button>
            <button
              type="button"
              className="ghost-btn danger"
              onClick={() => {
                onClearChat()
                setVoiceMessage('Conversation cleared.')
              }}
            >
              Clear chat
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
