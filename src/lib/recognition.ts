import type { PluginListenerHandle } from '@capacitor/core'
import { SpeechRecognition as NativeSpeechRecognition } from '@capacitor-community/speech-recognition'
import type { LangCode } from '../data/languages'
import type { SpeechRecognition } from '../types/speech'
import type { ApiSettings } from './translate'
import { getMicrophoneStream } from './audio'
import { isDeviceOffline, isNativeApp } from './platform'
import { blobToBase64 } from './wav'

const WHISPER_TIMEOUT_MS = 8000

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': 'Microphone permission is blocked. Allow the microphone in your browser, or use the picture guides and Simulate button.',
  'service-not-allowed': 'Speech recognition is blocked on this browser. Try Chrome, or use the picture guides.',
  'audio-capture': 'No microphone was found. You can still use the picture guides and Simulate button.',
  'language-not-supported': 'This language is not available for speech recognition on this device. Try Hindi or use the guides.',
  network: 'Speech recognition needs an internet connection. You can still use the picture guides.',
  'no-speech': 'No speech was heard. Hold the button and speak a little closer to the phone.',
  aborted: '',
  'bad-grammar': 'Speech recognition could not understand. Please try again.',
}

function friendlyError(code: string): string {
  return ERROR_MESSAGES[code] ?? `Speech recognition error: ${code}`
}

export interface RecognitionCallbacks {
  onInterim?: (text: string) => void
  onStart?: () => void
  onError?: (message: string) => void
}

export interface RecognitionHandle {
  stop: () => Promise<{ transcript: string; error?: string }>
  cancel: () => void
  supported: boolean
}

export function getRecognitionConstructor(): (new () => SpeechRecognition) | null {
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null
}

/** The app can listen with the Android recognizer or with Web Speech. */
export function isDeviceRecognitionSupported(): boolean {
  return isNativeApp() || Boolean(getRecognitionConstructor())
}

// The plugin crosses the Capacitor bridge for every call, so a granted
// permission and a working engine are remembered after the first turn instead
// of being asked again on each push-to-talk press.
let nativePermissionGranted = false
let nativeEngineAvailable = false

const NATIVE_ERROR_MESSAGES: Array<[RegExp, string]> = [
  [
    /permission|not allowed|insufficient/i,
    'Microphone permission is blocked. Allow the microphone in Android settings, or use the picture guides.',
  ],
  [
    /network|server|connect|internet/i,
    'Speech recognition needs an internet connection. You can still use the picture guides.',
  ],
  [/busy|resources/i, 'Speech recognition is busy. Wait a second and hold the button again.'],
  [
    /language|not supported|unavailable/i,
    'This language is not available for speech recognition on this device. Try Hindi or use the guides.',
  ],
  [
    /cannot record|is recording|recognizer.*busy|busy.*recognizer|insufficient resources/i,
    'The phone speech service was busy. Wait a second and hold the button again.',
  ],
]

function friendlyNativeError(raw: string): string {
  if (/no match|no speech|speech timeout|ERROR_NO_MATCH|ERROR_SPEECH_TIMEOUT/i.test(raw)) return ''
  for (const [pattern, message] of NATIVE_ERROR_MESSAGES) {
    if (pattern.test(raw)) return message
  }
  return `Device speech recognition failed: ${raw.slice(0, 120)}`
}

/**
 * Android's SpeechRecognizer. The plugin streams partial hypotheses and then
 * emits Google's rescored final match in onResults after onEndOfSpeech.
 * While the button stays held, finished segments or idle pauses restart
 * seamlessly (matching Web Speech's continuous mode), and on release we wait
 * for the final rescored result before resolving.
 */
