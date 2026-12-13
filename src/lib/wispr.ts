import { LANGUAGES, type LangCode } from '../data/languages'
import { getMicrophoneStream } from './audio'
import { isDeviceOffline } from './platform'
import { blobToBase64, encodeWav, resampleTo16k } from './wav'

const WISPR_TIMEOUT_MS = 7000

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
  tel: 'te',
  kan: 'kn',
  mal: 'ml',
  mar: 'mr',
  guj: 'gu',
  eng: 'en',
}

/** Site words and Bharat code-mixed terms sent as context on every request. */
export const SITE_DICTIONARY = [
  'VaniSetu',
  'mistri',
  'thekedar',
  'mazdoor',
  'dihadi',
  'overtime',
  'helmet',
  'gloves',
  'harness',
  'scaffold',
  'ration',
  'paisa',
  'salary',
  'UPI',
  'account',
  'haspataal',
  'hospital',
  'ambulance',
  'dawai',
  'bukhar',
  'paracetamol',
] as const

const INDIC_TERM_ALIASES: Array<[RegExp, string]> = [
  [/हेलमेट|தலைக்கவசம்|హెల్మెట్|ಹೆಲ್ಮೆಟ್|ഹെൽമെറ്റ്|હેલ્મેટ/u, 'helmet'],
  [/दिहाड़ी|हाजिरी|மजुरी|मजुरी|મજૂરી|கூலி|కూలి|ಕೂಲಿ|കൂലി/u, 'dihadi'],
  [/ओवरटाइम|ஓவர்\s*டைம்|ఓవర్\s*టైమ్|ఓవర్టైమ్|ಓವರ್ಟೈಮ್|ഓവർടൈം|ओव्हरटाइम|ઓવરટાઈમ/u, 'overtime'],
  [/स्कैफोल्ड|स्कॅफोल्ड|સ્કેફોલ્ડ|పలక|பலகை|ಹಲಗೆ/u, 'scaffold'],
  [/बेल्ट|பெல்ட்|బెల్ట్|ಬೆಲ್ಟ್|ബെൽറ്റ്|બેલ્ટ/u, 'harness'],
  [/दस्ताना|दस्ताने|हातमोजे|க்ளவ்ஸ்|గ్లౌస్|ಗ್ಲೌಸ್|ഗ്ലൗസ്|ગ્લોવ્સ/u, 'gloves'],
  [/पैसा|पइसा|पैसे|रुपये|रुपया|पணம்|பணம்|డబ్బు|రూపాయలు|ಹಣ|പണം|टंका/u, 'paisa'],
  [/राशन|ரேஷன்|రేషన్|ರೇಷನ್|റേഷൻ|રાશન/u, 'ration'],
  [/अस्पताल|हस्पताल|आस्पத்திரி|ஆஸ்பத்திரி|ఆసుపత్రి|హాస్పిటల్|ಆಸ್ಪತ್ರೆ|ആശുപത്രി|दवाखाना|હોસ્પિટલ/u, 'hospital'],
  [/बुखार|ताप|காய்ச்சல்|జ్వరం|ಜ್ವರ|പനി|તાવ/u, 'bukhar'],
  [/दवा|दवाई|गोली|औषध|மருந்து|மாத்திரை|మందు|మాత్ర|ಮದ್ದು|ಮಾತ್ರೆ|മരുന്ന്|દવા/u, 'dawai'],
  [/पेरासिटामोल|పారాసెటమాల్|paracetamol/i, 'paracetamol'],
  [/एम्बुलेंस|అంబులెన్స్|ambulance/i, 'ambulance'],
  [/यूपीआई|యూపీఐ|\bupi\b/i, 'UPI'],
  [/मिस्त्री|మేస్త్రీ|mistri/i, 'mistri'],
  [/ठेकेदार|కాంట్రాక్టర్|thekedar/i, 'thekedar'],
  [/मजदूर|मज़दूर|కార్మికుడు|mazdoor/i, 'mazdoor'],
]

