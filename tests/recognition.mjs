import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { findBrowserExecutable, speechStub } from './chrome.mjs'

const passes = []
const failures = []

function check(name, condition, detail = '') {
  if (condition) {
    passes.push(name)
    console.log(`  PASS  ${name}`)
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`)
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

globalThis.window = {
  setTimeout: globalThis.setTimeout.bind(globalThis),
  clearTimeout: globalThis.clearTimeout.bind(globalThis),
}

const tempDir = await mkdtemp(join(tmpdir(), 'vanisetu-recognition-test-'))
const rootDir = fileURLToPath(new URL('..', import.meta.url))
const stubPluginFile = join(tempDir, 'speech-stub.ts')
const entryFile = join(tempDir, 'entry.ts')
const outFile = join(tempDir, 'bundle.mjs')

try {
  await writeFile(
    stubPluginFile,
    `
    type Handler = (data: any) => void
    export const mockState = {
      listeners: new Map<string, Set<Handler>>(),
      startImpl: async (_opts: any) => ({ matches: [] as string[] }),
      stopCalls: 0,
      startCalls: 0,
      reset() {
        this.listeners.clear()
        this.stopCalls = 0
        this.startCalls = 0
        this.startImpl = async () => ({ matches: [] })
      },
      emit(event: string, payload: any) {
        const set = this.listeners.get(event)
        if (!set) return
        for (const fn of set) fn(payload)
      },
    }
    export const SpeechRecognition = {
      async requestPermissions() { return { speechRecognition: 'granted' } },
      async available() { return { available: true } },
      async addListener(event: string, fn: Handler) {
        if (!mockState.listeners.has(event)) mockState.listeners.set(event, new Set())
        mockState.listeners.get(event)!.add(fn)
        return {
          remove: async () => {
            mockState.listeners.get(event)?.delete(fn)
          },
        }
      },
      async start(opts: any) {
        mockState.startCalls += 1
        return mockState.startImpl(opts)
      },
      async stop() {
        mockState.stopCalls += 1
      },
    }
    `,
    'utf8',
  )

  await writeFile(
    entryFile,
    `
    export { startNativeRecognition } from '${join(rootDir, 'src/lib/recognition.ts').replaceAll('\\', '/')}';
    export { mockState } from '${stubPluginFile.replaceAll('\\', '/')}';
    `,
    'utf8',
  )

  await build({
    entryPoints: [entryFile],
    outfile: outFile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    alias: {
      '@capacitor-community/speech-recognition': stubPluginFile,
    },
  })

  const { startNativeRecognition, mockState } = await import(pathToFileURL(outFile).href)

  console.log('\n== Android native recognition accuracy & continuity ==')

  // 1. Waits past 320ms for Google's final rescored onResults() after release
  mockState.reset()
  {
    mockState.startImpl = async (opts) => {
      setTimeout(() => {
        mockState.emit('listeningState', { status: 'started' })
        mockState.emit('partialResults', { matches: ['अरे'] })
      }, 20)
      return { matches: [] }
    }
    const interims = []
    const handle = startNativeRecognition('hi-IN', {
      onInterim: (t) => interims.push(t),
    })
    await wait(60)
    const stopPromise = handle.stop()
    setTimeout(() => {
      mockState.emit('listeningState', { status: 'stopped' })
    }, 120)
    setTimeout(() => {
      mockState.emit('partialResults', { matches: ['अरे भाई आज की दिहाड़ी 750 रुपये'] })
    }, 600)
    const res = await stopPromise
    check(
      'waits for final rescored onResults at 600ms instead of truncating partial at 320ms',
      res.transcript === 'अरे भाई आज की दिहाड़ी 750 रुपये' && interims.includes('अरे'),
      JSON.stringify(res),
    )
  }

  // 2. Continuous multi-segment capture across mid-hold pause
  mockState.reset()
  {
    let segment = 0
    mockState.startImpl = async () => {
      segment += 1
      const current = segment
      setTimeout(() => {
        mockState.emit('listeningState', { status: 'started' })
        if (current === 1) {
          mockState.emit('partialResults', { matches: ['आज की दिहाड़ी'] })
          setTimeout(() => mockState.emit('listeningState', { status: 'stopped' }), 30)
          setTimeout(() => mockState.emit('partialResults', { matches: ['आज की दिहाड़ी पाँच सौ है'] }), 60)
        } else if (current === 2) {
          mockState.emit('partialResults', { matches: ['दो घंटे ओवरटाइम भी है'] })
        }
      }, 20)
      return { matches: [] }
    }
    const handle = startNativeRecognition('hi-IN', {})
    await wait(260)
    const stopPromise = handle.stop()
    setTimeout(() => mockState.emit('listeningState', { status: 'stopped' }), 50)
    setTimeout(() => mockState.emit('partialResults', { matches: ['दो घंटे ओवरटाइम भी है'] }), 120)
    const res = await stopPromise
    check(
      'continuous multi-segment capture accumulates phrases across mid-hold pauses',
      res.transcript === 'आज की दिहाड़ी पाँच सौ है दो घंटे ओवरटाइम भी है' && mockState.startCalls >= 2,
      JSON.stringify({ res, starts: mockState.startCalls }),
    )
  }

  // 3. Mid-hold No match / No speech restarts seamlessly while button is still held
  mockState.reset()
  {
    let attempt = 0
    mockState.startImpl = async () => {
      attempt += 1
      if (attempt === 1) {
        throw new Error('No speech input')
      }
      setTimeout(() => {
        mockState.emit('listeningState', { status: 'started' })
        mockState.emit('partialResults', { matches: ['सेफ्टी हेलमेट चाहिए'] })
      }, 20)
      return { matches: [] }
    }
    const handle = startNativeRecognition('hi-IN', {})
    await wait(240)
    const stopPromise = handle.stop()
    setTimeout(() => mockState.emit('listeningState', { status: 'stopped' }), 30)
    setTimeout(() => mockState.emit('partialResults', { matches: ['सेफ्टी हेलमेट चाहिए'] }), 80)
    const res = await stopPromise
    check(
      'mid-hold No speech error restarts recognizer without aborting the hold',
      res.transcript === 'सेफ्टी हेलमेट चाहिए' && mockState.startCalls === 2,
      JSON.stringify({ res, starts: mockState.startCalls }),
    )
  }

  // 4. Busy recognizer retries cleanly
  mockState.reset()
  {
    let attempt = 0
    mockState.startImpl = async () => {
      attempt += 1
      if (attempt === 1) throw new Error('RecognitionService busy')
      setTimeout(() => {
        mockState.emit('listeningState', { status: 'started' })
        mockState.emit('partialResults', { matches: ['मशीन बंद है'] })
      }, 20)
      return { matches: [] }
    }
    const handle = startNativeRecognition('hi-IN', {})
    await wait(420)
    const stopPromise = handle.stop()
    setTimeout(() => mockState.emit('listeningState', { status: 'stopped' }), 30)
    setTimeout(() => mockState.emit('partialResults', { matches: ['मशीन बंद है'] }), 80)
    const res = await stopPromise
    check(
      'busy recognizer retries and captures speech cleanly',
      res.transcript === 'मशीन बंद है' && mockState.startCalls === 2,
      JSON.stringify({ res, starts: mockState.startCalls }),
    )
  }
} finally {
  await rm(tempDir, { recursive: true, force: true })
}

// 5. Native APK mode uses Wispr Flow WAV capture when Wispr key is saved (without concurrent NativeSpeechRecognition)
const BASE = process.env.VANISETU_URL
if (BASE) {
  const executablePath = findBrowserExecutable()
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--autoplay-policy=no-user-gesture-required',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
    ],
  })
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
    await context.addInitScript(speechStub)
    await context.addInitScript(() => {
      window.__nativeSrStarts = 0
      window.Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
        isPluginAvailable: (name) => name === 'SpeechRecognition' || name === 'TextToSpeech' || name === 'App',
        Plugins: {
          SpeechRecognition: {
            async requestPermissions() { return { speechRecognition: 'granted' } },
            async available() { return { available: true } },
            async addListener() { return { remove: async () => {} } },
            async start() { window.__nativeSrStarts += 1; return { matches: [] } },
            async stop() {},
          },
          TextToSpeech: {
            async getSupportedVoices() { return { voices: [{ name: 'ta', lang: 'ta-IN', localService: true }] } },
            async speak() {},
            async stop() {},
          },
          App: {
            async addListener() { return { remove: async () => {} } },
          },
        },
      }
    })
    await context.grantPermissions(['microphone'], { origin: BASE })
    const page = await context.newPage()
    let wisprCalls = 0
    await page.route('https://platform-api.wisprflow.ai/**', async (route) => {
      wisprCalls += 1
      await route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
        body: JSON.stringify({ text: 'मुझे एक सेफ्टी हेलमेट चाहिए' }),
      })
    })
    await page.goto(`${BASE}/?demo=1`, { waitUntil: 'networkidle' })
    const btn = page.getByRole('button', { name: 'Open settings' })
    const box = await btn.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(850)
    await page.mouse.up()
    await page.waitForSelector('.settings-panel')
    await page.locator('input[placeholder="Wispr API key (optional)"]').fill('wsk_apk_test')
    await page.getByRole('button', { name: /Save settings/i }).click()
    await page.waitForFunction(() => !document.querySelector('.settings-panel'))

    const talkBtn = page.locator('.zone-labour .talk-button')
    const tBox = await talkBtn.boundingBox()
    await page.mouse.move(tBox.x + tBox.width / 2, tBox.y + tBox.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(1100)
    await page.mouse.up()

    await page.waitForFunction(() => document.querySelectorAll('.chat-card').length >= 3, null, { timeout: 12000 })
    const nativeStarts = await page.evaluate(() => window.__nativeSrStarts)
    check(
      'Android APK shell runs Wispr Flow 16kHz WAV capture exclusively when Wispr key is saved',
      wisprCalls === 1 && nativeStarts === 0,
      `wisprCalls=${wisprCalls}, nativeSrStarts=${nativeStarts}`,
    )
    await context.close()
  } finally {
    await browser.close()
  }
}

console.log(`\n${passes.length} passed, ${failures.length} failed`)
if (failures.length > 0) {
  console.error('Failed checks:\n  - ' + failures.join('\n  - '))
  process.exit(1)
}