export function startNativeRecognition(
  locale: string,
  callbacks: RecognitionCallbacks,
  fallbackLocale?: string,
): RecognitionHandle {
  const segments: string[] = []
  let currentSegment = ''
  let activeLocale = locale
  let allowLocaleFallback = Boolean(fallbackLocale)
  let errorCode = ''
  let stopped = false
  let cancelled = false
  let settled = false
  let sawEndOfSpeech = false
  let busyRetries = 0
  let restartCount = 0
  let listeners: PluginListenerHandle[] = []
  let finishTimer: number | null = null
  let restartTimer: number | null = null
  let resolvePromise: (value: { transcript: string; error?: string }) => void = () => undefined
  const promise = new Promise<{ transcript: string; error?: string }>((resolve) => {
    resolvePromise = resolve
  })

  const combinedTranscript = () =>
    [...segments, currentSegment]
      .filter((part) => part.trim())
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()

  const commitCurrentSegment = () => {
    const clean = currentSegment.trim()
    if (!clean) return
    segments.push(clean)
    currentSegment = ''
  }

  const clearFinishTimer = () => {
    if (finishTimer) window.clearTimeout(finishTimer)
    finishTimer = null
  }

  const clearRestartTimer = () => {
    if (restartTimer) window.clearTimeout(restartTimer)
    restartTimer = null
  }

  const removeListeners = async () => {
    const current = listeners
    listeners = []
    await Promise.all(current.map((handle) => handle.remove().catch(() => undefined)))
  }

  const finish = () => {
    if (settled) return
    settled = true
    clearFinishTimer()
    clearRestartTimer()
    void removeListeners()
    resolvePromise({ transcript: cancelled ? '' : combinedTranscript(), error: errorCode || undefined })
  }

  const armFinish = (delay: number) => {
    clearFinishTimer()
    finishTimer = window.setTimeout(finish, delay)
  }

  const stopEngine = async () => {
    try {
      await NativeSpeechRecognition.stop()
    } catch {
      // Already stopped or not started yet.
    }
  }

  const addListener = async (handle: PluginListenerHandle) => {
    if (settled) {
      await handle.remove().catch(() => undefined)
      return
    }
    listeners.push(handle)
  }

  const scheduleRestart = (delayMs: number) => {
    clearRestartTimer()
    if (stopped || cancelled || settled || restartCount >= 12) return
    restartTimer = window.setTimeout(() => {
      restartTimer = null
      if (stopped || cancelled || settled) return
      restartCount += 1
      commitCurrentSegment()
      sawEndOfSpeech = false
      void begin(activeLocale, allowLocaleFallback)
    }, delayMs)
  }

  const ensureListeners = async () => {
    if (listeners.length > 0) return
    await addListener(
      await NativeSpeechRecognition.addListener('partialResults', (data) => {
        const text = data?.matches?.find((match) => match.trim())?.trim() ?? ''
        if (!text) return
        currentSegment = text
        callbacks.onInterim?.(combinedTranscript())
        if (stopped) {
          // Once onEndOfSpeech has fired, the next partialResults event is
          // Android's final rescored onResults() payload.
          armFinish(sawEndOfSpeech ? 80 : 900)
        } else if (sawEndOfSpeech && !cancelled) {
          commitCurrentSegment()
          sawEndOfSpeech = false
          scheduleRestart(60)
        }
      }),
    )
    await addListener(
      await NativeSpeechRecognition.addListener('listeningState', (state) => {
        if (state?.status === 'started') {
          sawEndOfSpeech = false
          callbacks.onStart?.()
        } else if (state?.status === 'stopped') {
          sawEndOfSpeech = true
          if (!stopped && !cancelled) {
            // Give onResults() ~280ms to deliver the final segment text before
            // restarting continuous capture while the user is still holding.
            scheduleRestart(280)
          }
        }
      }),
    )
  }

  const begin = async (language: string, allowFallback: boolean) => {
    clearRestartTimer()
    if (cancelled || stopped || settled) {
      finish()
      return
    }
    try {
      if (!nativePermissionGranted) {
        const permission = await NativeSpeechRecognition.requestPermissions()
        if (cancelled || stopped || settled) {
          finish()
          return
        }
        if (permission.speechRecognition !== 'granted') {
          errorCode = 'not-allowed'
          callbacks.onError?.('Microphone permission is blocked. Allow it in Android settings, or use the picture guides.')
          finish()
          return
        }
        nativePermissionGranted = true
      }

      if (!nativeEngineAvailable) {
        const availability = await NativeSpeechRecognition.available()
        if (!availability.available) {
          errorCode = 'service-not-allowed'
          callbacks.onError?.(
            'Speech recognition is not available on this phone. Add a Wispr Flow key in Settings, or use the picture guides.',
          )
          finish()
          return
        }
        nativeEngineAvailable = true
      }

      await ensureListeners()

      if (cancelled || stopped || settled) {
        await stopEngine()
        finish()
        return
      }

      sawEndOfSpeech = false
      const result = await NativeSpeechRecognition.start({
        language,
        maxResults: 5,
        partialResults: true,
        popup: false,
      })
      callbacks.onStart?.()
      // With partialResults the plugin resolves start() without a result.
      const match = result?.matches?.find((item) => item.trim())?.trim()
      if (match) {
        currentSegment = match
        callbacks.onInterim?.(combinedTranscript())
      }
      if (stopped) {
        await stopEngine()
        armFinish(1400)
      }
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error)
      // Android can still report the recognizer as busy for a moment after the
      // previous turn. Release everything and try again before failing.
      if (busyRetries < 2 && /cannot record|is recording|busy|insufficient resources/i.test(raw)) {
        busyRetries += 1
        await stopEngine()
        await new Promise((resolve) => window.setTimeout(resolve, 320))
        if (!cancelled && !stopped && !settled) {
          await begin(language, allowFallback)
          return
        }
      }
      if (allowFallback && fallbackLocale && /language|not supported|unavailable/i.test(raw)) {
        activeLocale = fallbackLocale
        allowLocaleFallback = false
        await begin(fallbackLocale, false)
        return
      }
      if (!stopped && !cancelled && !settled && /no match|no speech|speech timeout|ERROR_NO_MATCH|ERROR_SPEECH_TIMEOUT/i.test(raw)) {
        scheduleRestart(140)
        return
      }
      const message = friendlyNativeError(raw)
      if (message) {
        errorCode = 'native-failed'
        callbacks.onError?.(message)
      } else {
        errorCode = 'no-speech'
      }
      finish()
    }
  }

  void begin(locale, allowLocaleFallback)

  return {
    supported: true,
    stop: () => {
      if (settled) return promise
      stopped = true
      clearRestartTimer()
      // Wait for Google's final rescored onResults() after stopListening(),
      // matching Web Speech's ~1.2-1.4s finalization window.
      void stopEngine().finally(() => armFinish(1400))
      return promise
    },
    cancel: () => {
      if (settled) return
      cancelled = true
      stopped = true
      clearRestartTimer()
      void stopEngine()
      finish()
    },
  }
}

