import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Header } from './components/Header'
import { TalkZone } from './components/TalkZone'
import { VoiceDock } from './components/VoiceDock'
import { ChatFeed } from './components/ChatFeed'
import { TextTrialPopup } from './components/TextTrialPopup'
import { Toast, type ToastData } from './components/Toast'
import { IntroStage } from './components/IntroStage'
import { IntroLanguageModal } from './components/IntroLanguageModal'

const GuidesSheet = lazy(() => import('./components/GuidesSheet').then((m) => ({ default: m.GuidesSheet })))
const SettingsDrawer = lazy(() =>
  import('./components/SettingsDrawer').then((m) => ({ default: m.SettingsDrawer })),
)
const SimulateModal = lazy(() => import('./components/SimulateModal').then((m) => ({ default: m.SimulateModal })))
const EmergencyOverlay = lazy(() =>
  import('./components/EmergencyOverlay').then((m) => ({ default: m.EmergencyOverlay })),
)
const BillboardModal = lazy(() => import('./components/BillboardModal').then((m) => ({ default: m.BillboardModal })))
const ShiftLogModal = lazy(() => import('./components/ShiftLogModal').then((m) => ({ default: m.ShiftLogModal })))
const MeetingAgentModal = lazy(() =>
  import('./components/MeetingAgentModal').then((m) => ({ default: m.MeetingAgentModal })),
)
const SpeechIntelligenceModal = lazy(() =>
  import('./components/SpeechIntelligenceModal').then((m) => ({ default: m.SpeechIntelligenceModal })),
)
import { LANGUAGES, type LangCode, type Side } from './data/languages'
import { SCENARIO_BY_ID } from './data/scenarios'
import { WISPR_DEMO_BEAT, type SampleConversation } from './data/samples'
import { SAVED_PHRASE_STRINGS, UI_EXTRA, UI_STRINGS } from './data/uiStrings'
import { autocorrectTranscript } from './lib/autocorrect'
import {
  offlineTranslate,
  scenarioTranslation,
  translate,
  type ApiSettings,
  type ConversationTurn,
  type TranslationResult,
} from './lib/translate'
import type { ChatMessage, MessageOrigin, SpeechEngine, SpeechPipelineSnapshot } from './lib/chat'
import {
  isDeviceRecognitionSupported,
  startDeviceRecognition,
  startRecording,
  transcribeWithWhisper,
  type RecognitionHandle,
  type RecordingHandle,
} from './lib/recognition'
import {
  acknowledgeWageVerification,
  createWageVerification,
  setWageVerificationStatus,
} from './lib/ledger'
import { isDeviceOffline, isNativeApp } from './lib/platform'
import { fetchServerCapabilities, type ServerCapabilities } from './lib/proxy'
import { detectSiteTerms, startWisprRecording, transcribeWithWispr, type WisprRecordingHandle } from './lib/wispr'
import { blobToWav16k } from './lib/wav'
import { playConfirmTone, readEnergy, startMicrophone, stopAlarm, stopMicrophone } from './lib/audio'
import { hapticNotify } from './lib/haptics'
import { tts } from './lib/tts'
import { needsSafetyRepeat } from './lib/speechGuard'
import {
  clearMessages,
  isSavableChatMessage,
  loadFeedback,
  loadMessages,
  loadPrefs,
  loadSavedPhrases,
  loadSettings,
  saveFeedback,
  saveMessages,
  saveSavedPhrases,
  savePrefs,
  saveSettings,
  savedPhraseIdentity,
  upsertSavedPhrase,
  type SavedPhrase,
  type ThemeMode,
} from './lib/storage'
import { App as CapacitorApp } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'

type SheetName = 'guides' | 'settings' | 'simulate' | 'shift-log' | 'meeting-agent' | null
type MicCaptureState = 'not-checked' | 'checking' | 'available' | 'unavailable' | 'device-controlled'
type AudioActivityState = 'not-listening' | 'monitoring' | 'audio-detected' | 'quiet'

interface TalkSession {
  turnId: number
  side: Side
  sourceLang: LangCode
  recognition: RecognitionHandle
  recorder: RecordingHandle | null
  wisprRecorder: WisprRecordingHandle | null
  startedAt: number
  errorShown: boolean
  recognitionError: boolean
  wisprPrimary: boolean
}

