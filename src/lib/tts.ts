import { QueueStrategy, TextToSpeech } from '@capacitor-community/text-to-speech'
import { findBundledAudioClip } from '../data/bundledAudio'
import { LANGUAGES, type LangCode } from '../data/languages'
import { isDeviceOffline, isNativeApp } from './platform'

export interface SpeakOptions {
  rate?: number
  pitch?: number
  volume?: number
  onStart?: () => void
  onEnd?: () => void
}

class SpeechEngine {
  private readonly native = isNativeApp()
  private voices: SpeechSynthesisVoice[] = []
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
    if (this.native || !this.supported) return
    this.refreshVoices()
    window.speechSynthesis.addEventListener?.('voiceschanged', this.refreshVoices)
  }

  private refreshVoices = () => {
    if (this.native || !this.supported) return
    this.voices = window.speechSynthesis.getVoices()
  }

  configure(options: { serverTts?: boolean }): void {
    this.cloudTtsEnabled = Boolean(options.serverTts)
  }

  isCloudTtsEnabled(): boolean {
    return this.cloudTtsEnabled
  }

  isSupported(): boolean {
    return this.supported || this.cloudTtsEnabled
  }

  hasNativeVoice(lang: LangCode): boolean {
    if (this.native || this.cloudTtsEnabled) return true
    return Boolean(this.getVoice(lang))
  }

  getVoice(lang: LangCode): SpeechSynthesisVoice | null {
    if (this.native || !this.supported) return null
    if (this.voices.length === 0) this.refreshVoices()
    const locale = LANGUAGES[lang].locale.toLowerCase()
    const language = locale.split('-')[0]
    const matches = this.voices.filter((voice) => voice.lang.toLowerCase().replace('_', '-') === locale)
    const languageMatches = this.voices.filter((voice) =>
      voice.lang.toLowerCase().replace('_', '-').startsWith(language),
    )
    const preferred = (voice: SpeechSynthesisVoice) => /google|natural|online|neural|premium/i.test(voice.name)
    return (
      matches.find(preferred) ??
      matches[0] ??
      languageMatches.find(preferred) ??
      languageMatches[0] ??
      null
    )
  }

  getVoiceLabel(lang: LangCode): string {
    const locale = LANGUAGES[lang].locale
    if (this.cloudTtsEnabled) return `Neural cloud voice · ${locale}`
    if (this.native) return `Android system voice · ${locale}`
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
    if (this.native) {
      const nativeOk = await this.speakNative(text, lang, options)
      if (seq !== this.speakSeq) return false
      if (nativeOk) return true
      if (bundledClip) return this.speakBundled(bundledClip, options)
      return false
    }

    // If the browser reports loaded voices and lacks this language, prefer the bundled Opus clip directly.
    if (bundledClip && this.voices.length > 0 && !this.getVoice(lang)) {
      const bundledOk = await this.speakBundled(bundledClip, options)
      if (seq !== this.speakSeq) return false
      if (bundledOk) return true
    }

    const webOk = await this.speakWeb(text, lang, options)
    if (seq !== this.speakSeq) return false
    if (webOk) return true
    if (bundledClip) return this.speakBundled(bundledClip, options)
    return false
  }

  private playAudioSrc(src: string, options: SpeakOptions, timeoutMs = 25000): Promise<boolean> {
    const audio = new Audio(src)
    this.currentAudio = audio

    return new Promise<boolean>((resolve) => {
      let settled = false
      const finish = (ok: boolean) => {
        if (settled) return
        settled = true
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
      audio.onplay = () => options.onStart?.()
      audio.onended = () => finish(true)
      audio.onerror = () => finish(false)
      this.timer = window.setTimeout(() => finish(false), timeoutMs)
      void audio.play().catch(() => finish(false))
    })
  }

  private async speakBundled(url: string, options: SpeakOptions): Promise<boolean> {
    this.cancelActive()
    return this.playAudioSrc(url, options, 15000)
  }

  private async speakCloud(text: string, lang: LangCode, options: SpeakOptions): Promise<boolean> {
    this.cancelActive()
    const token = ++this.webToken
    const controller = new AbortController()
    const abortTimer = window.setTimeout(() => controller.abort(), 8000)

    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim().slice(0, 500), lang }),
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

  private speakNative(text: string, lang: LangCode, options: SpeakOptions): Promise<boolean> {
    this.cancelActive()
    const token = ++this.nativeToken
    const language = LANGUAGES[lang]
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

      TextToSpeech.speak({
        text,
        lang: language.locale,
        rate: options.rate ?? (lang === 'bho' ? 0.86 : 0.9),
        pitch: options.pitch ?? 1,
        volume: options.volume ?? 1,
        category: 'ambient',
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
    const utterance = new SpeechSynthesisUtterance(text)
    const voice = this.getVoice(lang)
    if (voice) utterance.voice = voice
    utterance.lang = language.locale
    utterance.rate = options.rate ?? (lang === 'bho' ? 0.86 : 0.9)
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