/** Choose the Android recognizer in the app shell, Web Speech in a browser. */
export function startDeviceRecognition(
  locale: string,
  callbacks: RecognitionCallbacks,
  fallbackLocale?: string,
): RecognitionHandle {
  if (isNativeApp()) return startNativeRecognition(locale, callbacks, fallbackLocale)
  return startRecognition(locale, callbacks, fallbackLocale)
}

export function startRecognition(
  locale: string,
  callbacks: RecognitionCallbacks,
  fallbackLocale?: string,
): RecognitionHandle {
  const Constructor = getRecognitionConstructor()
  if (!Constructor) {
    callbacks.onError?.('Live speech recognition is not available in this browser. Use the picture guides, or add a speech API key in Settings.')
    return {
      supported: false,
      stop: async () => ({ transcript: '', error: 'unsupported' }),
      cancel: () => undefined,
    }
  }

  let recognition: SpeechRecognition | null = null
  let finalText = ''
  let interimText = ''
  let errorCode = ''
  let settled = false
  let stopped = false
  let retriedLocale = false
  let endTimer: number | null = null
  let resolvePromise: (value: { transcript: string; error?: string }) => void = () => undefined
  const promise = new Promise<{ transcript: string; error?: string }>((resolve) => {
    resolvePromise = resolve
  })

  const finish = () => {
    if (settled) return
    settled = true
    if (endTimer) window.clearTimeout(endTimer)
    const transcript = `${finalText} ${interimText}`.replace(/\s+/g, ' ').trim()
    resolvePromise({ transcript, error: errorCode || undefined })
  }

  const armEndTimer = (delay: number) => {
    if (endTimer) window.clearTimeout(endTimer)
    endTimer = window.setTimeout(finish, delay)
  }

  const wire = (instance: SpeechRecognition, language = locale) => {
    instance.lang = language
    instance.continuous = true
    instance.interimResults = true
    instance.maxAlternatives = 1
    instance.onstart = () => callbacks.onStart?.()
    instance.onresult = (event) => {
      let interim = ''
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        const transcript = result[0]?.transcript ?? ''
        if (result.isFinal) finalText += ` ${transcript}`
        else interim += transcript
      }
      interimText = interim
      const preview = `${finalText} ${interim}`.replace(/\s+/g, ' ').trim()
      callbacks.onInterim?.(preview)
      armEndTimer(7000)
    }
    instance.onerror = (event) => {
      const code = event.error
      if (code === 'aborted' && stopped) {
        finish()
        return
      }
      if (code === 'language-not-supported' && fallbackLocale && !retriedLocale) {
        retriedLocale = true
        try {
          instance.abort()
        } catch {
          // Ignore.
        }
        window.setTimeout(() => {
          const next = new Constructor()
          recognition = next
          wire(next, fallbackLocale)
          try {
            next.start()
          } catch {
            errorCode = 'speech-start-failed'
            callbacks.onError?.('Could not start speech recognition. Please try again.')
            finish()
          }
        }, 60)
        return
      }
      errorCode = code
      if (code !== 'no-speech') callbacks.onError?.(friendlyError(code))
      finish()
    }
    instance.onend = () => {
      armEndTimer(120)
    }
  }

  const startInstance = () => {
    const instance = new Constructor()
    recognition = instance
    wire(instance)
    try {
      instance.start()
      armEndTimer(20000)
    } catch {
      errorCode = 'speech-start-failed'
      callbacks.onError?.('Could not start speech recognition. Please try again.')
      finish()
    }
  }

  startInstance()

  return {
    supported: true,
    stop: () => {
      if (stopped) return promise
      stopped = true
      try {
        recognition?.stop()
      } catch {
        // Already stopped.
      }
      armEndTimer(1200)
      return promise
    },
    cancel: () => {
      if (stopped) return
      stopped = true
      errorCode = 'aborted'
      try {
        recognition?.abort()
      } catch {
        // Already stopped.
      }
      finish()
    },
  }
}

