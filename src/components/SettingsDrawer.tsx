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
  Sun,
  Volume2,
  X,
} from 'lucide-react'
import { LANGUAGES, SIDE_LABEL, VOICE_TEST_PHRASES, type LangCode } from '../data/languages'
import { GUIDE_SCENARIOS, SCENARIOS } from '../data/scenarios'
import { isNativeApp } from '../lib/platform'
import { tts, type VoiceOption } from '../lib/tts'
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
  onClearChat: () => void
  onTestServerProviders: () => Promise<void>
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

type KeyStatusState =
  | 'missing'
  | 'idle'
  | 'checking'
  | 'ok'
  | 'bad'
  | 'warn'
  | 'proxy'
  | 'unavailable'
  | 'not-tested'

interface KeyStatus {
  state: KeyStatusState
  detail?: string
  fingerprint?: string
  server?: boolean
}

const KEY_STATUS_TEXT: Record<KeyStatusState, string> = {
  missing: 'No key',
  idle: 'Not tested',
  checking: 'Checking…',
  ok: 'Working',
  bad: 'Invalid key',
  warn: 'Not tested',
  unavailable: 'Unavailable',
  'not-tested': 'Not tested',
  proxy: 'Configured · not tested',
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
    status.server
      ? ''
      : status.state === 'idle'
      ? 'Click to test.'
      : status.state === 'missing'
        ? 'Paste a key above to test.'
        : status.state === 'checking' || status.state === 'proxy'
          ? ''
          : 'Click to test again.'
  const title = [text, status.detail, action].filter(Boolean).join(' · ')
  const ariaDetail =
    status.server || status.state === 'missing'
      ? (status.detail ?? action)
      : 'Activate to test.'

  return (
    <button
      type="button"
      className={`key-indicator is-${status.state}`}
      onClick={onTest}
      disabled={status.state === 'checking' || status.server || status.state === 'missing'}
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
  serverCaps = {
    available: false,
    wispr: false,
    ai: false,
    whisper: false,
    tts: false,
    providers: { wispr: 'unavailable', ai: 'unavailable', whisper: 'unavailable', tts: 'unavailable' },
  },
  theme,
  workerLang,
  localLang,
  uiLang,
  onClose,
  onSave,
  onThemeChange,
  onOpenUiLang,
  onClearChat,
  onTestServerProviders,
}: SettingsDrawerProps) {
  const [draft, setDraft] = useState<ApiSettings>(settings)
  const [showLlm, setShowLlm] = useState(false)
  const [showSpeech, setShowSpeech] = useState(false)
  const [showWispr, setShowWispr] = useState(false)
  const nativeApp = isNativeApp()
  const [testingLang, setTestingLang] = useState<LangCode | null>(null)
  const [voiceMessage, setVoiceMessage] = useState('')
  const [testingServerProviders, setTestingServerProviders] = useState(false)
  const [voiceOptions, setVoiceOptions] = useState<Partial<Record<LangCode, VoiceOption[]>>>({})
  const [voicePrefs, setVoicePrefs] = useState<Partial<Record<LangCode, string>>>({
    [workerLang]: tts.getPreferredVoiceId(workerLang),
    [localLang]: tts.getPreferredVoiceId(localLang),
  })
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
      result = { state: 'unavailable' as const, detail: 'The key check failed unexpectedly.' }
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

  const serverKeyStatus = (provider: keyof ServerCapabilities['providers']): KeyStatus => {
    const state = serverCaps.providers[provider]
    if (state === 'working') return { state: 'ok', detail: 'Server-side provider preflight succeeded.', server: true }
    if (state === 'invalid') return { state: 'bad', detail: 'Server-side provider rejected its configured key.', server: true }
    if (state === 'unavailable') return { state: 'unavailable', detail: 'Server-side provider could not be reached.', server: true }
    return { state: 'proxy', detail: 'Configured on the server; provider credentials have not been tested.', server: true }
  }

  const statusFor = (kind: KeyKind): KeyStatus => {
    if (keyValue(kind, draft).trim()) {
      const status = keyChecks[kind]
      return status.fingerprint === fingerprintFor(kind, draft) ? status : { state: 'idle' }
    }
    if (kind === 'wispr' && serverCaps.wispr) {
      return serverKeyStatus('wispr')
    }
    if (kind === 'llm' && serverCaps.ai) {
      return serverKeyStatus('ai')
    }
    if (kind === 'speech' && serverCaps.whisper) {
      return serverKeyStatus('whisper')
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
    setVoicePrefs({
      [workerLang]: tts.getPreferredVoiceId(workerLang),
      [localLang]: tts.getPreferredVoiceId(localLang),
    })
    void loadVoices()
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

  const loadVoices = async (): Promise<Partial<Record<LangCode, VoiceOption[]>>> => {
    await tts.refreshVoiceList()
    const langs = Array.from(new Set([workerLang, localLang]))
    const entries = await Promise.all(
      langs.map(async (code) => [code, await tts.getAvailableVoices(code)] as const),
    )
    const next: Partial<Record<LangCode, VoiceOption[]>> = {}
    for (const [code, list] of entries) next[code] = list
    setVoiceOptions(next)
    return next
  }

  const refreshVoices = async () => {
    setVoiceMessage('Searching installed voices…')
    const found = await loadVoices()
    const total = Object.values(found).reduce((sum, list) => sum + (list?.length ?? 0), 0)
    if (total > 0) {
      setVoiceMessage(`${total} matching voice${total === 1 ? '' : 's'} available on this device.`)
    } else if (nativeApp) {
      setVoiceMessage('No extra Android voices found. Add one in Android Settings → Text-to-speech output.')
    } else {
      setVoiceMessage('No Indian voice found in this browser. Chrome on Android or desktop has the best set.')
    }
  }

  const chooseVoice = (lang: LangCode, id: string) => {
    tts.setPreferredVoice(lang, id)
    setVoicePrefs((current) => ({ ...current, [lang]: id }))
    void testVoice(lang)
  }

  const worker = LANGUAGES[workerLang]
  const local = LANGUAGES[localLang]
  const wisprStatus = statusFor('wispr')
  const llmStatus = statusFor('llm')
  const speechStatus = statusFor('speech')
  const keyPill = (status: KeyStatus | null, configuredLabel: string) => {
    if (status?.state === 'bad') return { label: 'Check key', className: 'bad' }
    if (status?.state === 'checking') return { label: 'Checking…', className: 'warn' }
    if (status?.state === 'warn' || status?.state === 'not-tested') return { label: 'Not tested', className: 'warn' }
    if (status?.state === 'unavailable') return { label: 'Unavailable', className: 'warn' }
    if (status?.state === 'proxy') return { label: 'Configured · not tested', className: 'warn' }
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
            {!nativeApp && !serverCaps.available && (
              <p className="provider-status-note">
                Server provider status unavailable; cloud credentials are not verified. Device speech and guided offline phrases remain available.
              </p>
            )}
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
                draft.wisprKey ? wisprPill.className : serverCaps.wispr ? wisprPill.className : ''
              }`}
            >
              {draft.wisprKey ? wisprPill.label : serverCaps.wispr ? wisprPill.label : 'Device'}
            </span>
          </div>

          <div className="wispr-banner">
            <span className="wispr-mark">
              <Cloud size={17} />
            </span>
            <div>
              <strong>Built for noisy job sites</strong>
              <span>
                Audio is sent to Wispr Flow only when a client or server key is configured and you hold the talk button.{' '}
                <strong className="wispr-dict-badge">{SITE_DICTIONARY.length} Bharat site terms active</strong>
              </span>
            </div>
            {(serverCaps.wispr || serverCaps.ai || serverCaps.whisper) && (
              <button
                type="button"
                className="meeting-secondary-button"
                disabled={testingServerProviders}
                onClick={async () => {
                  setTestingServerProviders(true)
                  try {
                    await onTestServerProviders()
                  } finally {
                    setTestingServerProviders(false)
                  }
                }}
              >
                <RefreshCw size={14} /> {testingServerProviders ? 'Checking server providers…' : 'Test configured server providers'}
              </button>
            )}
            {(serverCaps.wispr || serverCaps.ai || serverCaps.whisper) && (
              <small>Manual preflight only: the LLM check sends one token and may incur minimal provider usage.</small>
            )}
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
            <small>
              {nativeApp
                ? 'Android uses Google’s on-device recognizer so the microphone is never blocked; this key powers speech on the web build.'
                : 'Stored only on this device. Ship production apps with short-lived backend tokens.'}
            </small>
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
                draft.apiKey ? llmPill.className : serverCaps.ai ? llmPill.className : ''
              }`}
            >
              {draft.apiKey ? llmPill.label : serverCaps.ai ? llmPill.label : 'Guided only'}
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
            <span className={`key-state ${draft.speechKey ? speechPill.className : serverCaps.whisper ? speechPill.className : ''}`}>
              {draft.speechKey ? speechPill.label : serverCaps.whisper ? speechPill.label : 'Off'}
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
            <small>
              {nativeApp
                ? 'On Android, Google’s on-device recognizer handles push-to-talk; the speech API is used by the web build.'
                : 'Uses the API address in section 3.'}
            </small>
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
              onClick={() => void refreshVoices()}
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
            const options = voiceOptions[lang] ?? []
            const nameCounts = new Map<string, number>()
            for (const voice of options) nameCounts.set(voice.name, (nameCounts.get(voice.name) ?? 0) + 1)
            const chosen = voicePrefs[lang] ?? ''
            return (
              <div className="voice-block" key={lang}>
                <div className="voice-row">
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
                <label className="voice-picker">
                  <span>Voice</span>
                  <select
                    value={chosen}
                    onChange={(event) => chooseVoice(lang, event.target.value)}
                    aria-label={`${language.name} voice`}
                  >
                    <option value="">Auto · best installed</option>
                    {options.map((voice) => {
                      const duplicate = (nameCounts.get(voice.name) ?? 0) > 1
                      const label = [
                        voice.name,
                        duplicate ? voice.id : '',
                        voice.lang,
                        voice.recommended ? 'best' : '',
                        voice.local ? '' : 'online',
                      ]
                        .filter(Boolean)
                        .join(' · ')
                      return (
                        <option key={voice.id} value={voice.id}>
                          {label}
                        </option>
                      )
                    })}
                  </select>
                </label>
                {options.length === 0 && (
                  <p className="voice-note voice-picker-empty">
                    {nativeApp
                      ? 'No Android voice installed for this language yet.'
                      : 'This browser exposes no voice for this language.'}
                  </p>
                )}
              </div>
            )
          })}
          {voiceMessage && <p className="voice-message">{voiceMessage}</p>}
          <p className="voice-tip">
            {nativeApp
              ? 'Pick a voice above to hear it right away. Bhojpuri uses Hindi. More voices live in Android Settings → Text-to-speech output.'
              : 'Pick a voice above to hear it right away. Bhojpuri is spoken with a Hindi voice. Chrome gives the best Indian voices.'}
          </p>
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
