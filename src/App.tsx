import { useEffect, useRef, useState } from 'react'
import { Header } from './components/Header'
import { TalkZone } from './components/TalkZone'
import { TableDivider } from './components/TableDivider'
import { ChatFeed } from './components/ChatFeed'
import { GuidesSheet } from './components/GuidesSheet'
import { SettingsDrawer } from './components/SettingsDrawer'
import { SimulateModal } from './components/SimulateModal'
import { EmergencyOverlay } from './components/EmergencyOverlay'
import { Toast, type ToastData } from './components/Toast'
import { LANGUAGES, type LangCode, type Side } from './data/languages'
import type { SampleConversation } from './data/samples'
import { scenarioTranslation, translate, type ApiSettings, type TranslationResult } from './lib/translate'
import type { ChatMessage, MessageOrigin } from './lib/chat'
import {
  isDeviceRecognitionSupported,
  startDeviceRecognition,
  startRecording,
  transcribeWithWhisper,
  type RecognitionHandle,
  type RecordingHandle,
} from './lib/recognition'
import { isNativeApp } from './lib/platform'
import { startWisprRecording, transcribeWithWispr, type WisprRecordingHandle } from './lib/wispr'
import { blobToWav16k } from './lib/wav'
import { playConfirmTone, startMicrophone, stopAlarm, stopMicrophone, vibrate } from './lib/audio'
import { tts } from './lib/tts'
import { App as CapacitorApp } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'
import {
  loadFeedback,
  loadPrefs,
  loadSettings,
  saveFeedback,
  savePrefs,
  saveSettings,
} from './lib/storage'

type SheetName = 'guides' | 'settings' | 'simulate' | null

interface TalkSession {
  turnId: number
  side: Side
  sourceLang: LangCode
  recognition: RecognitionHandle
  recorder: RecordingHandle | null
  wisprRecorder: WisprRecordingHandle | null
  startedAt: number
  errorShown: boolean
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
  const [flipped, setFlipped] = useState(initialPrefs.flipped)
  const [settings, setSettings] = useState<ApiSettings>(loadSettings)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [listeningSide, setListeningSide] = useState<Side | null>(null)
  const [processingSide, setProcessingSide] = useState<Side | null>(null)
  const [interim, setInterim] = useState<{ side: Side; text: string } | null>(null)
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const [micError, setMicError] = useState('')
  const [sheet, setSheet] = useState<SheetName>(null)
  const [emergencyOpen, setEmergencyOpen] = useState(false)
  const [demo, setDemo] = useState<DemoState | null>(null)
  const [toast, setToast] = useState<ToastData | null>(null)

  const talkRef = useRef<TalkSession | null>(null)
  const turnSeqRef = useRef(0)
  const micRequestRef = useRef(0)
  const sampleRunRef = useRef(0)
  const mountedRef = useRef(true)
  const speakingRef = useRef<string | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  const demoRunning = Boolean(demo)
  const aiReady = Boolean(settings.apiKey)
  const wisprReady = Boolean(settings.wisprKey.trim())
  const nativeApp = isNativeApp()

