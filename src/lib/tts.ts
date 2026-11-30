import { QueueStrategy, TextToSpeech } from '@capacitor-community/text-to-speech'
import { LANGUAGES, type LangCode } from '../data/languages'
import { isNativeApp } from './platform'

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
  private finishCurrent: (() => void) | null = null
  private timer: number | null = null
  private nativeToken = 0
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

  isSupported(): boolean {
    return this.supported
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
    if (this.native) return `Android system voice · ${locale}`
    if (!this.supported) return 'Speech not supported'
    const voice = this.getVoice(lang)
    if (!voice) return 'Default browser voice'
    return `${voice.name} (${voice.lang})`
  }

  listVoices(): SpeechSynthesisVoice[] {
    if (this.native) return []
    if (this.voices.length === 0) this.refreshVoices()
    return this.voices
  }

  stop(): void {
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
    if (!this.supported) return
    try {
      window.speechSynthesis.cancel()
    } catch {
      // Nothing to cancel.
    }
    if (this.timer) window.clearTimeout(this.timer)
    this.timer = null
    this.current = null
    const finish = this.finishCurrent
    this.finishCurrent = null
    finish?.()
  }

  async speak(text: string, lang: LangCode, options: SpeakOptions = {}): Promise<boolean> {
    if (!text.trim()) {
      options.onEnd?.()
      return false
    }
    if (this.native) return this.speakNative(text, lang, options)
    return this.speakWeb(text, lang, options)
  }

  private speakNative(text: string, lang: LangCode, options: SpeakOptions): Promise<boolean> {
    this.stop()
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
    this.stop()
    await new Promise((resolve) => window.setTimeout(resolve, 45))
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
      let startTimer: number | null = null
      const finish = () => {
        if (resolved) return
        resolved = true
        if (this.timer) window.clearTimeout(this.timer)
        if (startTimer) window.clearTimeout(startTimer)
        this.timer = null
        this.current = null
        this.finishCurrent = null
        options.onEnd?.()
        resolve(true)
      }
      this.finishCurrent = finish

      utterance.onstart = () => {
        if (startTimer) window.clearTimeout(startTimer)
        startTimer = null
        options.onStart?.()
      }
      utterance.onend = finish
      utterance.onerror = finish
      // Some mobile browsers never fire onend for a cancelled or silent utterance.
      const estimated = Math.min(22000, Math.max(2400, text.length * 110))
      this.timer = window.setTimeout(finish, estimated)
      // If the browser silently blocks speech, do not leave the demo waiting.
      startTimer = window.setTimeout(() => {
        if (resolved) return
        try {
          window.speechSynthesis.cancel()
        } catch {
          // Ignore.
        }
        finish()
      }, 4200)

      try {
        window.speechSynthesis.resume()
        window.speechSynthesis.speak(utterance)
      } catch {
        finish()
      }
    })
  }
}

export const tts = new SpeechEngine()
