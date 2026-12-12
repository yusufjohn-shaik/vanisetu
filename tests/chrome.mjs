import { existsSync } from 'node:fs'

export function findBrowserExecutable() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH
  }
  const candidates = [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ]
  return candidates.find((path) => existsSync(path))
}

export const speechStub = () => {
  window.__spoken = []
  window.__recognitionStarts = 0
  window.__audioPlayed = []
  const realPlay = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function playAudioStub() {
    window.__audioPlayed.push(this.currentSrc || this.getAttribute('src') || '')
    return realPlay.call(this)
  }

  class StubUtterance {
    constructor(text) {
      this.text = text
      this.lang = ''
      this.rate = 1
      this.pitch = 1
      this.volume = 1
      this.voice = null
      this.onstart = null
      this.onend = null
      this.onerror = null
    }
  }
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: StubUtterance })
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      speak(utterance) {
        window.__spoken.push({
          text: utterance.text,
          lang: utterance.lang,
          rate: utterance.rate,
          voice: utterance.voice?.name ?? '',
        })
        setTimeout(() => {
          try {
            utterance.onstart?.()
          } catch {
            /* ignore */
          }
          setTimeout(() => {
            try {
              utterance.onend?.()
            } catch {
              /* ignore */
            }
          }, 280)
        }, 35)
      },
      cancel() {},
      pause() {},
      resume() {},
      getVoices: () => [
        {
          name: 'Google हिन्दी',
          lang: 'hi-IN',
          localService: true,
          default: true,
          voiceURI: 'Google हिन्दी',
        },
        {
          name: 'Google தமிழ்',
          lang: 'ta-IN',
          localService: false,
          default: false,
          voiceURI: 'Google தமிழ்',
        },
        {
          name: 'Google ଓଡ଼ିଆ',
          lang: 'or-IN',
          localService: true,
          default: false,
          voiceURI: 'Google ଓଡ଼ିଆ',
        },
        {
          name: 'Google ಕನ್ನಡ',
          lang: 'kn-IN',
          localService: true,
          default: false,
          voiceURI: 'Google ಕನ್ನಡ',
        },
        {
          name: 'Google हिन्दी (network)',
          lang: 'hi-IN',
          localService: false,
          default: false,
          voiceURI: 'Google हिन्दी (network)',
        },
      ],
      addEventListener() {},
      removeEventListener() {},
    },
  })

  class StubRecognition {
    constructor() {
      this.lang = 'hi-IN'
      this.continuous = true
      this.interimResults = true
      this.maxAlternatives = 1
      this.onstart = null
      this.onresult = null
      this.onerror = null
      this.onend = null
      this.done = false
    }
    start() {
      window.__recognitionStarts += 1
      setTimeout(() => {
        if (!this.done) this.onstart?.()
      }, 30)
    }
    stop() {
      if (this.done) return
      this.done = true
      const delay = window.__recognitionDelay ?? 40
      setTimeout(() => {
        const text = this.lang.startsWith('ta')
          ? 'நேத்து ராத்திரியிலேர்ந்து எனக்கு காய்ச்சல் இருக்கு'
          : 'मुझे एक सेफ्टी हेलमेट चाहिए'
        const result = [{ transcript: text }]
        result.isFinal = true
        this.onresult?.({ resultIndex: 0, results: [result] })
        this.onend?.()
      }, delay)
    }
    abort() {
      if (this.done) return
      this.done = true
      this.onerror?.({ error: 'aborted' })
      this.onend?.()
    }
  }
  Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: StubRecognition })
  Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: StubRecognition })
}