/** Identify Bharat domain & code-switched terms preserved in a transcript. */
export function detectSiteTerms(text: string): string[] {
  const clean = text.trim()
  if (!clean) return []
  const lower = clean.toLowerCase()
  const found: string[] = []
  const add = (term: string) => {
    if (!found.includes(term)) found.push(term)
  }

  for (const term of SITE_DICTIONARY) {
    if (term === 'VaniSetu') continue
    if (new RegExp(`\\b${term.toLowerCase()}\\b`, 'i').test(lower)) {
      add(term)
    }
  }
  for (const [pattern, canonical] of INDIC_TERM_ALIASES) {
    if (pattern.test(clean)) add(canonical)
  }
  return found.slice(0, 4)
}

interface WisprResponse {
  text?: string
  detected_language?: string
  confidence?: number
  detail?: string
  body?: { text?: string }
}

export interface WisprTranscript {
  text: string
  detectedLanguage?: string
  confidence?: number
}

function friendlyWisprError(status: number, detail: string): string {
  if (status === 401 || status === 403) return 'the API key was rejected. Check it in Settings.'
  if (status === 413) return 'the recording is too long. Keep a turn under 6 minutes.'
  if (status === 429) return 'the account is over its limit right now. Try again shortly.'
  if (status >= 500) return 'the service is unavailable right now.'
  const clean = detail.replace(/\s+/g, ' ').trim().slice(0, 140)
  return clean || `request failed (${status}).`
}

export class WisprApiError extends Error {
  readonly status: number
  readonly isAuthError: boolean

  constructor(message: string, status = 0) {
    super(message)
    this.name = 'WisprApiError'
    this.status = status
    this.isAuthError = status === 401 || status === 403
  }
}

/** Send one 16 kHz mono WAV clip to Wispr Flow (or /api/wispr server proxy). */
export async function transcribeWithWispr(
  wav: Blob,
  lang: LangCode,
  apiKey: string,
  useProxy = false,
  serverAvailable = false,
): Promise<WisprTranscript> {
  const key = apiKey.trim()
  if (!key && !useProxy) throw new WisprApiError('No Wispr Flow key saved.', 0)
  if (!wav.size) throw new WisprApiError('The recording was empty.', 0)
  if (isDeviceOffline()) {
    throw new WisprApiError('you appear to be offline. Switched to device speech.', 0)
  }

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), WISPR_TIMEOUT_MS)

  try {
    const audio = await blobToBase64(wav)
    const callEndpoint = async (forceProxy: boolean, languageOverride?: string[]) => {
      const viaProxy = !key || forceProxy
      const endpoint = viaProxy ? '/api/wispr' : WISPR_ENDPOINT
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (!viaProxy) headers.Authorization = `Bearer ${key}`
      else if (key) headers['x-wispr-key'] = key

      const language = languageOverride ?? [WISPR_LANGUAGE[lang]]
      const payload: Record<string, unknown> = {
        audio,
        context: {
          app: { name: 'VaniSetu', type: 'other' },
          dictionary_context: SITE_DICTIONARY,
        },
      }
      if (language.length > 0) {
        payload.language = language
      }

      return fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
    }

    let usedProxy = !key
    let response: Response
    try {
      response = await callEndpoint(false)
    } catch (networkErr) {
      if (key && serverAvailable && !(networkErr instanceof DOMException && networkErr.name === 'AbortError')) {
        usedProxy = true
        response = await callEndpoint(true)
      } else {
        throw networkErr
      }
    }

    // If Wispr rejects Odia ISO ('or') as unsupported, retry with auto-detect once.
    if ((response.status === 400 || response.status === 422) && lang === 'ori') {
      response = await callEndpoint(usedProxy, [])
    }

    let body: WisprResponse = {}
    try {
      body = (await response.json()) as WisprResponse
    } catch {
      body = {}
    }

    if (!response.ok) {
      throw new WisprApiError(friendlyWisprError(response.status, body.detail ?? ''), response.status)
    }

    const text = (body.text ?? body.body?.text ?? '').trim()
    if (!text) throw new WisprApiError('no words were heard. Hold the button and speak a little closer.', 200)
    return {
      text,
      ...(typeof body.detected_language === 'string' && body.detected_language.trim()
        ? { detectedLanguage: body.detected_language.trim() }
        : {}),
      ...(typeof body.confidence === 'number' && Number.isFinite(body.confidence) && body.confidence >= 0 && body.confidence <= 1
        ? { confidence: body.confidence }
        : {}),
    }
  } catch (error) {
    if (error instanceof WisprApiError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new WisprApiError('the request took too long. Check the connection and try again.', 408)
    }
    throw new WisprApiError(error instanceof Error ? error.message : 'transcription failed.', 0)
  } finally {
    window.clearTimeout(timeout)
  }
}