  const showToast = (message: string, tone: ToastData['tone'] = 'info') => {
    if (!mountedRef.current) return
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setToast({ id: Date.now(), message, tone })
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
    }
    return ok
  }

  const pushMessage = (message: ChatMessage) => {
    setMessages((current) => [...current.slice(-49), message])
  }

  const toMessage = (result: TranslationResult, side: Side, origin: MessageOrigin): ChatMessage => ({
    id: uid(),
    side,
    sourceLang: result.sourceLang,
    targetLang: result.targetLang,
    sourceText: result.sourceText,
    translatedText: result.translatedText,
    phonetic: result.phonetic,
    confidence: result.confidence,
    engine: result.engine,
    origin,
    title: result.title,
    category: result.category,
    icon: result.icon,
    createdAt: Date.now(),
    noMatch:
      result.engine === 'offline' &&
      result.sourceLang !== result.targetLang &&
      !result.matchedScenarioId &&
      result.confidence < 0.27,
    apiError: result.apiError,
  })

  const cancelActiveTalk = () => {
    // Invalidate any in-flight turn, including one already translating.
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
    // Wispr needs the microphone to itself: Android's recognizer and a
    // WebAudio capture can fight over the audio input, so device recognition
    // is skipped when a Wispr key is configured.
    const canRecognize = !wisprReady && isDeviceRecognitionSupported()
    const canCapture = wisprReady || Boolean(settings.speechKey)
    if (!canRecognize && !canCapture) {
      showToast(
        'Live speech is not available on this device. Add a Wispr Flow key in Settings, or use the picture guides.',
        'warning',
      )
      return
    }

    stopSpeaking()
    setMicError('')
    setInterim({ side, text: '' })
    setListeningSide(side)
    vibrate(18)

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
    }

    if (canRecognize) {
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
    talkRef.current = session

    const requestId = ++micRequestRef.current
    const analyser = await startMicrophone()
    if (!mountedRef.current) return
    if (micRequestRef.current !== requestId || talkRef.current !== session) {
      if (!talkRef.current) stopMicrophone()
      return
    }

    if (!analyser) {
      setMicError('Voice bars off')
      // Without device recognition there is no other way to capture audio;
      // a Wispr/Whisper key still needs the microphone stream.
      if (!canRecognize) {
        session.recognition.cancel()
        talkRef.current = null
        micRequestRef.current += 1
        setListeningSide(null)
        setInterim(null)
        showToast('Microphone is blocked. Use the picture guides or Simulate Sample Conversation.', 'error')
        return
      }
    } else if (wisprReady) {
      session.wisprRecorder = startWisprRecording()
      if (!session.wisprRecorder) {
        // Fallback: MediaRecorder, converted to WAV after release.
        session.recorder = startRecording()
      }
      if (!session.wisprRecorder && !session.recorder) {
        session.recognition.cancel()
        talkRef.current = null
        micRequestRef.current += 1
        setListeningSide(null)
        setInterim(null)
        showToast('Could not record audio for Wispr Flow. Try the picture guides.', 'error')
        return
      }
    } else if (settings.speechKey) {
      session.recorder = startRecording()
    }
  }

  const stopTalk = async () => {
    const session = talkRef.current
    if (!session) return
    const turnId = session.turnId
    talkRef.current = null
    micRequestRef.current += 1
    setListeningSide(null)
    setInterim(null)
    setProcessingSide(session.side)

    const recognitionPromise = session.recognition.stop()
    // Stop the WAV capture immediately, in parallel with MediaRecorder.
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
    let wisprError = ''
    if (wisprReady) {
      if (!wav) {
        wisprError = 'no audio was captured.'
      } else {
        try {
          wisprText = await transcribeWithWispr(wav, session.sourceLang, settings.wisprKey)
        } catch (error) {
          wisprError = error instanceof Error ? error.message : 'transcription failed.'
        }
      }
    }

    let whisperText: string | null = null
    let whisperError = ''
    const fallbackAudio = wav ?? blob
    if (!wisprText && fallbackAudio && settings.speechKey) {
      try {
        whisperText = await transcribeWithWhisper(fallbackAudio, session.sourceLang, settings)
      } catch (error) {
        whisperError = error instanceof Error ? error.message : 'Speech API failed.'
      }
    }

    let recognitionResult: { transcript: string; error?: string } = { transcript: '' }
    try {
      recognitionResult = await recognitionPromise
    } catch {
      recognitionResult = { transcript: '', error: 'recognition-failed' }
    }

    if (!mountedRef.current || turnSeqRef.current !== turnId) return

    const transcript = (wisprText || whisperText || recognitionResult.transcript || '').trim()
    const duration = Date.now() - session.startedAt

    if (!transcript) {
      setProcessingSide(null)
      if (wisprError) {
        showToast(
          `Wispr Flow: ${wisprError}${whisperError ? ` Speech API: ${whisperError}` : ''} Use the picture guides if this repeats.`,
          'warning',
        )
      } else if (whisperError) {
        showToast(`Speech API: ${whisperError} Use the picture guides if this repeats.`, 'warning')
      } else if (duration < 450) {
        showToast('Hold the button while you speak, then release to translate.', 'info')
      } else if (!session.errorShown) {
        showToast('No words were heard. Hold the button, speak clearly, then release. You can also tap a picture guide.', 'warning')
      }
      return
    }

    const targetLang = session.side === 'labour' ? localLang : workerLang
    try {
      const result = await translate(transcript, session.sourceLang, targetLang, settings)
      if (!mountedRef.current || turnSeqRef.current !== turnId) return
      const message = toMessage(result, session.side, 'voice')
      pushMessage(message)
      setProcessingSide(null)
      playConfirmTone()
      vibrate(12)
      if (result.apiError) {
        showToast(`AI unavailable: ${result.apiError} The offline phrasebook was used.`, 'warning')
      } else if (message.noMatch) {
        showToast('No exact match — showing the closest meaning. For urgent needs, tap a picture guide.', 'info')
      }
      void speakMessage(message)
    } catch {
      if (!mountedRef.current || turnSeqRef.current !== turnId) return
      setProcessingSide(null)
      showToast('Could not translate that. Please try again or tap a picture guide.', 'error')
    }
  }

  const changeWorkerLang = (lang: LangCode) => {
    if (talkRef.current || processingSide || demoRunning) return
    setWorkerLang(lang)
  }

  const changeLocalLang = (lang: LangCode) => {
    if (talkRef.current || processingSide || demoRunning) return
    setLocalLang(lang)
  }

  const handleFeedback = (id: string, value: 'up' | 'down') => {
    setMessages((current) => current.map((message) => (message.id === id ? { ...message, feedback: value } : message)))
    const counts = loadFeedback()
    counts[value] += 1
    saveFeedback(counts)
    showToast(
      value === 'up'
        ? 'Thank you — marked as understood.'
        : 'Thank you. Try a picture guide or a simpler phrase next time.',
      value === 'up' ? 'success' : 'info',
    )
  }

  const handleClearChat = () => {
    cancelActiveTalk()
    if (demoRunning) stopDemo(false)
    stopSpeaking()
    setMessages([])
    showToast('Conversation cleared.', 'info')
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

  const openSimulate = () => {
    dismissToast()
    cancelActiveTalk()
    if (demoRunning) stopDemo(false)
    stopSpeaking()
    setSheet('simulate')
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
    const message = toMessage(result, 'labour', 'guide')
    pushMessage(message)
    playConfirmTone()
    void speakMessage(message)
  }

  const handleTextTrial = async (text: string) => {
    const turnId = ++turnSeqRef.current
    setSheet(null)
    stopSpeaking()
    setProcessingSide('labour')
    try {
      const result = await translate(text, workerLang, localLang, settings)
      if (!mountedRef.current || turnSeqRef.current !== turnId) return
      const message = toMessage(result, 'labour', 'text')
      pushMessage(message)
      setProcessingSide(null)
      if (result.apiError) showToast(`AI unavailable: ${result.apiError} Offline meaning used.`, 'warning')
      else if (message.noMatch) showToast('No exact match — showing the closest meaning. Try a picture guide.', 'info')
      void speakMessage(message)
    } catch {
      if (!mountedRef.current || turnSeqRef.current !== turnId) return
      setProcessingSide(null)
      showToast('Could not translate the text. Please try again.', 'error')
    }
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
      // Keep the visible zones in step with the language of the current turn.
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

  const toggleFlip = () => {
    if (talkRef.current || processingSide) {
      showToast('Finish the current voice turn before flipping the table side.', 'info')
      return
    }
    setFlipped((value) => !value)
  }

  useEffect(() => {
    savePrefs({ workerLang, localLang, flipped })
  }, [workerLang, localLang, flipped])

  useEffect(() => {
    const modalOpen = Boolean(sheet) || emergencyOpen
    document.body.classList.toggle('modal-open', modalOpen)
    return () => document.body.classList.remove('modal-open')
  }, [sheet, emergencyOpen])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      sampleRunRef.current += 1
      micRequestRef.current += 1
      talkRef.current?.recognition.cancel()
      talkRef.current?.recorder?.cancel()
      talkRef.current?.wisprRecorder?.cancel()
      stopMicrophone()
      stopAlarm()
      tts.stop()
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!nativeApp) return
    void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined)
    void StatusBar.setBackgroundColor({ color: '#0F172A' }).catch(() => undefined)
    void SplashScreen.hide().catch(() => undefined)
  }, [nativeApp])

  useEffect(() => {
    if (!nativeApp) return
    let disposed = false
    let handle: { remove: () => Promise<void> } | null = null
    void CapacitorApp.addListener('backButton', () => {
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
    // The listener needs the current overlay/demo state, so re-register with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativeApp, emergencyOpen, sheet, demoRunning])

  const localZone = (
    <TalkZone
      side="local"
      lang={localLang}
      targetLang={workerLang}
      listening={listeningSide === 'local'}
      processing={processingSide === 'local'}
      disabled={demoRunning || Boolean(processingSide) || emergencyOpen}
      demoActive={demoRunning && demo?.side === 'local'}
      interim={listeningSide === 'local' ? interim?.text ?? '' : ''}
      micError={micError}
      onLangChange={changeLocalLang}
      onStart={() => void startTalk('local')}
      onStop={() => void stopTalk()}
    />
  )

  const labourZone = (
    <TalkZone
      side="labour"
      lang={workerLang}
      targetLang={localLang}
      listening={listeningSide === 'labour'}
      processing={processingSide === 'labour'}
      disabled={demoRunning || Boolean(processingSide) || emergencyOpen}
      demoActive={demoRunning && demo?.side === 'labour'}
      interim={listeningSide === 'labour' ? interim?.text ?? '' : ''}
      micError={micError}
      onLangChange={changeWorkerLang}
      onStart={() => void startTalk('labour')}
      onStop={() => void stopTalk()}
    />
  )

  return (
    <div className={`app-shell ${flipped ? 'table-mode' : ''}`}>
      <Header
        demoRunning={demoRunning}
        aiReady={aiReady}
        onSimulate={openSimulate}
        onStopDemo={() => stopDemo()}
        onGuides={openGuides}
        onEmergency={openEmergency}
        onSettings={openSettings}
      />

      <main className="app-stage" aria-label="VaniSetu voice walkie-talkie">
        <div className={`local-flip-wrap ${flipped ? 'is-flipped' : ''}`}>{localZone}</div>
        <TableDivider flipped={flipped} onToggle={toggleFlip} />
        <ChatFeed
          messages={messages}
          interim={interim}
          processingSide={processingSide}
          speakingId={speakingId}
          demoLabel={demo?.title ?? null}
          demoTurn={demo ? { current: demo.current, total: demo.total } : null}
          onReplay={(message) => void speakMessage(message)}
          onStopSpeech={stopSpeaking}
          onFeedback={handleFeedback}
          onClear={handleClearChat}
          onOpenGuides={openGuides}
          onOpenSimulate={openSimulate}
          onStopDemo={() => stopDemo()}
        />
        {labourZone}
      </main>

      <Toast toast={toast} onClose={dismissToast} />

      <GuidesSheet
        open={sheet === 'guides'}
        workerLang={workerLang}
        localLang={localLang}
        onClose={() => setSheet(null)}
        onPick={handleGuidePick}
      />

      <SettingsDrawer
        open={sheet === 'settings'}
        settings={settings}
        workerLang={workerLang}
        localLang={localLang}
        onClose={() => setSheet(null)}
        onSave={handleSaveSettings}
        onTextTrial={handleTextTrial}
        onClearChat={handleClearChat}
      />

      <SimulateModal
        open={sheet === 'simulate'}
        onClose={() => setSheet(null)}
        onRun={(sample) => void runSample(sample)}
      />

      <EmergencyOverlay
        open={emergencyOpen}
        workerLang={workerLang}
        localLang={localLang}
        onClose={() => setEmergencyOpen(false)}
        onLangChange={changeLocalLang}
      />
    </div>
  )
}
