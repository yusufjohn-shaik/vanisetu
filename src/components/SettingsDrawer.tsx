import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  AudioLines,
  Check,
  Cloud,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LockKeyhole,
  Moon,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Type,
  Volume2,
  X,
} from 'lucide-react'
import { LANGUAGES, SIDE_LABEL, VOICE_TEST_PHRASES, type LangCode } from '../data/languages'
import { GUIDE_SCENARIOS, SCENARIOS } from '../data/scenarios'
import { isNativeApp } from '../lib/platform'
import { tts } from '../lib/tts'
import { SITE_DICTIONARY } from '../lib/wispr'
import { checkLlmKey, checkSpeechKey, checkWisprKey, type KeyKind } from '../lib/keycheck'
import type { ApiSettings } from '../lib/translate'
import type { ThemeMode } from '../lib/storage'
import type { ServerCapabilities } from '../lib/proxy'
import { BottomSheet } from './BottomSheet'
import { hapticTap } from '../lib/haptics'

interface SettingsDrawerProps {
  open: boolean
  settings: ApiSettings
  serverCaps?: ServerCapabilities
  theme: ThemeMode
  workerLang: LangCode
  localLang: LangCode
  uiLang: LangCode
  onClose: () => void
  onSave: (settings: ApiSettings) => void
  onThemeChange: (theme: ThemeMode) => void
  onOpenUiLang: () => void
  onTextTrial: (text: string) => void
  onClearChat: () => void
}

const DEFAULT_BASE_URL = 'https://api.openai.com/v1'

