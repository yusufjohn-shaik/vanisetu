import { LANGUAGES, type LangCode } from '../data/languages'
import { getMicrophoneStream } from './audio'
import { blobToBase64, encodeWav, resampleTo16k } from './wav'

/**
 * Wispr Flow Voice API.
 *
 * REST is used instead of the WebSocket because a walkie-talkie turn is a
 * single short push-to-talk clip, not an open dictation session. The REST
 * endpoint accepts the whole clip and returns one polished transcript.
 *
 * Docs: https://api-docs.wisprflow.ai/
 */
export const WISPR_ENDPOINT = 'https://platform-api.wisprflow.ai/api/v1/dash/api'

/** Wispr accepts ISO 639-1. Bhojpuri has no 639-1 code, so Hindi is used. */
export const WISPR_LANGUAGE: Record<LangCode, string> = {
  bho: 'hi',
  hin: 'hi',
  ori: 'or',
  ben: 'bn',
  tam: 'ta',
  kan: 'kn',
  mal: 'ml',
  mar: 'mr',
  guj: 'gu',
}

/** Site words that are often misheard, sent as context on every request. */
const SITE_DICTIONARY = [
  'VaniSetu',
  'mistri',
  'thekedar',
  'mazdoor',
  'helmet',
  'scaffold',
  'ration',
  'paisa',
  'haspataal',
  'dawai',
]

interface WisprResponse {
  text?: string
  detail?: string
  body?: { text?: string }
}

function friendlyWisprError(status: number, detail: string): string {
  if (status === 401 || status === 403) return 'the API key was rejected. Check it in Settings.'
  if (status === 413) return 'the recording is too long. Keep a turn under 6 minutes.'
  if (status === 429) return 'the account is over its limit right now. Try again shortly.'
  if (status >= 500) return 'the service is unavailable right now.'
  const clean = detail.replace(/\s+/g, ' ').trim().slice(0, 140)
  return clean || `request failed (${status}).`
}

/** Send one 16 kHz mono WAV clip to Wispr Flow and return the transcript. */
export async function transcribeWithWispr(wav: Blob, lang: LangCode, apiKey: string): Promise<string> {
  const key = apiKey.trim()
  if (!key) throw new Error('No Wispr Flow key saved.')
  if (!wav.size) throw new Error('The recording was empty.')

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 45000)

  try {
    const audio = await blobToBase64(wav)
    const response = await fetch(WISPR_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        audio,
        language: [WISPR_LANGUAGE[lang]],
        context: {
          app: { name: 'VaniSetu', type: 'other' },
          dictionary_context: SITE_DICTIONARY,
        },
      }),
      signal: controller.signal,
    })

    let body: WisprResponse = {}
    try {
      body = (await response.json()) as WisprResponse
    } catch {
      body = {}
    }

    if (!response.ok) {
      throw new Error(friendlyWisprError(response.status, body.detail ?? ''))
    }

    const text = (body.text ?? body.body?.text ?? '').trim()
    if (!text) throw new Error('no words were heard. Hold the button and speak a little closer.')
    return text
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('the request took too long. Check the connection and try again.')
    }
    throw error instanceof Error ? error : new Error('transcription failed.')
  } finally {
    window.clearTimeout(timeout)
  }
}

export interface WisprRecordingHandle {
  stop: () => Promise<Blob | null>
  cancel: () => void
}

/**
 * Record microphone audio straight to 16 kHz PCM.
 *
 * This deliberately does not use MediaRecorder: WebView codec support varies,
 * and Wispr needs WAV anyway. A ScriptProcessor keeps the path identical on
 * Android WebView, Chrome and Safari.
 */
export function startWisprRecording(): WisprRecordingHandle | null {
  const stream = getMicrophoneStream()
  if (!stream) return null

  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null

  let context: AudioContext
  try {
    context = new Ctor({ sampleRate: 16000, latencyHint: 'interactive' })
  } catch {
    try {
      context = new Ctor({ latencyHint: 'interactive' })
    } catch {
      return null
    }
  }

  let source: MediaStreamAudioSourceNode | null = null
  let processor: ScriptProcessorNode | null = null
  let silent: GainNode | null = null
  let chunks: Float32Array[] = []
  let stopped = false
  let closed = false
  let resolveStop: (blob: Blob | null) => void = () => undefined
  const stoppedPromise = new Promise<Blob | null>((resolve) => {
    resolveStop = resolve
  })

  const teardown = async () => {
    if (closed) return
    closed = true
    try {
      if (processor) processor.onaudioprocess = null
      source?.disconnect()
      processor?.disconnect()
      silent?.disconnect()
    } catch {
      // Nodes may already be gone.
    }
    try {
      await context.close()
    } catch {
      // Already closed.
    }
  }

  const finish = async (keep: boolean) => {
    if (stopped) return stoppedPromise
    stopped = true
    const sampleRate = context.sampleRate
    await teardown()
    if (!keep) {
      chunks = []
      resolveStop(null)
      return stoppedPromise
    }
    try {
      const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
      if (total === 0) {
        resolveStop(null)
        return stoppedPromise
      }
      const joined = new Float32Array(total)
      let offset = 0
      for (const chunk of chunks) {
        joined.set(chunk, offset)
        offset += chunk.length
      }
      chunks = []
      const resampled = await resampleTo16k(joined, sampleRate)
      resolveStop(encodeWav(resampled, 16000))
    } catch {
      resolveStop(null)
    }
    return stoppedPromise
  }

  try {
    source = context.createMediaStreamSource(stream)
    processor = context.createScriptProcessor(4096, 1, 1)
    silent = context.createGain()
    silent.gain.value = 0
    processor.onaudioprocess = (event) => {
      if (stopped) return
      const input = event.inputBuffer.getChannelData(0)
      // Copy: the event buffer is reused by the audio thread.
      chunks.push(new Float32Array(input))
    }
    source.connect(processor)
    processor.connect(silent)
    silent.connect(context.destination)
    void context.resume()
  } catch {
    void teardown()
    return null
  }

  return {
    stop: () => finish(true),
    cancel: () => {
      void finish(false)
    },
  }
}

/** Used by Settings copy so the label always matches the real locale. */
export const WISPR_LANGUAGE_LABEL = (lang: LangCode) =>
  `${LANGUAGES[lang].name} (${WISPR_LANGUAGE[lang]})`
