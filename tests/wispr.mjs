import { chromium } from 'playwright-core'

const BASE = process.env.BOLSETU_URL ?? 'http://127.0.0.1:4173'
const failures = []
const passes = []

function check(name, condition, detail = '') {
  if (condition) {
    passes.push(name)
    console.log(`  PASS  ${name}`)
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`)
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

const stubs = () => {
  window.__spoken = []
  window.__recognitionStarts = 0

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
        window.__spoken.push({ text: utterance.text, lang: utterance.lang })
        setTimeout(() => {
          utterance.onstart?.()
          setTimeout(() => utterance.onend?.(), 90)
        }, 20)
      },
      cancel() {},
      pause() {},
      resume() {},
      getVoices: () => [],
      addEventListener() {},
      removeEventListener() {},
    },
  })

  class StubRecognition {
    constructor() {
      this.lang = ''
      this.onstart = null
      this.onresult = null
      this.onerror = null
      this.onend = null
    }
    start() {
      window.__recognitionStarts += 1
    }
    stop() {
      this.onend?.()
    }
    abort() {
      this.onerror?.({ error: 'aborted' })
      this.onend?.()
    }
  }
  Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: StubRecognition })
  Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: StubRecognition })
}

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--autoplay-policy=no-user-gesture-required',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
  ],
})

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
await context.addInitScript(stubs)
await context.grantPermissions(['microphone'], { origin: BASE })
const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
page.on('console', (message) => {
  if (message.type() !== 'error') return
  const text = message.text()
  if (/Failed to load resource|net::ERR|favicon/i.test(text)) return
  errors.push(`console: ${text}`)
})

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization',
}

const requests = []
let wisprStatus = 200
let wisprReply = { text: 'मेरा पीठ में दर्द है', detected_language: 'hi' }

await page.route('https://platform-api.wisprflow.ai/**', async (route) => {
  const request = route.request()
  if (request.method() === 'OPTIONS') {
    await route.fulfill({ status: 204, headers: corsHeaders })
    return
  }
  requests.push({
    method: request.method(),
    headers: request.headers(),
    body: request.postDataJSON(),
  })
  await route.fulfill({
    status: wisprStatus,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
    body: JSON.stringify(
      wisprStatus === 200 ? wisprReply : { detail: 'Invalid API key supplied to test' },
    ),
  })
})

try {
  console.log('\n== Wispr Flow integration ==')
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Open settings' }).click()
  await page.waitForSelector('.settings-panel')

  check('Wispr section is visible', (await page.getByText('Wispr Flow speech').count()) >= 1)
  const wisprInput = page.locator('input[placeholder="Wispr API key (optional)"]')
  check('Wispr key field exists', (await wisprInput.count()) === 1)
  await wisprInput.fill('wsk_test_123')
  await page.getByRole('button', { name: /Save settings/i }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))

  check(
    'Wispr key stored on device',
    (await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.settings.v1') ?? '{}').wisprKey)) ===
      'wsk_test_123',
  )
  check('Wispr success toast', (await page.getByText(/Wispr Flow speech enabled/i).count()) >= 1)

  const button = page.locator('.zone-labour .talk-button')
  const box = await button.boundingBox()
  if (!box) throw new Error('No labour talk button')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(1500)
  check('Wispr turn enters listening state', (await page.locator('.zone-labour.is-listening').count()) === 1)
  await page.mouse.up()

  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 1, null, {
    timeout: 20000,
  })

  check('Wispr was called exactly once', requests.length === 1, `requests=${requests.length}`)
  const request = requests[0]
  check('Wispr uses POST', request?.method === 'POST', request?.method)
  check(
    'Wispr receives bearer key',
    request?.headers?.authorization === 'Bearer wsk_test_123',
    request?.headers?.authorization,
  )
  check('Wispr receives Hindi for Bhojpuri', JSON.stringify(request?.body?.language) === '["hi"]', JSON.stringify(request?.body?.language))
  check(
    'Wispr receives 16 kHz WAV audio',
    typeof request?.body?.audio === 'string' && request.body.audio.length > 2000 && request.body.audio.startsWith('UklGR'),
    `audioLength=${request?.body?.audio?.length ?? 0} prefix=${request?.body?.audio?.slice(0, 5)}`,
  )
  check('Wispr receives app context', request?.body?.context?.app?.name === 'VaniSetu')

  const card = page.locator('.chat-card').first()
  const said = await card.locator('.said-text').innerText()
  const route = await card.locator('.card-route').innerText()
  check('Wispr transcript becomes the card text', said.includes('पीठ'), said)
  check('Wispr transcript translates to Tamil', route.includes('தமிழ்'), route)
  await page.waitForFunction(() => window.__spoken.length > 0, null, { timeout: 6000 })
  check('Wispr card is spoken in Tamil', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'ta-IN')
  check('device recognition was not started when Wispr is on', (await page.evaluate(() => window.__recognitionStarts)) === 0)

  /* Failure path ----------------------------------------------------- */
  console.log('\n== Wispr failure fallback ==')
  wisprStatus = 401
  const cardsBefore = await page.locator('.chat-card').count()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(900)
  await page.mouse.up()
  await page.waitForSelector('.toast-warning', { timeout: 15000 })
  const toastText = await page.locator('.toast-warning').innerText()
  check('rejected key is explained', /Wispr Flow.*rejected/i.test(toastText), toastText)
  check('failed Wispr turn adds no card', (await page.locator('.chat-card').count()) === cardsBefore)

  check('no console or page errors', errors.length === 0, errors.join(' | '))
} catch (error) {
  failures.push(`fatal: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
  console.error('\nFATAL:', error)
} finally {
  await context.close()
  await browser.close()
}

console.log(`\n${passes.length} passed, ${failures.length} failed`)
if (failures.length) {
  console.log('\nFailures:')
  for (const failure of failures) console.log(` - ${failure}`)
  process.exit(1)
}
