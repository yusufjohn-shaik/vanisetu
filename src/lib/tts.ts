import { QueueStrategy, TextToSpeech } from '@capacitor-community/text-to-speech'
import { findBundledAudioClip } from '../data/bundledAudio'
import { LANGUAGES, type LangCode } from '../data/languages'
import { isDeviceOffline, isNativeApp } from './platform'
import { formatSpeechForIndianTts, recommendedSpeechRate } from './pronunciation'

export interface SpeakOptions {
  rate?: number
  pitch?: number
  volume?: number
  preferBundled?: boolean
  onStart?: () => void
  onEnd?: () => void
}

export interface VoiceOption {
  id: string
  name: string
  lang: string
  local: boolean
  index: number
  recommended: boolean
}

const VOICE_PREF_KEY = 'vanisetu.tts_voices.v1'
const INDIAN_VOICE_NAME =
  /neerja|prabhat|swara|madhur|shruti|mohan|heera|ravi|aditi|raveena|kalpana|hemant|pallavi|valluvar|lekha|rishi|veena|kavya|ananya|isha|kajal|arjun|asha|rehaan|varun|tanishaa|bashkar|aarohi|manohar|dhwani|niranjan|sapna|gagan|sobhana|midhun|subhasini|sukant|kanyaa|kaniyan|chitra|tarun|\b(?:india|indian|bharat)\b|(?:hi|ta|te|bn|mr|gu|kn|ml|or|en)-in-x/i

function normalizedLocale(value: string): string {
  return value.toLowerCase().replace('_', '-')
}

function voiceId(voice: SpeechSynthesisVoice): string {
  return voice.voiceURI || `${voice.name}|${voice.lang}`
}

function isIndianLocaleOrName(voice: SpeechSynthesisVoice): boolean {
  const actual = normalizedLocale(voice.lang)
  const haystack = `${voice.name} ${voice.voiceURI}`
  return actual.endsWith('-in') || INDIAN_VOICE_NAME.test(haystack)
}

function scoreVoice(lang: LangCode, voice: SpeechSynthesisVoice): number {
  const target = normalizedLocale(LANGUAGES[lang].locale)
  const actual = normalizedLocale(voice.lang)
  if (actual.split('-')[0] !== target.split('-')[0]) return -1
  const haystack = `${voice.name} ${voice.voiceURI}`
  let score = actual === target ? 130 : 25
  if (actual.endsWith('-in')) score += 50
  if (lang === 'eng') {
    if (actual === 'en-in') score += 80
    else if (actual === 'en-gb') score += 8
    else score -= 25
  }
  if (/natural|neural|online|premium|enhanced/i.test(haystack)) score += 45
  if (/google/i.test(haystack)) score += 25
  if (/microsoft/i.test(haystack)) score += 12
  if (INDIAN_VOICE_NAME.test(haystack)) score += 40
  if (/network/i.test(haystack)) score += 18
  if (/compact|espeak|pico|festival|robot/i.test(haystack)) score -= 90
  // Prefer on-device voices so spoken output keeps working with no data.
  if (voice.localService) score += 8
  else score -= 4
  return score
}