interface DemoState {
  sampleId: string
  title: string
  side: Side
  current: number
  total: number
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const SILENT_RECOGNITION: RecognitionHandle = {
  supported: false,
  stop: async () => ({ transcript: '' }),
  cancel: () => undefined,
}

export default function App() {
  const initialPrefs = useRef(loadPrefs()).current
  const [workerLang, setWorkerLang] = useState<LangCode>(initialPrefs.workerLang)
  const [localLang, setLocalLang] = useState<LangCode>(initialPrefs.localLang)
  const [uiLang, setUiLang] = useState<LangCode>(initialPrefs.uiLang)
  const [flipped, setFlipped] = useState(initialPrefs.flipped)
  const [theme, setTheme] = useState<ThemeMode>(initialPrefs.theme)
  const [introVisible, setIntroVisible] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      if (params.get('demo') === '1' || params.get('sample') === '1') {
        return false
      }
    }
    return true
  })
  const [langPickerOpen, setLangPickerOpen] = useState(false)
  const [introReplaySignal, setIntroReplaySignal] = useState(0)
  const [settings, setSettings] = useState<ApiSettings>(loadSettings)
  const [messages, setMessages] = useState<ChatMessage[]>(loadMessages)
  const [savedPhrases, setSavedPhrases] = useState<SavedPhrase[]>(loadSavedPhrases)
  const [listeningSide, setListeningSide] = useState<Side | null>(null)
  const [processingSide, setProcessingSide] = useState<Side | null>(null)
  const [interim, setInterim] = useState<{ side: Side; text: string } | null>(null)
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const [micError, setMicError] = useState('')
  const [sheet, setSheet] = useState<SheetName>(null)
  const [textTrialOpen, setTextTrialOpen] = useState(false)
  const [emergencyOpen, setEmergencyOpen] = useState(false)
  const [billboardMessage, setBillboardMessage] = useState<ChatMessage | null>(null)
  const [mountedModals, setMountedModals] = useState({
    guides: false,
    settings: false,
    simulate: false,
    emergency: false,
    billboard: false,
    shiftLog: false,
    meetingAgent: false,
    speechInspector: false,
  })
  const [demo, setDemo] = useState<DemoState | null>(null)
  const [toast, setToast] = useState<ToastData | null>(null)
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(() => {
    try {
      return !localStorage.getItem('vanisetu.onboarded.v1')
    } catch {
      return false
    }
  })
  const [serverCaps, setServerCaps] = useState<ServerCapabilities>({
    available: false,
    wispr: false,
    ai: false,
    whisper: false,
    tts: false,
    providers: { wispr: 'unavailable', ai: 'unavailable', whisper: 'unavailable', tts: 'unavailable' },
  })
  const [offline, setOffline] = useState<boolean>(isDeviceOffline)
  const [speechInspectorOpen, setSpeechInspectorOpen] = useState(false)
  const [micCaptureState, setMicCaptureState] = useState<MicCaptureState>('not-checked')
  const [audioActivity, setAudioActivity] = useState<AudioActivityState>('not-listening')

  const talkRef = useRef<TalkSession | null>(null)
  const turnSeqRef = useRef(0)
  const micRequestRef = useRef(0)
  const sampleRunRef = useRef(0)
  const mountedRef = useRef(true)
  const speakingRef = useRef<string | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const audioActivityTimerRef = useRef<number | null>(null)

  const demoRunning = Boolean(demo)
  const nativeApp = isNativeApp()
  const wisprProxy = !nativeApp && !settings.wisprKey.trim() && serverCaps.wispr
  const aiProxy = !nativeApp && !settings.apiKey.trim() && serverCaps.ai
  const whisperProxy = !nativeApp && !settings.speechKey.trim() && serverCaps.whisper
  const aiReady = !offline && (Boolean(settings.apiKey.trim()) || aiProxy)
  const wisprReady = !offline && (Boolean(settings.wisprKey.trim()) || wisprProxy)
  const whisperReady = !offline && (Boolean(settings.speechKey.trim()) || whisperProxy)

  useEffect(() => {
    document.documentElement.lang = LANGUAGES[uiLang].recognitionLocale
  }, [uiLang])

  const markOnboarded = () => {
    if (!needsOnboarding) return
    setNeedsOnboarding(false)
    try {
      localStorage.setItem('vanisetu.onboarded.v1', '1')
    } catch {
      // Ignore storage failures.
    }
  }

  const showToast = (
    message: string,
    tone: ToastData['tone'] = 'info',
    action?: ToastData['action'],
  ) => {
    if (!mountedRef.current) return
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setToast({ id: Date.now(), message, tone, action })
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, 5200)
  }

  const dismissToast = () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = null
    setToast(null)
  }

  const stopSpeaking = () => {
    speakingRef.current = null
    tts.stop()
    setSpeakingId(null)
  }

  const speakMessage = async (message: ChatMessage): Promise<boolean> => {
    if (!tts.isSupported()) return false
    speakingRef.current = message.id
    setSpeakingId(message.id)
    const ok = await tts.speak(message.translatedText, message.targetLang, {
      onStart: () => {
        if (speakingRef.current === message.id) setSpeakingId(message.id)
      },
      onEnd: () => {
        if (speakingRef.current === message.id) {
          speakingRef.current = null
          setSpeakingId(null)
        }
      },
    })
    if (!ok && speakingRef.current === message.id) {
      speakingRef.current = null
      setSpeakingId(null)
      const target = LANGUAGES[message.targetLang]
      showToast(
        `No ${target.name} voice on this device — show the large text & phonetics card.`,
        'warning',
        {
          label: 'Show card',
          onClick: () => setBillboardMessage(message),
        },
      )
    }
    return ok
  }

  const pushMessage = (message: ChatMessage) => {
    setMessages((current) => [...current.slice(-49), message])
  }

  const toMessage = (
    result: TranslationResult,
    side: Side,
    origin: MessageOrigin,
    speechEngine?: SpeechEngine,
    meta?: {
      durationMs?: number
      detectedTerms?: string[]
      rawTranscript?: string
      speechPipeline?: SpeechPipelineSnapshot
    },
  ): ChatMessage => ({
    id: uid(),
    side,
    sourceLang: result.sourceLang,
    targetLang: result.targetLang,
    sourceText: result.sourceText,
    translatedText: result.translatedText,
    phonetic: result.phonetic,
    confidence: result.confidence,
    engine: result.engine,
    speechEngine,
    origin,
    matchedScenarioId: result.matchedScenarioId,
    durationMs: meta?.durationMs,
    detectedTerms: meta?.detectedTerms,
    rawTranscript: meta?.rawTranscript,
    entities: result.entities,
    wageVerification: createWageVerification(result.entities),
    speechPipeline: meta?.speechPipeline,
    title: result.title,
    category: result.category,
    icon: result.icon,
    createdAt: Date.now(),
    needsConfirmation: result.needsConfirmation,
    entityWarning: result.entityWarning,
    suggestedScenarioIds: result.suggestedScenarioIds,
    noMatch:
      result.engine === 'offline' &&
      result.sourceLang !== result.targetLang &&
      !result.matchedScenarioId &&
      !result.needsConfirmation &&
      result.confidence < 0.3,
    apiError: result.apiError,
  })

  const updateWageMessage = (id: string, update: (message: ChatMessage) => ChatMessage) => {
    setMessages((current) => current.map((message) => (message.id === id ? update(message) : message)))
  }

  const handleWageStatus = (id: string, status: 'confirmed' | 'paid') => {
    updateWageMessage(id, (message) => {
      const current = message.wageVerification ?? createWageVerification(message.entities)
      if (!current) return message
      return { ...message, wageVerification: setWageVerificationStatus(current, status) }
    })
  }

  const handleWageCorrection = (
    id: string,
    correction: { amountInr?: number; overtimeHours?: number; paymentMethod?: string },
  ) => {
    updateWageMessage(id, (message) => {
      const current = message.wageVerification ?? createWageVerification(message.entities)
      if (!current) return message
      return {
        ...message,
        entities: {
          ...message.entities,
          amountInr: correction.amountInr,
          overtimeHours: correction.overtimeHours,
          paymentMethod: correction.paymentMethod || undefined,
        },
        wageVerification: {
          ...current,
          status: 'discussed',
          supervisorAcknowledged: false,
          paymentMethod: correction.paymentMethod || undefined,
          updatedAt: Date.now(),
        },
      }
    })
  }

  const handleWageSupervisorAcknowledge = (id: string) => {
    updateWageMessage(id, (message) => {
      const current = message.wageVerification ?? createWageVerification(message.entities)
      return current ? { ...message, wageVerification: acknowledgeWageVerification(current) } : message
    })
  }

  const handleToggleSavedPhrase = (message: ChatMessage) => {
    if (!isSavableChatMessage(message)) return
    const identity = savedPhraseIdentity({
      sourceLang: message.sourceLang,
      targetLang: message.targetLang,
      sourceText: message.sourceText,
    })
    if (savedPhrases.some((phrase) => phrase.id === identity)) {
      const next = savedPhrases.filter((phrase) => phrase.id !== identity)
      setSavedPhrases(next)
      saveSavedPhrases(next)
      showToast(SAVED_PHRASE_STRINGS[uiLang].phraseRemoved, 'info')
      return
    }
    const next = upsertSavedPhrase({
      sourceLang: message.sourceLang,
      targetLang: message.targetLang,
      sourceText: message.sourceText,
      translatedText: message.translatedText,
      phonetic: message.phonetic,
    }, savedPhrases)
    setSavedPhrases(next)
    showToast(SAVED_PHRASE_STRINGS[uiLang].phraseSaved, 'success')
  }

  const handleToggleGuideFavorite = (scenarioId: string, sourceLang: LangCode, targetLang: LangCode) => {
    const scenario = SCENARIO_BY_ID[scenarioId]
    if (!scenario || scenario.sampleOnly) return
    const identity = savedPhraseIdentity({
      sourceLang,
      targetLang,
      sourceText: scenario.phrases[sourceLang].text,
      scenarioId,
    })
    const existing = savedPhrases.find((phrase) => phrase.id === identity)
    if (existing?.favorite) {
      const next = savedPhrases.filter((phrase) => phrase.id !== identity)
      setSavedPhrases(next)
      saveSavedPhrases(next)
      showToast(SAVED_PHRASE_STRINGS[uiLang].phraseRemoved, 'info')
      return
    }
    const next = upsertSavedPhrase({
      sourceLang,
      targetLang,
      sourceText: scenario.phrases[sourceLang].text,
      translatedText: scenario.phrases[targetLang].text,
      phonetic: scenario.phrases[targetLang].phon,
      scenarioId,
      favorite: true,
    }, savedPhrases)
    setSavedPhrases(next)
    showToast(SAVED_PHRASE_STRINGS[uiLang].phraseSaved, 'success')
  }

  const handleToggleSavedFavorite = (id: string) => {
    const phrase = savedPhrases.find((item) => item.id === id)
    if (!phrase) return
    const next = phrase.scenarioId && phrase.favorite
      ? savedPhrases.filter((item) => item.id !== id)
      : upsertSavedPhrase({ ...phrase, favorite: !phrase.favorite }, savedPhrases)
    setSavedPhrases(next)
    saveSavedPhrases(next)
    showToast(
      phrase.favorite
        ? SAVED_PHRASE_STRINGS[uiLang].phraseRemoved
        : SAVED_PHRASE_STRINGS[uiLang].phraseSaved,
      phrase.favorite ? 'info' : 'success',
    )
  }

  const handleRemoveSavedPhrase = (id: string) => {
    const next = savedPhrases.filter((phrase) => phrase.id !== id)
    setSavedPhrases(next)
    saveSavedPhrases(next)
    showToast(SAVED_PHRASE_STRINGS[uiLang].phraseRemoved, 'info')
  }

  const handleTranslateAndSave = async (
    text: string,
    sourceLang: LangCode,
    targetLang: LangCode,
  ): Promise<boolean> => {
    const copy = SAVED_PHRASE_STRINGS[uiLang]
    if (offline || !aiReady) {
      showToast(copy.onlineAiRequired, 'warning')
      return false
    }
    try {
      const result = await translate(text, sourceLang, targetLang, settings, aiProxy, buildHistory())
      if (
        result.engine !== 'ai' ||
        result.fromCache ||
        result.fromSavedPhrase ||
        result.apiError
      ) {
        showToast(copy.translateError, 'warning')
        return false
      }
      if (
        result.confidence < 0.6 ||
        result.needsConfirmation ||
        result.entityWarning ||
        !result.translatedText.trim()
      ) {
        showToast(copy.uncertainTranslation, 'warning')
        return false
      }
      const next = upsertSavedPhrase({
        sourceLang,
        targetLang,
        sourceText: result.sourceText,
        translatedText: result.translatedText,
        phonetic: result.phonetic,
      }, savedPhrases)
      setSavedPhrases(next)
      showToast(copy.phraseSaved, 'success')
      return true
    } catch {
      showToast(copy.translateError, 'error')
      return false
    }
  }

  const buildHistory = (): ConversationTurn[] =>
    messages
      .filter((item) => item.origin !== 'sample' && item.origin !== 'preview' && !item.noMatch)
      .slice(-6)
      .map((item) => ({
        role: item.side,
        sourceText: item.sourceText,
        translatedText: item.translatedText,
      }))

  const cancelActiveTalk = () => {
    turnSeqRef.current += 1
    const session = talkRef.current
    setListeningSide(null)
    setInterim(null)
    setProcessingSide(null)
    if (!session) return
    talkRef.current = null
    micRequestRef.current += 1
    session.recognition.cancel()
    session.recorder?.cancel()
    session.wisprRecorder?.cancel()
    if (audioActivityTimerRef.current) window.clearInterval(audioActivityTimerRef.current)
    audioActivityTimerRef.current = null
    setAudioActivity('not-listening')
    stopMicrophone()
  }

  const stopDemo = (announce = true) => {
    const wasRunning = Boolean(demo)
    sampleRunRef.current += 1
    setDemo(null)
    setInterim(null)
    stopSpeaking()
    if (announce && wasRunning) showToast('Sample conversation stopped.', 'info')
  }

  const startTalk = async (side: Side) => {
    if (talkRef.current || processingSide || demoRunning || emergencyOpen) return
    dismissToast()
    const canRecognize = isDeviceRecognitionSupported()
    const canCapture = wisprReady || whisperReady
    if (!canRecognize && !canCapture) {
      showToast(UI_EXTRA[uiLang].liveSpeechUnavailable, 'warning')
      return
    }

    stopSpeaking()
    setMicError('')
    setInterim({ side, text: '' })
    setListeningSide(side)
    setMicCaptureState(nativeApp && canRecognize ? 'device-controlled' : 'checking')
    setAudioActivity('not-listening')

    const sourceLang = side === 'labour' ? workerLang : localLang
    const language = LANGUAGES[sourceLang]
    const session: TalkSession = {
      turnId: ++turnSeqRef.current,
      side,
      sourceLang,
      recognition: SILENT_RECOGNITION,
      recorder: null,
      wisprRecorder: null,
      startedAt: Date.now(),
      errorShown: false,
      // Wispr is the preferred engine when a key is set; device recognition is
      // the silent backup if Wispr recording fails to start.
      wisprPrimary: Boolean(wisprReady),
      recognitionError: false,
    }
    const isMobileAudioHost =
      nativeApp || (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent))
    // In the native app Google's SpeechRecognizer owns the microphone for the
    // whole turn. Starting our own MediaRecorder/AudioWorklet beside it makes
    // Android answer "Speech Recognition ... cannot record now as VaniSetu is
    // recording", so cloud capture is disabled there even when a key is saved.
    const nativeDeviceSpeech = nativeApp && canRecognize
    const needAudioCapture = Boolean(wisprReady || whisperReady) && !nativeDeviceSpeech

    const startDeviceBackup = () => {
      if (!canRecognize) return
      session.recognition = startDeviceRecognition(
        language.recognitionLocale,
        {
          onInterim: (text) => {
            if (talkRef.current?.side === side) setInterim({ side, text })
          },
          onError: (message) => {
            if (session.errorShown) return
            session.errorShown = true
            showToast(message, 'warning')
          },
        },
        sourceLang === 'ori' ? 'hi-IN' : undefined,
      )
    }

    // Android/iOS browsers and Capacitor WebViews only allow one exclusive
    // microphone owner at a time: running SpeechRecognition AND getUserMedia
    // concurrently triggers "Google cannot record now". In the native app the
    // recognizer therefore gets the mic and the WebView never opens it.
    if (nativeDeviceSpeech) stopMicrophone()
    if (canRecognize && (!isMobileAudioHost || !needAudioCapture)) {
      startDeviceBackup()
    }
    talkRef.current = session

    if (isMobileAudioHost && !needAudioCapture) {
      return
    }

    const requestId = ++micRequestRef.current
    const analyser = await startMicrophone()
    if (!mountedRef.current) return
    if (micRequestRef.current !== requestId || talkRef.current !== session) {
      if (!talkRef.current) stopMicrophone()
      return
    }

    if (analyser) {
      setMicCaptureState('available')
      setAudioActivity('monitoring')
      if (audioActivityTimerRef.current) window.clearInterval(audioActivityTimerRef.current)
      audioActivityTimerRef.current = window.setInterval(() => {
        const activity = readEnergy(analyser) > 0.045 ? 'audio-detected' : 'quiet'
        setAudioActivity((current) => (current === activity ? current : activity))
      }, 180)
    } else {
      setMicCaptureState('unavailable')
    }

    if (!analyser) {
      setMicError('Voice bars off')
      if (!canRecognize) {
        session.recognition.cancel()
        talkRef.current = null
        micRequestRef.current += 1
        setListeningSide(null)
        setInterim(null)
        void hapticNotify('error')
        showToast(UI_STRINGS[uiLang].micBlocked, 'error')
        return
      }
      if (isMobileAudioHost && needAudioCapture) {
        startDeviceBackup()
        return
      }
    }

    if (needAudioCapture && wisprReady) {
      session.wisprRecorder = startWisprRecording()
      if (!session.wisprRecorder) {
        session.recorder = startRecording()
      }
      if (!session.wisprRecorder && !session.recorder) {
        if (isMobileAudioHost && canRecognize) {
          stopMicrophone()
          startDeviceBackup()
        }
        showToast(UI_STRINGS[uiLang].wisprRecordFailed, 'warning')
      }
    } else if (needAudioCapture && whisperReady) {
      session.recorder = startRecording()
    }
  }

  const stopTalk = async () => {
    const session = talkRef.current
    if (!session) return
    const turnId = session.turnId
    const releaseStartedAt = performance.now()
    talkRef.current = null
    micRequestRef.current += 1
    setListeningSide(null)
    setInterim(null)
    setProcessingSide(session.side)
    if (audioActivityTimerRef.current) window.clearInterval(audioActivityTimerRef.current)
    audioActivityTimerRef.current = null
    setAudioActivity('not-listening')

    const recognitionPromise = session.recognition.stop()
    const wisprPromise: Promise<Blob | null> = session.wisprRecorder
      ? session.wisprRecorder.stop()
      : Promise.resolve(null)
    let blob: Blob | null = null
    if (session.recorder) {
      try {
        blob = await session.recorder.stop()
      } catch {
        blob = null
      }
    }
    stopMicrophone()

    let wav: Blob | null = null
    if (wisprReady) {
      try {
        wav = await wisprPromise
      } catch {
        wav = null
      }
      if (!wav && blob) {
        try {
          wav = await blobToWav16k(blob)
        } catch {
          wav = null
        }
      }
    }

    let wisprText: string | null = null
    let wisprDetectedLanguage: string | undefined
    let wisprConfidence: number | undefined
    let wisprError = ''
    let cloudAudioSent = false
    const hadWisprRecorder = Boolean(session.wisprRecorder || session.recorder)
    if (wisprReady && hadWisprRecorder) {
      if (!wav) {
        wisprError = 'no audio was captured.'
      } else {
        try {
          cloudAudioSent = true
          const wisprResult = await transcribeWithWispr(
            wav,
            session.sourceLang,
            settings.wisprKey,
            wisprProxy,
            serverCaps.available,
          )
          wisprText = wisprResult.text
          wisprDetectedLanguage = wisprResult.detectedLanguage
          wisprConfidence = wisprResult.confidence
        } catch (error) {
          wisprError = error instanceof Error ? error.message : 'transcription failed.'
        }
      }
    }

    let whisperText: string | null = null
    let whisperError = ''
    const fallbackAudio = wav ?? blob
    if (!wisprText && fallbackAudio && whisperReady) {
      try {
        cloudAudioSent = true
        whisperText = await transcribeWithWhisper(fallbackAudio, session.sourceLang, settings, whisperProxy)
      } catch (error) {
        whisperError = error instanceof Error ? error.message : 'Speech API failed.'
      }
    }

    let recognitionResult: { transcript: string; error?: string; confidence?: number } = { transcript: '' }
    try {
      recognitionResult = await recognitionPromise
    } catch {
      recognitionResult = { transcript: '', error: 'recognition-failed' }
    }

    if (!mountedRef.current || turnSeqRef.current !== turnId) return

    // The on-device recognizer runs alongside every API attempt. Never throw
    // that transcript away because a cloud key failed: on Android a saved key
    // whose request is blocked (CORS/offline) must fall back to device speech,
    // not end the turn.
    const deviceTranscript = (recognitionResult.transcript || '').trim()

    if (wisprError && !wisprText && !whisperText && !deviceTranscript) {
      setProcessingSide(null)
      void hapticNotify('warning')
      showToast(
        `Wispr Flow: ${wisprError}${whisperError ? ` Whisper: ${whisperError}` : ''} ${UI_STRINGS[uiLang].noWordsHeard}`,
        'warning',
      )
      return
    }

    const rawTranscript = (wisprText || whisperText || deviceTranscript || '').trim()
    const duration = Date.now() - session.startedAt

    if (!rawTranscript) {
      setProcessingSide(null)
      if (wisprError) {
        void hapticNotify('warning')
        if (isDeviceRecognitionSupported()) {
          showToast(
            `Wispr Flow: ${wisprError}. ${UI_STRINGS[uiLang].wisprRecordFailed}`,
            'warning',
          )
        } else {
          showToast(
            `Wispr Flow: ${wisprError}${whisperError ? ` Speech API: ${whisperError}` : ''} ${UI_STRINGS[uiLang].noWordsHeard}`,
            'warning',
          )
        }
      } else if (whisperError) {
        void hapticNotify('warning')
        showToast(`Speech API: ${whisperError} Use the picture guides if this repeats.`, 'warning')
      } else if (duration < 450) {
        showToast(UI_EXTRA[uiLang].holdToSpeakHint, 'info')
      } else if (!session.errorShown) {
        showToast(UI_STRINGS[uiLang].noWordsHeard, 'warning')
      }
      return
    }

    const corrected = autocorrectTranscript(rawTranscript)
    const transcript = corrected.text || rawTranscript
    const targetLang = session.side === 'labour' ? localLang : workerLang
    const speechEngine: SpeechEngine = wisprText ? 'wispr' : whisperText ? 'whisper' : 'device'
    const recognitionConfidence = wisprConfidence ?? (whisperText ? undefined : recognitionResult.confidence)
    try {
      const result = await translate(transcript, session.sourceLang, targetLang, settings, aiProxy, buildHistory())
      if (!mountedRef.current || turnSeqRef.current !== turnId) return
      const durationMs = Math.max(1, Math.round(performance.now() - releaseStartedAt))
      const detectedTerms = detectSiteTerms(transcript)
      const safetyRepeatRequired = needsSafetyRepeat(
        transcript,
        result.category,
        result.entities,
        recognitionConfidence,
      )
      const speechPipeline: SpeechPipelineSnapshot = {
        originalSpeech: rawTranscript,
        selectedTranscript: transcript,
        ...(wisprText ? { wisprTranscript: wisprText } : {}),
        ...(wisprDetectedLanguage ? { detectedLanguage: wisprDetectedLanguage } : {}),
        inputLanguage: session.sourceLang,
        detectedTerms,
        translatedText: result.translatedText,
        recognitionSource: speechEngine,
        wisprStatus: wisprText ? 'live' : wisprError ? 'failed' : 'not-used',
        ...(wisprError ? { wisprError } : {}),
        durationMs,
        ...(recognitionConfidence === undefined ? {} : { recognitionConfidence }),
        clarity:
          recognitionConfidence === undefined
            ? 'not-provided'
            : recognitionConfidence < 0.6
              ? 'measured-low'
              : 'measured-clear',
        cloudAudioSent,
        translationTextSentToCloud: result.engine === 'ai' && !result.fromCache,
        transcriptStoredLocally: true,
        ...(safetyRepeatRequired ? { safetyRepeatRequired: true } : {}),
      }
      const message = {
        ...toMessage(result, session.side, 'voice', speechEngine, {
        durationMs,
        detectedTerms: detectedTerms.length ? detectedTerms : undefined,
        rawTranscript: corrected.changed ? rawTranscript : undefined,
        speechPipeline,
        }),
        ...(safetyRepeatRequired
          ? {
              entityWarning:
                'Safety-related words need a clearer repeat before anyone acts. Recognition confidence was low or unavailable.',
            }
          : {}),
      }
      pushMessage(message)
      markOnboarded()
      setProcessingSide(null)
      playConfirmTone()
      void hapticNotify('success')
      if (wisprError && !wisprText && (whisperText || deviceTranscript)) {
        // Keep the turn usable; tell the user their key did not work.
        showToast(
          `Wispr Flow: ${wisprError} ${whisperText ? 'Whisper' : 'Device speech'} backup used for this turn.`,
          'warning',
        )
      } else if (result.apiError) {
        showToast(`AI unavailable: ${result.apiError} Guided phrase fallback used.`, 'warning')
      } else if (message.needsConfirmation) {
        showToast('Did you mean one of these? Tap a picture card to confirm & speak.', 'info')
      } else if (message.noMatch) {
        showToast('No exact guided match — tap Picture Guides or add an AI key for free-form speech.', 'info')
      } else if (message.entityWarning) {
        showToast(message.entityWarning, 'warning')
      }
      if (!message.needsConfirmation && !message.noMatch && !message.entityWarning && !safetyRepeatRequired) {
        void speakMessage(message)
      }
    } catch {
      if (!mountedRef.current || turnSeqRef.current !== turnId) return
      setProcessingSide(null)
      void hapticNotify('error')
      showToast(UI_EXTRA[uiLang].translateFailed, 'error')
    }
  }

  const changeWorkerLang = (lang: LangCode) => {
    if (talkRef.current || processingSide || demoRunning) return
    if (lang === localLang) return
    setWorkerLang(lang)
  }

  const changeLocalLang = (lang: LangCode) => {
    if (talkRef.current || processingSide || demoRunning) return
    if (lang === workerLang) return
    setLocalLang(lang)
  }

  const handleFeedback = (id: string, value: 'up' | 'down') => {
    setMessages((current) => current.map((message) => (message.id === id ? { ...message, feedback: value } : message)))
    setBillboardMessage((current) => (current?.id === id ? { ...current, feedback: value } : current))
    const counts = loadFeedback()
    counts[value] += 1
    saveFeedback(counts)
    showToast(
      value === 'up' ? UI_EXTRA[uiLang].feedbackUp : UI_EXTRA[uiLang].feedbackDown,
      value === 'up' ? 'success' : 'info',
    )
  }

  const handleClearChat = () => {
    cancelActiveTalk()
    if (demoRunning) stopDemo(false)
    stopSpeaking()
    setBillboardMessage(null)
    const previous = messages
    setMessages([])
    clearMessages()
    showToast(
      UI_EXTRA[uiLang].clearedToast,
      'info',
      previous.length > 0
        ? {
            label: UI_EXTRA[uiLang].undoBtn,
            onClick: () => {
              setMessages(previous)
              saveMessages(previous)
              dismissToast()
            },
          }
        : undefined,
    )
  }

  const openGuides = () => {
    dismissToast()
    cancelActiveTalk()
    if (demoRunning) stopDemo(false)
    stopSpeaking()
    setSheet('guides')
  }

  const openSettings = () => {
    dismissToast()
    cancelActiveTalk()
    if (demoRunning) stopDemo(false)
    stopSpeaking()
    setSheet('settings')
  }

  const requestSettings = () => {
    showToast(UI_STRINGS[uiLang].caregiverHoldHint, 'info', {
      label: 'Open',
      onClick: openSettings,
    })
  }

  const openUiLangPicker = () => {
    dismissToast()
    cancelActiveTalk()
    if (demoRunning) stopDemo(false)
    stopSpeaking()
    setLangPickerOpen(true)
  }

  const handleSelectUiLang = (lang: LangCode) => {
    setUiLang(lang)
    setLangPickerOpen(false)
    setIntroVisible(false)
    showToast(`${UI_STRINGS[lang].changeUiLang}: ${LANGUAGES[lang].native}`, 'success')
  }

  const handleCloseLangPicker = () => {
    setLangPickerOpen(false)
    if (introVisible) setIntroVisible(false)
  }

  const handleReplayIntro = () => {
    setLangPickerOpen(false)
    setIntroVisible(true)
    setIntroReplaySignal((n) => n + 1)
  }

  const openSimulate = () => {
    dismissToast()
    cancelActiveTalk()
    if (demoRunning) stopDemo(false)
    stopSpeaking()
    setSheet('simulate')
  }

  const openMeetingAgent = () => {
    setMountedModals((current) => ({ ...current, meetingAgent: true }))
    setSheet('meeting-agent')
  }

  const openSpeechInspector = () => {
    setMountedModals((current) => ({ ...current, speechInspector: true }))
    setSpeechInspectorOpen(true)
  }

  const openEmergency = () => {
    dismissToast()
    cancelActiveTalk()
    if (demoRunning) stopDemo(false)
    stopSpeaking()
    setSheet(null)
    setEmergencyOpen(true)
  }

  const handleGuidePick = (scenarioId: string) => {
    setSheet(null)
    stopSpeaking()
    const result = scenarioTranslation(scenarioId, workerLang, localLang)
    const detectedTerms = detectSiteTerms(result.sourceText)
    const message = toMessage(result, 'labour', 'guide', undefined, {
      detectedTerms: detectedTerms.length ? detectedTerms : undefined,
    })
    pushMessage(message)
    playConfirmTone()
    void hapticNotify('success')
    void speakMessage(message)
  }

  const handleQuickReply = (scenarioId: string, replySide: Side) => {
    stopSpeaking()
    const fromLang = replySide === 'labour' ? workerLang : localLang
    const toLang = replySide === 'labour' ? localLang : workerLang
    const result = scenarioTranslation(scenarioId, fromLang, toLang)
    const detectedTerms = detectSiteTerms(result.sourceText)
    const message = toMessage(result, replySide, 'reply', undefined, {
      detectedTerms: detectedTerms.length ? detectedTerms : undefined,
    })
    pushMessage(message)
    playConfirmTone()
    void hapticNotify('success')
    void speakMessage(message)
  }

  const handleConfirmSuggestion = (messageId: string, scenarioId: string) => {
    stopSpeaking()
    const targetItem = messages.find((item) => item.id === messageId)
    const fromLang = targetItem?.sourceLang ?? workerLang
    const toLang = targetItem?.targetLang ?? localLang
    const result = scenarioTranslation(scenarioId, fromLang, toLang)
    const detectedTerms = detectSiteTerms(result.sourceText)
    const confirmed: ChatMessage = {
      ...toMessage(result, targetItem?.side ?? 'labour', 'guide', targetItem?.speechEngine, {
        detectedTerms: detectedTerms.length ? detectedTerms : undefined,
        durationMs: targetItem?.durationMs,
      }),
      id: messageId,
      sourceText: targetItem?.sourceText || result.sourceText,
    }
    setMessages((current) => current.map((item) => (item.id === messageId ? confirmed : item)))
    playConfirmTone()
    void hapticNotify('success')
    void speakMessage(confirmed)
  }

  const handleSpeakWelcome = () => {
    stopSpeaking()
    markOnboarded()
    const prompt = LANGUAGES[workerLang].welcomePrompt
    if (!tts.isSupported()) {
      showToast(prompt, 'info')
      return
    }
    void tts.speak(prompt, workerLang)
  }

  const handleTextTrial = async (rawText: string) => {
    cancelActiveTalk()
    if (demoRunning) stopDemo(false)
    const turnId = ++turnSeqRef.current
    const started = performance.now()
    const corrected = autocorrectTranscript(rawText)
    const text = corrected.text || rawText.trim()
    setSheet(null)
    stopSpeaking()
    setProcessingSide('labour')
    try {
      const result = await translate(text, workerLang, localLang, settings, aiProxy, buildHistory())
      if (!mountedRef.current || turnSeqRef.current !== turnId) return
      const durationMs = Math.max(1, Math.round(performance.now() - started))
      const detectedTerms = detectSiteTerms(text)
      const message = toMessage(result, 'labour', 'text', undefined, {
        durationMs,
        detectedTerms: detectedTerms.length ? detectedTerms : undefined,
        rawTranscript: corrected.changed ? rawText.trim() : undefined,
      })
      pushMessage(message)
      markOnboarded()
      setProcessingSide(null)
      if (result.apiError) showToast(`AI unavailable: ${result.apiError} Guided phrase fallback used.`, 'warning')
      else if (message.needsConfirmation) showToast('Did you mean one of these? Tap a picture card to confirm.', 'info')
      else if (message.noMatch) showToast('No exact guided match. Tap a picture guide or add an AI key.', 'info')
      else if (message.entityWarning) showToast(message.entityWarning, 'warning')
      if (!message.needsConfirmation && !message.noMatch && !message.entityWarning) {
        void speakMessage(message)
      }
    } catch {
      if (!mountedRef.current || turnSeqRef.current !== turnId) return
      setProcessingSide(null)
      showToast(UI_EXTRA[uiLang].translateFailed, 'error')
    }
  }

  const runWisprDemoBeat = async () => {
    cancelActiveTalk()
    stopSpeaking()
    stopAlarm()
    const runId = ++sampleRunRef.current
    setSheet(null)
    setMessages([])
    setInterim(null)
    setProcessingSide(null)
    setWorkerLang(WISPR_DEMO_BEAT.sourceLang)
    setLocalLang(WISPR_DEMO_BEAT.targetLang)
    setDemo({
      sampleId: 'wispr-beat',
      title: WISPR_DEMO_BEAT.title,
      side: 'labour',
      current: 1,
      total: 1,
    })
    setInterim({ side: 'labour', text: `Raw: "${WISPR_DEMO_BEAT.rawHeard}"` })
    await wait(950)
    if (!mountedRef.current || sampleRunRef.current !== runId) return
    setInterim(null)

    const matched = offlineTranslate(
      WISPR_DEMO_BEAT.cleanedTranscript,
      WISPR_DEMO_BEAT.sourceLang,
      WISPR_DEMO_BEAT.targetLang,
    )
    const result =
      matched.matchedScenarioId === 'pay-wage-ot-upi'
        ? matched
        : scenarioTranslation('pay-wage-ot-upi', WISPR_DEMO_BEAT.sourceLang, WISPR_DEMO_BEAT.targetLang)
    const message = toMessage(
      { ...result, sourceText: WISPR_DEMO_BEAT.cleanedTranscript },
      'labour',
      'preview',
      undefined,
      {
        detectedTerms: WISPR_DEMO_BEAT.detectedTerms,
        rawTranscript: WISPR_DEMO_BEAT.rawHeard,
      },
    )
    pushMessage(message)
    markOnboarded()
    setDemo(null)
    playConfirmTone()
    void speakMessage(message)
    showToast('Scripted preview. Use hold-to-talk for a live Wispr Flow turn.', 'info')
  }

  const runSample = async (sample: SampleConversation) => {
    cancelActiveTalk()
    stopSpeaking()
    stopAlarm()
    const runId = ++sampleRunRef.current
    setSheet(null)
    setMessages([])
    setInterim(null)
    setProcessingSide(null)
    setMicError('')
    setWorkerLang(sample.id === 'team-leader' ? 'bho' : 'hin')
    setLocalLang(sample.localLang)
    showToast(`Playing: ${sample.title}. Turn your sound on.`, 'info')

    for (let index = 0; index < sample.turns.length; index += 1) {
      if (!mountedRef.current || sampleRunRef.current !== runId) return
      const turn = sample.turns[index]
      const side = LANGUAGES[turn.from].side
      const result = scenarioTranslation(turn.scenarioId, turn.from, turn.to)
      if (side === 'labour') {
        setWorkerLang(turn.from)
        setLocalLang(turn.to)
      } else {
        setLocalLang(turn.from)
        setWorkerLang(turn.to)
      }
      setDemo({
        sampleId: sample.id,
        title: sample.title,
        side,
        current: index + 1,
        total: sample.turns.length,
      })
      setInterim({ side, text: result.sourceText })
      await wait(1050)
      if (!mountedRef.current || sampleRunRef.current !== runId) return
      setInterim(null)
      const message = toMessage(result, side, 'sample')
      pushMessage(message)
      await wait(180)
      if (!mountedRef.current || sampleRunRef.current !== runId) return
      await speakMessage(message)
      if (!mountedRef.current || sampleRunRef.current !== runId) return
      await wait(550)
    }

    if (!mountedRef.current || sampleRunRef.current !== runId) return
    setDemo(null)
    showToast('Sample complete. Tap Replay Audio on any card to hear it again.', 'success')
  }

  const handleSaveSettings = (next: ApiSettings) => {
    setSettings(next)
    saveSettings(next)
    setSheet(null)
    showToast(
      next.wisprKey
        ? 'Wispr Flow speech enabled. Hold the button and speak normally; the offline phrasebook stays as backup.'
        : next.apiKey
          ? 'AI translator enabled. Free-form speech will use your key; the offline phrasebook stays as backup.'
          : 'Settings saved. Device speech and the offline phrasebook are ready — no key needed.',
      'success',
    )
  }

  const testServerProviders = async () => {
    let caps = await fetchServerCapabilities(true)
    if (!mountedRef.current) return
    if (!caps.available && serverCaps.available) {
      caps = {
        ...caps,
        wispr: serverCaps.wispr,
        ai: serverCaps.ai,
        whisper: serverCaps.whisper,
        tts: serverCaps.tts,
        providers: {
          wispr: serverCaps.wispr ? 'unavailable' : 'unconfigured',
          ai: serverCaps.ai ? 'unavailable' : 'unconfigured',
          whisper: serverCaps.whisper ? 'unavailable' : 'unconfigured',
          tts: serverCaps.tts ? 'unavailable' : 'unconfigured',
        },
      }
    }
    setServerCaps(caps)
    const statusSummary = Object.entries(caps.providers)
      .filter(([, status]) => status !== 'unconfigured')
      .map(([provider, status]) => `${provider}: ${status}`)
      .join(' · ')
    showToast(
      statusSummary || 'No server-side provider keys are configured.',
      caps.providers.wispr === 'invalid' || caps.providers.ai === 'invalid' || caps.providers.whisper === 'invalid'
        ? 'warning'
        : 'info',
    )
  }

  const toggleFlip = () => {
    if (talkRef.current || processingSide) {
      showToast('Finish the current voice turn before flipping the table side.', 'info')
      return
    }
    setFlipped((value) => !value)
  }

  useEffect(() => {
    savePrefs({ workerLang, localLang, uiLang, flipped, theme })
  }, [workerLang, localLang, uiLang, flipped, theme])

  useEffect(() => {
    saveMessages(messages)
  }, [messages])

  useEffect(() => {
    saveSavedPhrases(savedPhrases)
  }, [savedPhrases])

  useEffect(() => {
    setMountedModals((current) => {
      const next = {
        guides: current.guides || sheet === 'guides',
        settings: current.settings || sheet === 'settings',
        simulate: current.simulate || sheet === 'simulate',
        shiftLog: current.shiftLog || sheet === 'shift-log',
        meetingAgent: current.meetingAgent || sheet === 'meeting-agent',
        speechInspector: current.speechInspector || speechInspectorOpen,
        emergency: current.emergency || emergencyOpen,
        billboard: current.billboard || Boolean(billboardMessage),
      }
      if (
        next.guides === current.guides &&
        next.settings === current.settings &&
        next.simulate === current.simulate &&
        next.shiftLog === current.shiftLog &&
        next.meetingAgent === current.meetingAgent &&
        next.speechInspector === current.speechInspector &&
        next.emergency === current.emergency &&
        next.billboard === current.billboard
      ) {
        return current
      }
      return next
    })
  }, [sheet, emergencyOpen, billboardMessage, speechInspectorOpen])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    const metaTheme = document.querySelector('meta[name="theme-color"]')
    const bgHex = theme === 'dark' ? '#11100E' : '#F6F2E9'
    if (metaTheme) metaTheme.setAttribute('content', bgHex)
    if (nativeApp) {
      void StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light }).catch(() => undefined)
      void StatusBar.setBackgroundColor({ color: bgHex }).catch(() => undefined)
    }
  }, [theme, nativeApp])

  useEffect(() => {
    const modalOpen =
      Boolean(sheet) || emergencyOpen || Boolean(billboardMessage) || introVisible || langPickerOpen || speechInspectorOpen
    document.body.classList.toggle('modal-open', modalOpen)
    return () => document.body.classList.remove('modal-open')
  }, [sheet, emergencyOpen, billboardMessage, introVisible, langPickerOpen, speechInspectorOpen])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      sampleRunRef.current += 1
      micRequestRef.current += 1
      talkRef.current?.recognition.cancel()
      talkRef.current?.recorder?.cancel()
      talkRef.current?.wisprRecorder?.cancel()
      if (audioActivityTimerRef.current) window.clearInterval(audioActivityTimerRef.current)
      stopMicrophone()
      stopAlarm()
      tts.stop()
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if ((params.get('demo') === '1' || params.get('sample') === '1') && messages.length === 0) {
      const turn1 = scenarioTranslation('scaffold-loose', 'bho', 'tam')
      const turn2 = scenarioTranslation('pay-confirmed', 'tam', 'bho')
      setMessages([toMessage(turn1, 'labour', 'sample'), toMessage(turn2, 'local', 'sample')])
    }
    // Run only once on mount for ?demo=1 preload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const handleOnline = () => {
      setOffline(false)
      if (!nativeApp) {
        void fetchServerCapabilities().then((caps) => {
          if (!mountedRef.current) return
          setServerCaps(caps)
          tts.configure({ serverTts: caps.tts })
        })
      }
    }
    const handleOffline = () => setOffline(true)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [nativeApp])

  useEffect(() => {
    if (nativeApp || offline) return
    void fetchServerCapabilities().then((caps) => {
      if (!mountedRef.current) return
      setServerCaps(caps)
      tts.configure({ serverTts: caps.tts })
    })
  }, [nativeApp, offline])

  useEffect(() => {
    if (introVisible || langPickerOpen || emergencyOpen || sheet) setTextTrialOpen(false)
  }, [introVisible, langPickerOpen, emergencyOpen, sheet])

  const hwPttRef = useRef({
    startTalk,
    stopTalk,
    blocked: false,
  })
  hwPttRef.current = {
    startTalk,
    stopTalk,
    blocked: Boolean(
      introVisible || langPickerOpen || emergencyOpen || sheet || textTrialOpen || billboardMessage || demoRunning,
    ),
  }

  useEffect(() => {
    const onHardwarePtt = (event: Event) => {
      const detail = (event as CustomEvent<{ action?: 'down' | 'up' }>).detail
      if (!detail) return
      if (detail.action === 'down') {
        if (!hwPttRef.current.blocked && !talkRef.current) {
          void hwPttRef.current.startTalk('labour')
        }
      } else if (detail.action === 'up') {
        if (talkRef.current?.side === 'labour') {
          void hwPttRef.current.stopTalk()
        }
      }
    }
    window.addEventListener('vanisetu:hw-ptt', onHardwarePtt)
    return () => window.removeEventListener('vanisetu:hw-ptt', onHardwarePtt)
  }, [])

  useEffect(() => {
    if (!nativeApp) return
    void SplashScreen.hide().catch(() => undefined)
  }, [nativeApp])

  useEffect(() => {
    if (!nativeApp) return
    let disposed = false
    let handle: { remove: () => Promise<void> } | null = null
    void CapacitorApp.addListener('backButton', () => {
      if (textTrialOpen) {
        setTextTrialOpen(false)
        return
      }
      if (langPickerOpen) {
        setLangPickerOpen(false)
        if (introVisible) setIntroVisible(false)
        return
      }
      if (introVisible) {
        setIntroVisible(false)
        return
      }
      if (billboardMessage) {
        setBillboardMessage(null)
        return
      }
      if (emergencyOpen) {
        setEmergencyOpen(false)
        return
      }
      if (sheet) {
        setSheet(null)
        return
      }
      if (talkRef.current) {
        cancelActiveTalk()
        return
      }
      if (demoRunning) {
        stopDemo(false)
        return
      }
      void CapacitorApp.exitApp()
    }).then((listener) => {
      if (disposed) void listener.remove()
      else handle = listener
    })
    return () => {
      disposed = true
      if (handle) void handle.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativeApp, textTrialOpen, emergencyOpen, sheet, demoRunning, billboardMessage, langPickerOpen, introVisible])

  const talkDisabled = demoRunning || Boolean(processingSide) || emergencyOpen || introVisible || langPickerOpen

  const openIntroLangPicker = useCallback(() => {
    setLangPickerOpen(true)
  }, [])

  const exploreIntroVoices = useCallback(() => {
    setLangPickerOpen(true)
    if (tts.isSupported()) void tts.speak(UI_STRINGS[uiLang].emptyHeadline, uiLang)
  }, [uiLang])

  const chatFeed = (
    <ChatFeed
      messages={messages}
      savedPhrases={savedPhrases}
      workerLang={workerLang}
      localLang={localLang}
      uiLang={uiLang}
      interim={interim}
      processingSide={processingSide}
      speakingId={speakingId}
      demoLabel={demo?.title ?? null}
      demoTurn={demo ? { current: demo.current, total: demo.total } : null}
      wisprReady={wisprReady}
      aiReady={aiReady}
      needsOnboarding={needsOnboarding}
      onReplay={(message) => void speakMessage(message)}
      onStopSpeech={stopSpeaking}
      onFeedback={handleFeedback}
      onClear={handleClearChat}
      onOpenGuides={openGuides}
      onOpenSettings={requestSettings}
      onOpenSimulate={openSimulate}
      onStopDemo={() => stopDemo()}
      onQuickPhrase={handleGuidePick}
      onSpeakWelcome={handleSpeakWelcome}
      onShowBillboard={(message) => setBillboardMessage(message)}
      onQuickReply={handleQuickReply}
      onConfirmSuggestion={handleConfirmSuggestion}
      onOpenShiftLog={() => {
        dismissToast()
        setSheet('shift-log')
      }}
      onOpenMeetingAgent={() => {
        dismissToast()
        openMeetingAgent()
      }}
      onOpenSpeechInspector={openSpeechInspector}
      onToggleSavedPhrase={handleToggleSavedPhrase}
      onOpenUiLang={openUiLangPicker}
    />
  )

  const anyOverlayOpen =
    introVisible || langPickerOpen || emergencyOpen || Boolean(sheet) || Boolean(billboardMessage)

  return (
    <div className={`app-shell ${flipped ? 'table-mode' : 'handheld-mode'}`}>
      <div className="app-workspace" inert={anyOverlayOpen || undefined}>
        <a className="skip-link" href="#talk-dock">
          {UI_EXTRA[uiLang].skipToTalk}
        </a>
        <h1 className="sr-only">VaniSetu — Real-time voice translator for Indian job sites</h1>
        <Header
          demoRunning={demoRunning}
          flipped={flipped}
          uiLang={uiLang}
          onToggleFlip={toggleFlip}
          onSimulate={openSimulate}
          onStopDemo={() => stopDemo()}
          onGuides={openGuides}
          onEmergency={openEmergency}
          onSettings={openSettings}
          onSettingsTap={requestSettings}
          onOpenUiLang={openUiLangPicker}
        />

        <main className="app-stage" aria-label="VaniSetu voice walkie-talkie">
          {flipped ? (
            <>
              <div className="local-flip-wrap is-flipped">
                <TalkZone
                  side="local"
                  lang={localLang}
                  targetLang={workerLang}
                  uiLang={uiLang}
                  flipped={flipped}
                  listening={listeningSide === 'local'}
                  processing={processingSide === 'local'}
                  disabled={talkDisabled}
                  demoActive={demoRunning && demo?.side === 'local'}
                  interim={listeningSide === 'local' ? interim?.text ?? '' : ''}
                  micError={micError}
                  wisprReady={wisprReady}
                  onLangChange={changeLocalLang}
                  onStart={() => void startTalk('local')}
                  onStop={() => void stopTalk()}
                />
              </div>
              {chatFeed}
              <TalkZone
                side="labour"
                lang={workerLang}
                targetLang={localLang}
                uiLang={uiLang}
                flipped={flipped}
                listening={listeningSide === 'labour'}
                processing={processingSide === 'labour'}
                disabled={talkDisabled}
                demoActive={demoRunning && demo?.side === 'labour'}
                interim={listeningSide === 'labour' ? interim?.text ?? '' : ''}
                micError={micError}
                wisprReady={wisprReady}
                onLangChange={changeWorkerLang}
                onStart={() => void startTalk('labour')}
                onStop={() => void stopTalk()}
              />
            </>
          ) : (
            <>
              {chatFeed}
              <VoiceDock
                workerLang={workerLang}
                localLang={localLang}
                uiLang={uiLang}
                listeningSide={listeningSide}
                processingSide={processingSide}
                demoSide={demo?.side ?? null}
                interim={interim}
                disabled={talkDisabled}
                wisprReady={wisprReady}
                onWorkerLangChange={changeWorkerLang}
                onLocalLangChange={changeLocalLang}
                onStart={(side) => void startTalk(side)}
                onStop={() => void stopTalk()}
              />
            </>
          )}
        </main>
      </div>

      <TextTrialPopup
        open={textTrialOpen}
        suspended={introVisible || langPickerOpen || emergencyOpen || Boolean(sheet)}
        workerLang={workerLang}
        localLang={localLang}
        onOpenChange={setTextTrialOpen}
        onRun={handleTextTrial}
      />

      <Toast toast={toast} onClose={dismissToast} />

      <IntroStage
        open={introVisible}
        uiLang={uiLang}
        workerLang={workerLang}
        localLang={localLang}
        suppressAutoPrompt={langPickerOpen}
        replaySignal={introReplaySignal}
        onStartSpeaking={openIntroLangPicker}
        onExploreVoices={exploreIntroVoices}
        onAutoPromptLang={openIntroLangPicker}
      />

      <IntroLanguageModal
        open={langPickerOpen}
        uiLang={uiLang}
        onSelectLang={handleSelectUiLang}
        onClose={handleCloseLangPicker}
        onReplayIntro={handleReplayIntro}
      />

      <Suspense fallback={null}>
        {mountedModals.guides && (
          <GuidesSheet
            open={sheet === 'guides'}
            workerLang={workerLang}
            localLang={localLang}
            uiLang={uiLang}
            savedPhrases={savedPhrases}
            onlineAiAvailable={aiReady}
            offline={offline}
            onClose={() => setSheet(null)}
            onPick={handleGuidePick}
            onToggleFavorite={handleToggleGuideFavorite}
            onToggleSavedFavorite={handleToggleSavedFavorite}
            onRemoveSavedPhrase={handleRemoveSavedPhrase}
            onTranslateAndSave={handleTranslateAndSave}
          />
        )}

        {mountedModals.settings && (
          <SettingsDrawer
            open={sheet === 'settings'}
            settings={settings}
            serverCaps={serverCaps}
            theme={theme}
            workerLang={workerLang}
            localLang={localLang}
            uiLang={uiLang}
            onClose={() => setSheet(null)}
            onSave={handleSaveSettings}
            onThemeChange={setTheme}
            onOpenUiLang={openUiLangPicker}
            onClearChat={handleClearChat}
            onTestServerProviders={testServerProviders}
          />
        )}

        {mountedModals.simulate && (
          <SimulateModal
            open={sheet === 'simulate'}
            onClose={() => setSheet(null)}
            onRun={(sample) => void runSample(sample)}
            onRunWisprBeat={() => void runWisprDemoBeat()}
          />
        )}

        {mountedModals.emergency && (
          <EmergencyOverlay
            open={emergencyOpen}
            workerLang={workerLang}
            localLang={localLang}
            uiLang={uiLang}
            onClose={() => setEmergencyOpen(false)}
            onLangChange={changeLocalLang}
          />
        )}

        {mountedModals.billboard && (
          <BillboardModal
            message={billboardMessage}
            speaking={Boolean(billboardMessage && billboardMessage.id === speakingId)}
            onClose={() => setBillboardMessage(null)}
            onReplay={(message) => void speakMessage(message)}
          />
        )}

        {mountedModals.shiftLog && (
          <ShiftLogModal
            open={sheet === 'shift-log'}
            messages={messages}
            workerLang={workerLang}
            uiLang={uiLang}
            onClose={() => setSheet(null)}
            onNotify={showToast}
            onWageStatus={handleWageStatus}
            onCorrectWage={handleWageCorrection}
            onSupervisorAcknowledge={handleWageSupervisorAcknowledge}
          />
        )}

        {mountedModals.meetingAgent && (
          <MeetingAgentModal
            open={sheet === 'meeting-agent'}
            messages={messages}
            onClose={() => setSheet(null)}
            onNotify={showToast}
          />
        )}

        {mountedModals.speechInspector && (
          <SpeechIntelligenceModal
            open={speechInspectorOpen}
            messages={messages}
            offline={offline}
            onlineAiAvailable={aiReady}
            wisprAvailable={wisprReady}
            micCaptureState={micCaptureState}
            audioActivity={audioActivity}
            onClose={() => setSpeechInspectorOpen(false)}
          />
        )}
      </Suspense>
    </div>
  )
}