const WHISPER_LANGUAGE: Record<LangCode, string> = {
  bho: 'hi',
  hin: 'hi',
  ori: 'or',
  ben: 'bn',
  tam: 'ta',
  tel: 'te',
  kan: 'kn',
  mal: 'ml',
  mar: 'mr',
  guj: 'gu',
  eng: 'en',
}

export async function transcribeWithWhisper(
  blob: Blob,
  lang: LangCode,
  config: ApiSettings,
  useServerProxy = false,
): Promise<string> {
  const key = config.speechKey.trim()
  if (!key && !useServerProxy) throw new Error('No speech key saved.')
  if (isDeviceOffline()) throw new Error('Device is offline.')

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), WHISPER_TIMEOUT_MS)
  try {
    if (!key && useServerProxy) {
      const audio = await blobToBase64(blob)
      const response = await fetch('/api/whisper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio, lang }),
        signal: controller.signal,
      })
      if (!response.ok) throw new Error(`Speech proxy error ${response.status}.`)
      const body = (await response.json()) as { text?: string }
      if (!body.text?.trim()) throw new Error('The speech API heard no words.')
      return body.text.trim()
    }

    const endpoint = /\/audio\/transcriptions\/?$/.test(config.baseUrl.trim())
      ? config.baseUrl.trim()
      : `${config.baseUrl.trim().replace(/\/+$/, '')}/audio/transcriptions`
    const extension = blob.type.includes('wav')
      ? 'wav'
      : blob.type.includes('mp4')
        ? 'm4a'
        : blob.type.includes('ogg')
          ? 'ogg'
          : 'webm'
    const form = new FormData()
    form.append('file', blob, `speech.${extension}`)
    form.append('model', 'whisper-1')
    form.append('language', WHISPER_LANGUAGE[lang])
    form.append('response_format', 'json')
    form.append('temperature', '0')

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`Speech API error ${response.status}.`)
    const body = (await response.json()) as { text?: string }
    if (!body.text?.trim()) throw new Error('The speech API heard no words.')
    return body.text.trim()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('The speech API took too long.')
    }
    throw error instanceof Error ? error : new Error('Speech API transcription failed.')
  } finally {
    window.clearTimeout(timeout)
  }
}

export interface RecordingHandle {
  stop: () => Promise<Blob | null>
  cancel: () => void
}

export function startRecording(): RecordingHandle | null {
  if (typeof MediaRecorder === 'undefined') return null
  const stream = getMicrophoneStream()
  if (!stream) return null
  const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  const mimeType = mimeCandidates.find((candidate) => MediaRecorder.isTypeSupported(candidate))
  let recorder: MediaRecorder
  try {
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  } catch {
    return null
  }
  const chunks: BlobPart[] = []
  let stopped = false
  let resolveStop: (blob: Blob | null) => void = () => undefined
  const stoppedPromise = new Promise<Blob | null>((resolve) => {
    resolveStop = resolve
  })
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  }
  recorder.onstop = () => {
    stopped = true
    const type = recorder.mimeType || mimeType || 'audio/webm'
    resolveStop(chunks.length ? new Blob(chunks, { type }) : null)
  }
  try {
    recorder.start(200)
  } catch {
    return null
  }

  return {
    stop: () => {
      if (!stopped && recorder.state !== 'inactive') {
        try {
          recorder.stop()
        } catch {
          resolveStop(null)
        }
      }
      return stoppedPromise
    },
    cancel: () => {
      if (!stopped && recorder.state !== 'inactive') {
        try {
          recorder.stop()
        } catch {
          resolveStop(null)
        }
      }
      resolveStop(null)
    },
  }
}

export {}