function readVoicePrefs(): Partial<Record<LangCode, string>> {
  try {
    const raw = localStorage.getItem(VOICE_PREF_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed as Partial<Record<LangCode, string>>
  } catch {
    return {}
  }
}

class SpeechEngine {
  private readonly native = isNativeApp()
  private voices: SpeechSynthesisVoice[] = []
  private nativeVoices: SpeechSynthesisVoice[] = []
  private nativeVoicesLoaded = false
  private nativeVoicesPromise: Promise<void> | null = null
  private voicePrefs = readVoicePrefs()
  private current: SpeechSynthesisUtterance | null = null
  private currentAudio: HTMLAudioElement | null = null
  private finishCurrent: (() => void) | null = null
  private timer: number | null = null
  private nativeToken = 0
  private webToken = 0
  private speakSeq = 0
  private cloudTtsEnabled = false
  private supported =
    this.native ||
    (typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window)

  constructor() {
    if (this.native) {
      // Warm the Android engine while the user is still speaking so the first
      // reply does not wait for voice enumeration.
      void this.loadNativeVoices()
      return
    }
    if (!this.supported) return
    this.refreshVoices()
    window.speechSynthesis.addEventListener?.('voiceschanged', this.refreshVoices)
  }

  private refreshVoices = () => {
    if (this.native || !this.supported) return
    this.voices = window.speechSynthesis.getVoices()
  }

  configure(options: { serverTts?: boolean }): void {
    this.cloudTtsEnabled = Boolean(options.serverTts)
    if (this.native) void this.loadNativeVoices()
  }

  private async waitForWebVoices(timeoutMs = 700): Promise<void> {
    if (!this.supported || this.voices.length > 0) return
    await new Promise<void>((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        window.speechSynthesis.removeEventListener?.('voiceschanged', finish)
        resolve()
      }
      window.speechSynthesis.addEventListener?.('voiceschanged', finish)
      window.setTimeout(finish, timeoutMs)
    })
    this.refreshVoices()
  }

  private async loadNativeVoices(): Promise<void> {
    if (!this.native) return
    if (this.nativeVoicesLoaded) return
    if (this.nativeVoicesPromise) return this.nativeVoicesPromise
    this.nativeVoicesPromise = TextToSpeech.getSupportedVoices()
      .then(({ voices }) => {
        this.nativeVoices = voices as unknown as SpeechSynthesisVoice[]
        this.nativeVoicesLoaded = true
      })
      .catch(() => undefined)
      .finally(() => {
        this.nativeVoicesPromise = null
      })
    return this.nativeVoicesPromise
  }

  private rankVoices(voices: SpeechSynthesisVoice[], lang: LangCode) {
    return voices
      .map((voice, index) => ({ voice, index, score: scoreVoice(lang, voice) }))
      .filter((item) => item.score >= 0)
      .sort((a, b) => b.score - a.score || a.voice.name.localeCompare(b.voice.name))
  }

  async getAvailableVoices(lang: LangCode): Promise<VoiceOption[]> {
    if (this.native) await this.loadNativeVoices()
    else await this.waitForWebVoices()
    const source = this.native ? this.nativeVoices : this.voices
    const ranked = this.rankVoices(source, lang).slice(0, 16)
    return ranked.map(({ voice, index }, rank) => ({
      id: voiceId(voice),
      name: voice.name,
      lang: voice.lang,
      local: voice.localService,
      index,
      recommended: rank === 0,
    }))
  }

  getPreferredVoiceId(lang: LangCode): string {
    return this.voicePrefs[lang] ?? ''
  }

  setPreferredVoice(lang: LangCode, id: string): void {
    if (id) this.voicePrefs[lang] = id
    else delete this.voicePrefs[lang]
    try {
      localStorage.setItem(VOICE_PREF_KEY, JSON.stringify(this.voicePrefs))
    } catch {
      // Voice choice still applies for this session.
    }
  }

  async refreshVoiceList(): Promise<void> {
    if (this.native) {
      this.nativeVoicesLoaded = false
      this.nativeVoices = []
      await this.loadNativeVoices()
      return
    }
    this.refreshVoices()
    await this.waitForWebVoices()
  }

  isCloudTtsEnabled(): boolean {
    return this.cloudTtsEnabled
  }

  isSupported(): boolean {
    return this.supported || this.cloudTtsEnabled
  }

  hasNativeVoice(lang: LangCode): boolean {
    if (this.cloudTtsEnabled) return true
    if (this.native) {
      if (!this.nativeVoicesLoaded || this.nativeVoices.length === 0) return true
      return this.rankVoices(this.nativeVoices, lang).length > 0
    }
    return Boolean(this.getVoice(lang))
  }

  hasIndianVoice(lang: LangCode): boolean {
    if (this.cloudTtsEnabled) return true
    if (this.voicePrefs[lang]) return true
    const voice = this.getVoice(lang)
    return Boolean(voice && isIndianLocaleOrName(voice))
  }

  getVoice(lang: LangCode): SpeechSynthesisVoice | null {
    if (this.native || !this.supported) return null
    if (this.voices.length === 0) this.refreshVoices()
    const selected = this.voicePrefs[lang]
    if (selected) {
      const chosen = this.voices.find((voice) => voiceId(voice) === selected)
      if (chosen) return chosen
    }
    return this.rankVoices(this.voices, lang)[0]?.voice ?? null
  }

  getVoiceLabel(lang: LangCode): string {
    const locale = LANGUAGES[lang].locale
    if (this.cloudTtsEnabled) return `Neural cloud voice · ${locale}`
    if (this.native) {
      const selected = this.voicePrefs[lang]
      const chosen = selected
        ? this.nativeVoices.find((voice) => voiceId(voice) === selected)
        : this.rankVoices(this.nativeVoices, lang)[0]?.voice
      if (chosen) return `${chosen.name} (${chosen.lang})`
      return `Android system voice · ${locale}`
    }
    if (!this.supported) return 'Speech not supported'
    const voice = this.getVoice(lang)
    if (!voice) return `No ${locale} voice installed (using browser default)`
    return `${voice.name} (${voice.lang})`
  }

  listVoices(): SpeechSynthesisVoice[] {
    if (this.native) return []
    if (this.voices.length === 0) this.refreshVoices()
    return this.voices
  }

  private stopAudioElement(): void {
    if (!this.currentAudio) return
    try {
      this.currentAudio.pause()
      this.currentAudio.src = ''
    } catch {
      // Ignore audio cleanup issues.
    }
    this.currentAudio = null
  }

  private cancelActive(): void {
    this.stopAudioElement()
    if (this.native) {
      this.nativeToken += 1
      void TextToSpeech.stop().catch(() => undefined)
      if (this.timer) window.clearTimeout(this.timer)
      this.timer = null
      this.current = null
      const finish = this.finishCurrent
      this.finishCurrent = null
      finish?.()
      return
    }
    this.webToken += 1
    if (this.supported) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        // Nothing to cancel.
      }
    }
    if (this.timer) window.clearTimeout(this.timer)
    this.timer = null
    this.current = null
    const finish = this.finishCurrent
    this.finishCurrent = null
    finish?.()
  }

  stop(): void {
    this.speakSeq += 1
    this.cancelActive()
  }

  async speak(text: string, lang: LangCode, options: SpeakOptions = {}): Promise<boolean> {
    if (!text.trim()) {
      options.onEnd?.()
      return false
    }
    const seq = ++this.speakSeq
    this.cancelActive()

    if (this.cloudTtsEnabled && !this.native && !isDeviceOffline()) {
      const cloudOk = await this.speakCloud(text, lang, options)
      if (seq !== this.speakSeq) return false
      if (cloudOk) return true
    }

    const bundledClip = findBundledAudioClip(lang, text)
    if (options.preferBundled && bundledClip) {
      const bundledOk = await this.speakBundled(bundledClip, options, 2500)
      if (seq !== this.speakSeq) return false
      if (bundledOk) return true
    }

    if (this.native) {
      const nativeOk = await this.speakNative(text, lang, options)
      if (seq !== this.speakSeq) return false
      if (nativeOk) return true
      if (bundledClip) return this.speakBundled(bundledClip, options)
      return false
    }

    // If the browser lacks a genuine Indian accent voice for this language,
    // prefer the bundled native-speaker Opus clip directly.
    if (bundledClip && this.voices.length > 0 && !this.hasIndianVoice(lang)) {
      const bundledOk = await this.speakBundled(bundledClip, options, 2500)
      if (seq !== this.speakSeq) return false
      if (bundledOk) return true
    }

    const webOk = await this.speakWeb(text, lang, options)
    if (seq !== this.speakSeq) return false
    if (webOk) return true
    if (bundledClip) return this.speakBundled(bundledClip, options)
    return false
  }

  private playAudioSrc(
    src: string,
    options: SpeakOptions,
    timeoutMs = 25000,
    startDeadlineMs = 0,
  ): Promise<boolean> {
    const audio = new Audio(src)
    this.currentAudio = audio

    return new Promise<boolean>((resolve) => {
      let settled = false
      let started = false
      let startTimer: number | null = null
      const clearStartTimer = () => {
        if (startTimer === null) return
        window.clearTimeout(startTimer)
        startTimer = null
      }
      const finish = (ok: boolean) => {
        if (settled) return
        settled = true
        clearStartTimer()
        if (this.timer) window.clearTimeout(this.timer)
        this.timer = null
        if (this.currentAudio === audio) this.currentAudio = null
        this.finishCurrent = null
        if (ok) options.onEnd?.()
        resolve(ok)
      }
      this.finishCurrent = () => {
        try {
          audio.pause()
          audio.src = ''
        } catch {
          // Ignore.
        }
        finish(false)
      }
      audio.onplay = () => {
        started = true
        clearStartTimer()
        options.onStart?.()
      }
      audio.onended = () => finish(true)
      audio.onerror = () => finish(false)
      this.timer = window.setTimeout(() => finish(false), timeoutMs)
      if (startDeadlineMs > 0) {
        // If the clip cannot start quickly, fall back to a system voice instead of leaving silence.
        startTimer = window.setTimeout(() => {
          if (started) return
          try {
            audio.pause()
            audio.src = ''
          } catch {
            // Ignore.
          }
          finish(false)
        }, startDeadlineMs)
      }
      void audio.play().catch(() => finish(false))
    })
  }

  private async speakBundled(url: string, options: SpeakOptions, startDeadlineMs = 0): Promise<boolean> {
    this.cancelActive()
    return this.playAudioSrc(url, options, 15000, startDeadlineMs)
  }

  private async speakCloud(text: string, lang: LangCode, options: SpeakOptions): Promise<boolean> {
    this.cancelActive()
    const token = ++this.webToken
    const controller = new AbortController()
    const abortTimer = window.setTimeout(() => controller.abort(), 8000)

    const spokenText = (formatSpeechForIndianTts(text, lang) || text.trim()).slice(0, 500)
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: spokenText, lang }),
        signal: controller.signal,
      })
      window.clearTimeout(abortTimer)
      if (!response.ok || token !== this.webToken) return false

      const data = (await response.json()) as { audioBase64?: string; mimeType?: string }
      if (!data.audioBase64 || token !== this.webToken) return false

      const mime = data.mimeType || 'audio/wav'
      return await this.playAudioSrc(`data:${mime};base64,${data.audioBase64}`, options, 25000)
    } catch {
      window.clearTimeout(abortTimer)
      return false
    }
  }

  private async speakNative(text: string, lang: LangCode, options: SpeakOptions): Promise<boolean> {
    this.cancelActive()
    const token = ++this.nativeToken
    const language = LANGUAGES[lang]
    await this.loadNativeVoices()
    if (token !== this.nativeToken) return false
    const selected = this.voicePrefs[lang]
    const selectedIndex = selected
      ? this.nativeVoices.findIndex((voice) => voiceId(voice) === selected)
      : -1
    const voiceIndex = selectedIndex >= 0 ? selectedIndex : this.rankVoices(this.nativeVoices, lang)[0]?.index ?? -1
    let resolved = false
    let timeout: number | null = null

    return new Promise<boolean>((resolve) => {
      const finish = (ok: boolean) => {
        if (resolved) return
        resolved = true
        if (timeout) window.clearTimeout(timeout)
        timeout = null
        this.finishCurrent = null
        options.onEnd?.()
        resolve(ok)
      }

      this.finishCurrent = () => finish(false)
      options.onStart?.()

      const estimated = Math.min(30000, Math.max(4000, text.length * 120))
      timeout = window.setTimeout(() => {
        if (token !== this.nativeToken) return
        void TextToSpeech.stop().catch(() => undefined)
        finish(false)
      }, estimated)

      const spokenText = formatSpeechForIndianTts(text, lang) || text.trim()
      TextToSpeech.speak({
        text: spokenText,
        lang: language.locale,
        rate: options.rate ?? recommendedSpeechRate(lang),
        pitch: options.pitch ?? 1,
        volume: options.volume ?? 1,
        category: 'ambient',
        ...(voiceIndex >= 0 ? { voice: voiceIndex } : {}),
        // Flush any previous utterance instead of queueing behind it.
        queueStrategy: QueueStrategy.Flush,
      })
        .then(() => {
          if (token === this.nativeToken) finish(true)
        })
        .catch(() => {
          if (token === this.nativeToken) finish(false)
        })
    })
  }

  private async speakWeb(text: string, lang: LangCode, options: SpeakOptions): Promise<boolean> {
    if (!this.supported) {
      options.onEnd?.()
      return false
    }
    this.cancelActive()
    const token = ++this.webToken
    await new Promise((resolve) => window.setTimeout(resolve, 45))
    if (token !== this.webToken) {
      options.onEnd?.()
      return false
    }
    const language = LANGUAGES[lang]
    const spokenText = formatSpeechForIndianTts(text, lang) || text.trim()
    const utterance = new SpeechSynthesisUtterance(spokenText)
    const voice = this.getVoice(lang)
    if (voice) utterance.voice = voice
    utterance.lang = language.locale
    utterance.rate = options.rate ?? recommendedSpeechRate(lang)
    utterance.pitch = options.pitch ?? 1
    utterance.volume = options.volume ?? 1
    this.current = utterance

    return new Promise<boolean>((resolve) => {
      let resolved = false
      let started = false
      let startTimer: number | null = null
      const finish = (ok: boolean) => {
        if (resolved) return
        resolved = true
        if (this.timer) window.clearTimeout(this.timer)
        if (startTimer) window.clearTimeout(startTimer)
        this.timer = null
        this.current = null
        this.finishCurrent = null
        options.onEnd?.()
        resolve(ok)
      }
      this.finishCurrent = () => finish(false)

      utterance.onstart = () => {
        started = true
        if (startTimer) window.clearTimeout(startTimer)
        startTimer = null
        options.onStart?.()
      }
      utterance.onend = () => finish(started)
      utterance.onerror = () => finish(false)
      // Some mobile browsers never fire onend for a cancelled or silent utterance.
      const estimated = Math.min(22000, Math.max(2400, text.length * 110))
      this.timer = window.setTimeout(() => finish(false), estimated)
      // If the browser silently blocks speech, do not pretend it spoke.
      startTimer = window.setTimeout(() => {
        if (resolved || started) return
        try {
          window.speechSynthesis.cancel()
        } catch {
          // Ignore.
        }
        finish(false)
      }, 4200)

      try {
        window.speechSynthesis.resume()
        window.speechSynthesis.speak(utterance)
      } catch {
        finish(false)
      }
    })
  }
}

export const tts = new SpeechEngine()