const AI_PRESETS = [
  { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  {
    label: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-3.5-flash-lite',
  },
  { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  { label: 'Sarvam', baseUrl: 'https://api.sarvam.ai/v1', model: 'sarvam-m' },
] as const

type KeyStatusState = 'missing' | 'idle' | 'checking' | 'ok' | 'bad' | 'warn' | 'proxy'

interface KeyStatus {
  state: KeyStatusState
  detail?: string
  fingerprint?: string
}

const KEY_STATUS_TEXT: Record<KeyStatusState, string> = {
  missing: 'No key',
  idle: 'Test key',
  checking: 'Checking…',
  ok: 'Working',
  bad: 'Invalid key',
  warn: "Can't verify",
  proxy: 'Server proxy',
}

function KeyIndicator({
  label,
  okLabel = 'Working',
  status,
  onTest,
}: {
  label: string
  okLabel?: string
  status: KeyStatus
  onTest: () => void
}) {
  const text = status.state === 'ok' ? okLabel : KEY_STATUS_TEXT[status.state]
  const action =
    status.state === 'idle'
      ? 'Click to test.'
      : status.state === 'missing'
        ? 'Paste a key above to test.'
        : status.state === 'checking' || status.state === 'proxy'
          ? ''
          : 'Click to test again.'
  const title = [text, status.detail, action].filter(Boolean).join(' · ')
  const ariaDetail =
    status.state === 'proxy' || status.state === 'missing'
      ? (status.detail ?? action)
      : 'Activate to test.'

  return (
    <button
      type="button"
      className={`key-indicator is-${status.state}`}
      onClick={onTest}
      disabled={status.state === 'checking' || status.state === 'proxy' || status.state === 'missing'}
      title={title}
      aria-label={`${label} key status: ${text}. ${ariaDetail}`}
      aria-live="polite"
    >
      <span className="key-dot" aria-hidden="true" />
      <span>{text}</span>
    </button>
  )
}

export function SettingsDrawer({
  open,
  settings,
  serverCaps = { available: false, wispr: false, ai: false, whisper: false, tts: false },
  theme,
  workerLang,
  localLang,
  uiLang,
  onClose,
  onSave,
  onThemeChange,
  onOpenUiLang,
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
  const [keyChecks, setKeyChecks] = useState<Record<KeyKind, KeyStatus>>({
    llm: { state: 'idle' },
    speech: { state: 'idle' },
    wispr: { state: 'idle' },
  })
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const draftRef = useRef(draft)
  const checkSeq = useRef<Record<KeyKind, number>>({ llm: 0, speech: 0, wispr: 0 })
  const checkTimers = useRef<Partial<Record<KeyKind, number>>>({})

  const clearCheckTimer = (kind: KeyKind) => {
    const timer = checkTimers.current[kind]
    if (timer === undefined) return
    window.clearTimeout(timer)
    delete checkTimers.current[kind]
  }

  const invalidateCheck = (kind: KeyKind) => {
    clearCheckTimer(kind)
    checkSeq.current[kind] += 1
  }

  const cancelAllChecks = () => {
    const kinds: KeyKind[] = ['llm', 'speech', 'wispr']
    kinds.forEach(invalidateCheck)
    setKeyChecks((current) => {
      let changed = false
      const next = { ...current }
      for (const kind of kinds) {
        if (next[kind].state !== 'checking') continue
        next[kind] = { state: 'idle' }
        changed = true
      }
      return changed ? next : current
    })
  }

  const fingerprintFor = (kind: KeyKind, value: ApiSettings): string => {
    if (kind === 'wispr') return value.wisprKey.trim()
    if (kind === 'llm') {
      return [value.apiKey.trim(), value.baseUrl.trim(), value.model.trim()].join('|')
    }
    return [value.speechKey.trim(), value.baseUrl.trim()].join('|')
  }

  const keyValue = (kind: KeyKind, value: ApiSettings): string => {
    if (kind === 'wispr') return value.wisprKey
    if (kind === 'llm') return value.apiKey
    return value.speechKey
  }

  const runCheck = async (kind: KeyKind) => {
    const snapshot = { ...draftRef.current }
    if (!keyValue(kind, snapshot).trim()) return
    clearCheckTimer(kind)
    const seq = ++checkSeq.current[kind]
    const fingerprint = fingerprintFor(kind, snapshot)
    setKeyChecks((current) => ({ ...current, [kind]: { state: 'checking', fingerprint } }))
    let result
    try {
      result =
        kind === 'wispr'
          ? await checkWisprKey(snapshot)
          : kind === 'llm'
            ? await checkLlmKey(snapshot)
            : await checkSpeechKey(snapshot)
    } catch {
      result = { state: 'warn' as const, detail: 'The key check failed unexpectedly.' }
    }
    if (checkSeq.current[kind] !== seq) return
    setKeyChecks((current) => ({ ...current, [kind]: { ...result, fingerprint } }))
  }

  const scheduleCheck = (kind: KeyKind) => {
    clearCheckTimer(kind)
    // A result for an older value must never overwrite this one.
    checkSeq.current[kind] += 1
    if (!keyValue(kind, draftRef.current).trim()) return
    checkTimers.current[kind] = window.setTimeout(() => {
      delete checkTimers.current[kind]
      void runCheck(kind)
    }, 450)
  }

  const statusFor = (kind: KeyKind): KeyStatus => {
    if (keyValue(kind, draft).trim()) {
      const status = keyChecks[kind]
      return status.fingerprint === fingerprintFor(kind, draft) ? status : { state: 'idle' }
    }
    if (kind === 'wispr' && serverCaps.wispr) {
      return { state: 'proxy', detail: 'The server holds the Wispr key.' }
    }
    if (kind === 'llm' && serverCaps.ai) {
      return { state: 'proxy', detail: 'The server holds the LLM key.' }
    }
    if (kind === 'speech' && serverCaps.whisper) {
      return { state: 'proxy', detail: 'The server holds the speech key.' }
    }
    return { state: 'missing' }
  }

  useEffect(() => {
    if (!open) {
      tts.stop()
      setTestingLang(null)
      cancelAllChecks()
      return
    }
    setDraft(settings)
    draftRef.current = settings
    setVoiceMessage('')
    const timer = window.setTimeout(() => closeRef.current?.focus(), 120)
    return () => window.clearTimeout(timer)
    // Re-initialise the draft only when the drawer opens, never while typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  const markEdited = (kind: KeyKind) => {
    invalidateCheck(kind)
    setKeyChecks((current) =>
      current[kind].state === 'idle' ? current : { ...current, [kind]: { state: 'idle' } },
    )
  }

  const update = (patch: Partial<ApiSettings>) => {
    const next = { ...draftRef.current, ...patch }
    draftRef.current = next
    setDraft(next)
    if ('wisprKey' in patch) markEdited('wispr')
    if ('apiKey' in patch) markEdited('llm')
    if ('speechKey' in patch) markEdited('speech')
    if ('baseUrl' in patch) {
      markEdited('llm')
      markEdited('speech')
    }
    if ('model' in patch) markEdited('llm')
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    cancelAllChecks()
    const clean: ApiSettings = {
      apiKey: draft.apiKey.trim(),
      baseUrl: draft.baseUrl.trim() || DEFAULT_BASE_URL,
      model: draft.model.trim() || 'gpt-4o-mini',
      speechKey: draft.speechKey.trim(),
      wisprKey: draft.wisprKey.trim(),
    }
    tts.stop()
    void hapticTap('light')
    onSave(clean)
  }

  const close = () => {
    cancelAllChecks()
    onClose()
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
      setVoiceMessage('Speech synthesis is unavailable in this browser. Try Chrome on Android or desktop.')
    }
  }

  const submitTrial = () => {
    if (!trialText.trim()) return
    onTextTrial(trialText.trim())
    setTrialText('')
  }

  const worker = LANGUAGES[workerLang]
  const local = LANGUAGES[localLang]
  const wisprStatus = statusFor('wispr')
  const llmStatus = statusFor('llm')
  const speechStatus = statusFor('speech')
  const keyPill = (status: KeyStatus | null, configuredLabel: string) => {
    if (status?.state === 'bad') return { label: 'Check key', className: 'bad' }
    if (status?.state === 'checking') return { label: 'Checking…', className: 'warn' }
    if (status?.state === 'warn') return { label: 'Check key', className: 'warn' }
    return { label: configuredLabel, className: 'on' }
  }
  const wisprPill = keyPill(wisprStatus, 'Wispr on')
  const llmPill = keyPill(llmStatus, 'Key saved')
  const speechPill = keyPill(speechStatus, 'Fallback on')

  return (
    <BottomSheet
      open={open}
      panelClassName="settings-panel"
      overlayClassName="drawer-overlay"
      ariaLabelledBy="settings-title"
      onClose={close}
      header={
        <header className="sheet-head">
          <div className="sheet-title-wrap">
            <span className="sheet-title-icon settings-icon">
              <Settings size={20} />
            </span>
            <div>
              <h2 id="settings-title">Settings</h2>
              <p>Appearance, Wispr Flow key, AI translation, voice check</p>
            </div>
          </div>
          <button ref={closeRef} type="button" className="icon-btn close-btn" onClick={close} aria-label="Close settings">
            <X size={20} />
          </button>
        </header>
      }
    >
      <form className="settings-scroll" onSubmit={save}>
        <div className="settings-callout">
          <ShieldCheck size={19} />
          <div>
            <strong>Works offline without any API key</strong>
            <p>
              {SCENARIOS.length} real-world scenarios, {GUIDE_SCENARIOS.length} picture guides, and both sample
              conversations run locally. Add a Wispr Flow key below for high-accuracy noisy-site dictation.
            </p>
          </div>
        </div>

        <section className="settings-section">
          <div className="settings-section-head">
            <span className="settings-number">1</span>
            <div>
              <h3>Appearance</h3>
              <p>Daylight for bright outdoor sites, Obsidian for low-light rooms.</p>
            </div>
          </div>
          <div className="theme-segment" role="group" aria-label="Theme">
            <button
              type="button"
              className={`theme-option ${theme === 'light' ? 'is-active' : ''}`}
              aria-pressed={theme === 'light'}
              onClick={() => {
                void hapticTap('light')
                onThemeChange('light')
              }}
            >
              <Sun size={16} />
              Daylight
            </button>
            <button
              type="button"
              className={`theme-option ${theme === 'dark' ? 'is-active' : ''}`}
              aria-pressed={theme === 'dark'}
              onClick={() => {
                void hapticTap('light')
                onThemeChange('dark')
              }}
            >
              <Moon size={16} />
              Obsidian
            </button>
          </div>

          <button
            type="button"
            className="settings-ui-lang-btn"
            onClick={() => {
              void hapticTap('light')
              onClose()
              onOpenUiLang()
            }}
          >
            <Globe size={15} />
            <span>App display language</span>
            <strong>{LANGUAGES[uiLang].native}</strong>
          </button>
        </section>

        <section className="settings-section">
          <div className="settings-section-head">
            <span className="settings-number">2</span>
            <div>
              <h3>
                Wispr Flow speech <small>recommended</small>
              </h3>
              <p>Cloud dictation in 100+ languages. Leave empty to use device speech.</p>
            </div>
            <span
              className={`key-state ${
                draft.wisprKey ? wisprPill.className : serverCaps.wispr ? 'on' : ''
              }`}
            >
              {draft.wisprKey ? wisprPill.label : serverCaps.wispr ? 'Server proxy' : 'Device'}
            </span>
          </div>

          <div className="wispr-banner">
            <span className="wispr-mark">
              <Cloud size={17} />
            </span>
            <div>
              <strong>Built for noisy job sites</strong>
              <span>
                Audio is sent to Wispr Flow only when this key is saved and you hold the talk button.{' '}
                <strong className="wispr-dict-badge">{SITE_DICTIONARY.length} Bharat site terms active</strong>
              </span>
            </div>
          </div>

          <label className="field">
            <span className="field-label-text key-label">
              <KeyRound size={14} /> Wispr Flow API key
              {wisprStatus && (
                <KeyIndicator
                  label="Wispr Flow"
                  status={wisprStatus}
                  onTest={() => void runCheck('wispr')}
                />
              )}
            </span>
            <div className="input-wrap">
              <input
                type={showWispr ? 'text' : 'password'}
                value={draft.wisprKey}
                onChange={(event) => update({ wisprKey: event.target.value })}
                onBlur={() => scheduleCheck('wispr')}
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
            <small>Stored only on this device. Ship production apps with short-lived backend tokens.</small>
          </label>
        </section>

        <section className="settings-section">
          <div className="settings-section-head">
            <span className="settings-number">3</span>
            <div>
              <h3>
                AI translator <small>optional</small>
              </h3>
              <p>Improves free-form dialect translation while keeping field vocabulary.</p>
            </div>
            <span
              className={`key-state ${
                draft.apiKey ? llmPill.className : serverCaps.ai ? 'on' : ''
              }`}
            >
              {draft.apiKey ? llmPill.label : serverCaps.ai ? 'Server proxy' : 'Guided only'}
            </span>
          </div>

          <div className="ai-preset-row" role="group" aria-label="AI provider presets">
            {AI_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={`ai-preset-chip ${draft.baseUrl.includes(preset.baseUrl) ? 'is-active' : ''}`}
                onClick={() => update({ baseUrl: preset.baseUrl, model: preset.model })}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <label className="field">
            <span className="field-label-text key-label">
              <KeyRound size={14} /> LLM API key
              {llmStatus && (
                <KeyIndicator label="LLM" status={llmStatus} onTest={() => void runCheck('llm')} />
              )}
            </span>
            <div className="input-wrap">
              <input
                type={showLlm ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(event) => update({ apiKey: event.target.value })}
                onBlur={() => scheduleCheck('llm')}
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
            <small>Stored only in localStorage. Sent only to the API address below.</small>
          </label>

          <div className="field-grid">
            <label className="field">
              <span className="field-label-text">API address</span>
              <input
                type="url"
                value={draft.baseUrl}
                onChange={(event) => update({ baseUrl: event.target.value })}
                onBlur={() => {
                  scheduleCheck('llm')
                  scheduleCheck('speech')
                }}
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
                onBlur={() => scheduleCheck('llm')}
                placeholder="gpt-4o-mini"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-section-head">
            <span className="settings-number">4</span>
            <div>
              <h3>
                Whisper fallback <small>advanced</small>
              </h3>
              <p>Optional backup speech API if Wispr Flow is unavailable.</p>
            </div>
            <span className={`key-state ${draft.speechKey ? speechPill.className : ''}`}>
              {draft.speechKey ? speechPill.label : 'Off'}
            </span>
          </div>

          <label className="field">
            <span className="field-label-text key-label">
              <KeyRound size={14} /> Speech-to-text API key
              {speechStatus && (
                <KeyIndicator
                  label="Speech-to-text"
                  okLabel="Key valid"
                  status={speechStatus}
                  onTest={() => void runCheck('speech')}
                />
              )}
            </span>
            <div className="input-wrap">
              <input
                type={showSpeech ? 'text' : 'password'}
                value={draft.speechKey}
                onChange={(event) => update({ speechKey: event.target.value })}
                onBlur={() => scheduleCheck('speech')}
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
            <small>Uses the API address in section 3.</small>
          </label>
        </section>

        <section className="settings-section">
          <div className="settings-section-head">
            <span className="settings-number">5</span>
            <div>
              <h3>Voice check</h3>
              <p>Hear the Indian voice active for each side.</p>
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

          {[
            { lang: workerLang, role: `${SIDE_LABEL.labour} side` },
            { lang: localLang, role: `${SIDE_LABEL.local} side` },
          ].map(({ lang, role }) => {
            const language = LANGUAGES[lang]
            const missingVoice = !tts.hasNativeVoice(lang)
            return (
              <div className="voice-row" key={lang}>
                <span className="voice-script" aria-hidden="true">
                  {language.scriptChar}
                </span>
                <div className="voice-copy">
                  <span className="voice-name">
                    {role} · {language.native} <small>{language.name}</small>
                  </span>
                  <span className="voice-engine">{tts.getVoiceLabel(lang)}</span>
                  {language.speechNote && <span className="voice-note">{language.speechNote}</span>}
                  {missingVoice && (
                    <span className="voice-note">
                      Tip: use Show Billboard or set SARVAM_API_KEY / TTS_API_KEY for loud audio
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className={`voice-test-btn ${testingLang === lang ? 'is-playing' : ''}`}
                  onClick={() => testVoice(lang)}
                >
                  {testingLang === lang ? <AudioLines size={15} /> : <Volume2 size={15} />}
                  {testingLang === lang ? 'Playing' : 'Test'}
                </button>
              </div>
            )
          })}
          {voiceMessage && <p className="voice-message">{voiceMessage}</p>}
          <p className="voice-tip">
            {nativeApp
              ? 'Uses the Android system voice. Bhojpuri uses Hindi.'
              : 'Bhojpuri is spoken with a Hindi voice. Chrome gives the best Indian voices.'}
          </p>
        </section>

        <section className="settings-section">
          <div className="settings-section-head">
            <span className="settings-number">6</span>
            <div>
              <h3>Assessor text trial</h3>
              <p>Type a phrase to test translation without a microphone.</p>
            </div>
            <span className="trial-pair">
              {worker.tag} → {local.tag}
            </span>
          </div>
          <div className="trial-row">
            <div className="input-wrap">
              <Type size={16} className="trial-type-icon" />
              <input
                type="text"
                value={trialText}
                onChange={(event) => setTrialText(event.target.value)}
                placeholder={`Type in ${worker.name} or English…`}
                aria-label="Text trial input"
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  submitTrial()
                }}
              />
            </div>
            <button type="button" className="trial-go" onClick={submitTrial} disabled={!trialText.trim()}>
              <Sparkles size={15} /> Try
            </button>
          </div>
        </section>

        <div className="settings-footer-note">
          <LockKeyhole size={15} />
          <p>
            Keys remain in localStorage on this device. Picture guides and offline scenarios never upload audio.
          </p>
        </div>

        <div className="settings-actions">
          <button type="submit" className="save-btn">
            <Check size={17} /> Save settings
          </button>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => {
              update({ apiKey: '', speechKey: '', wisprKey: '' })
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
    </BottomSheet>
  )
}