export interface WisprRecordingHandle {
  stop: () => Promise<Blob | null>
  cancel: () => void
}

const WORKLET_CODE = `
class VaniSetuPcmProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel && channel.length) {
      this.port.postMessage(new Float32Array(channel));
    }
    return true;
  }
}
registerProcessor('vanisetu-pcm-processor', VaniSetuPcmProcessor);
`

/**
 * Record microphone audio straight to 16 kHz PCM.
 *
 * Uses an off-thread AudioWorkletNode when supported (preventing UI jank on
 * budget Android devices) and falls back cleanly to ScriptProcessorNode on
 * older WebViews or strict CSP environments.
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
  let workletNode: AudioWorkletNode | null = null
  let workletUrl: string | null = null
  let silent: GainNode | null = null
  let chunks: Float32Array[] = []
  let stopped = false
  let closed = false
  let usingWorklet = false
  let resolveStop: (blob: Blob | null) => void = () => undefined
  const stoppedPromise = new Promise<Blob | null>((resolve) => {
    resolveStop = resolve
  })

  const teardown = async () => {
    if (closed) return
    closed = true
    try {
      if (processor) processor.onaudioprocess = null
      if (workletNode) workletNode.port.onmessage = null
      workletNode?.disconnect()
      source?.disconnect()
      processor?.disconnect()
      silent?.disconnect()
      if (workletUrl) {
        URL.revokeObjectURL(workletUrl)
        workletUrl = null
      }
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

  const attachScriptProcessor = () => {
    if (stopped || closed || !source || !silent || processor) return
    processor = context.createScriptProcessor(2048, 1, 1)
    processor.onaudioprocess = (event) => {
      if (stopped || usingWorklet) return
      const input = event.inputBuffer.getChannelData(0)
      chunks.push(new Float32Array(input))
    }
    source.connect(processor)
    processor.connect(silent)
    silent.connect(context.destination)
  }

  try {
    source = context.createMediaStreamSource(stream)
    silent = context.createGain()
    silent.gain.value = 0
    void context.resume()
    // Start synchronous ScriptProcessor capture immediately so the opening
    // syllables (and short holds under CPU load) are never dropped while
    // AudioWorklet finishes async module compilation.
    attachScriptProcessor()

    if (typeof AudioWorkletNode !== 'undefined' && context.audioWorklet) {
      workletUrl = URL.createObjectURL(new Blob([WORKLET_CODE], { type: 'application/javascript' }))
      void context.audioWorklet
        .addModule(workletUrl)
        .then(() => {
          if (stopped || closed || !source || !silent) return
          workletNode = new AudioWorkletNode(context, 'vanisetu-pcm-processor')
          workletNode.port.onmessage = (event) => {
            if (stopped) return
            if (!usingWorklet) {
              usingWorklet = true
              if (processor) {
                processor.onaudioprocess = null
                try {
                  processor.disconnect()
                } catch {
                  // Ignore already-disconnected processor.
                }
                processor = null
              }
            }
            if (event.data instanceof Float32Array) {
              chunks.push(event.data)
            } else if (ArrayBuffer.isView(event.data)) {
              chunks.push(new Float32Array(event.data.buffer))
            }
          }
          source.connect(workletNode)
          workletNode.connect(silent)
          silent.connect(context.destination)
        })
        .catch(() => {
          // ScriptProcessor capture is already active.
        })
    }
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
