import { chromium } from 'playwright-core'
import { findBrowserExecutable, speechStub } from './chrome.mjs'

const BASE = process.env.VANISETU_URL ?? 'http://127.0.0.1:4173'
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

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
})
await context.addInitScript(speechStub)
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
let whisperStatus = 200
const whisperRequests = []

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
  await page.route('https://api.openai.com/v1/**', async (route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) })
      return
    }
    whisperRequests.push(request.url())
    await route.fulfill({
      status: whisperStatus,
      contentType: 'application/json',
      body: JSON.stringify(
        whisperStatus === 200
          ? { text: 'मुझे एक सेफ्टी हेलमेट चाहिए' }
          : { error: { message: 'Whisper unavailable in test' } },
      ),
    })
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
  await page.waitForSelector('#intro-stage', { timeout: 5000 })
  const startBtn = page.locator('.intro-cta-primary')
  await startBtn.waitFor({ state: 'visible', timeout: 5000 })
  if (!(await page.locator('.intro-picker-view').isVisible().catch(() => false))) {
    await startBtn.click().catch(() => {})
  }
  await page.waitForSelector('.intro-picker-view', { timeout: 5000 })
  await page.locator('.intro-lang-tile-main').filter({ hasText: 'English' }).click()
  await page.waitForFunction(
    () => !document.querySelector('.intro-modal-card') && !document.querySelector('#intro-stage'),
    null,
    { timeout: 5000 },
  )
  const settingsBtn = page.getByRole('button', { name: 'Open settings' })
  const settingsBox = await settingsBtn.boundingBox()
  if (!settingsBox) throw new Error('No settings button')
  await page.mouse.move(settingsBox.x + settingsBox.width / 2, settingsBox.y + settingsBox.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(880)
  await page.mouse.up()
  await page.waitForSelector('.settings-panel')

  check('Wispr section is visible', (await page.getByText('Wispr Flow speech').count()) >= 1)
  const wisprInput = page.locator('input[placeholder="Wispr API key (optional)"]')
  check('Wispr key field exists', (await wisprInput.count()) === 1)
  await wisprInput.fill('wsk_test_123')
  await page.locator('input[placeholder="Optional Whisper key"]').fill('sk_whisper_test')
  await page.getByRole('button', { name: /Save settings/i }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))

  check(
    'Wispr key stored on device',
    (await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.settings.v1') ?? '{}').wisprKey)) ===
      'wsk_test_123',
  )
  check('Wispr success toast', (await page.getByText(/Wispr Flow speech enabled/i).count()) >= 1)

  const button = page.locator('.zone-labour .talk-button')
  const holdLabour = async (durationMs, onListening) => {
    await page.waitForFunction(() => {
      const btn = document.querySelector('.zone-labour .talk-button')
      return btn && !btn.hasAttribute('disabled')
    })
    await page.waitForTimeout(320)
    const currentBox = await button.boundingBox()
    if (!currentBox) throw new Error('No labour talk button')
    await page.mouse.move(currentBox.x + currentBox.width / 2, currentBox.y + currentBox.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(durationMs)
    if (onListening) await onListening()
    await page.mouse.up()
  }

  await holdLabour(1500, async () => {
    check('Wispr turn enters listening state', (await page.locator('.zone-labour.is-listening').count()) === 1)
  })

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
  check(
    'Wispr receives Hindi for Bhojpuri',
    JSON.stringify(request?.body?.language) === '["hi"]',
    JSON.stringify(request?.body?.language),
  )
  check(
    'Wispr receives 16 kHz WAV audio',
    typeof request?.body?.audio === 'string' && request.body.audio.length > 2000 && request.body.audio.startsWith('UklGR'),
    `audioLength=${request?.body?.audio?.length ?? 0} prefix=${request?.body?.audio?.slice(0, 5)}`,
  )
  check('Wispr receives app context', request?.body?.context?.app?.name === 'VaniSetu')

  const card = page.locator('.chat-card').first()
  const said = await card.locator('.said-text').innerText()
  const route = await card.locator('.card-route').innerText()
  const originTag = await card.locator('.origin-tag').innerText()
  check('Wispr transcript becomes the card text', said.includes('पीठ'), said)
  check('Wispr transcript translates to Tamil', route.includes('தமிழ்'), route)
  check('Wispr origin badge shown on card', /Wispr/i.test(originTag), originTag)
  await page.waitForFunction(() => window.__spoken.length > 0, null, { timeout: 6000 })
  check('Wispr card is spoken in Tamil', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'ta-IN')
  check(
    'device recognition is started as backup when Wispr is on',
    (await page.evaluate(() => window.__recognitionStarts)) >= 1,
  )

  /* Bharat code-switched field terms + latency ----------------------- */
  console.log('\n== Wispr Bharat code-switching ==')
  wisprReply = { text: 'आज की dihadi और 2 ghante overtime UPI में भेज दो', detected_language: 'hi' }
  await holdLabour(1100)
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 2, null, {
    timeout: 20000,
  })
  const secondCard = page.locator('.chat-card').nth(1)
  const termsText = await secondCard.locator('.field-terms-row').innerText()
  check('Wispr Bharat code-switched terms highlighted', /dihadi/i.test(termsText) && /overtime/i.test(termsText) && /UPI/i.test(termsText), termsText)
  check('card latency pill rendered', (await secondCard.locator('.card-latency').count()) === 1)

  /* Failure path ----------------------------------------------------- */
  console.log('\n== Wispr failure fallback ==')
  wisprStatus = 401
  const cardsBefore = await page.locator('.chat-card').count()
  await holdLabour(950)
  await page.waitForSelector('.toast-warning', { timeout: 15000 })
  const toastText = await page.locator('.toast-warning').innerText()
  check('rejected key is explained', /Wispr Flow.*rejected/i.test(toastText), toastText)
  await page.waitForFunction(
    (before) => document.querySelectorAll('.chat-card').length === before + 1,
    cardsBefore,
    { timeout: 20000 },
  )
  check(
    'rejected Wispr key falls through to Whisper',
    (await page.locator('.chat-card').count()) === cardsBefore + 1 &&
      /Whisper backup/i.test(toastText) &&
      /Whisper/i.test(await page.locator('.chat-card').nth(cardsBefore).locator('.origin-tag').innerText()) &&
      whisperRequests.length === 1,
    toastText,
  )

  /* Odia unsupported language auto-detect retry ---------------------- */
  console.log('\n== Wispr Odia auto-detect retry ==')
  await page.locator('.lang-chip-wrap .lang-trigger[aria-label^="Speaker 1 language"]').click()
  await page.locator('.lang-popover[aria-label="Speaker 1 language"] .lang-pill').filter({ hasText: 'ଓଡ଼ିଆ' }).click()
  await page.waitForFunction(() => !document.querySelector('.lang-popover'))
  const requestsBeforeOdia = requests.length
  let odiaTries = 0
  await page.unroute('https://platform-api.wisprflow.ai/**')
  await page.route('https://platform-api.wisprflow.ai/**', async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders })
      return
    }
    const body = request.postDataJSON()
    requests.push({ method: request.method(), headers: request.headers(), body })
    odiaTries += 1
    if (odiaTries === 1 && Array.isArray(body?.language) && body.language[0] === 'or') {
      await route.fulfill({
        status: 400,
        headers: { ...corsHeaders, 'content-type': 'application/json' },
        body: JSON.stringify({ detail: 'Unsupported language or' }),
      })
      return
    }
    await route.fulfill({
      status: wisprStatus,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
      body: JSON.stringify(
        wisprStatus === 200
          ? { text: 'ମୋତେ ଏକ ସେଫ୍ଟି ହେଲମେଟ ଦରକାର', detected_language: 'or' }
          : { detail: 'Transient upstream error' },
      ),
    })
  })
  wisprStatus = 200
  const cardsBeforeOdia = await page.locator('.chat-card').count()
  await holdLabour(950)
  await page.waitForFunction(
    (before) => document.querySelectorAll('.chat-card').length === before + 1,
    cardsBeforeOdia,
    { timeout: 20000 },
  )
  check(
    'Odia retries without language filter on 400 and succeeds',
    requests.length === requestsBeforeOdia + 2 && requests.at(-1)?.body?.language === undefined,
    JSON.stringify(requests.slice(requestsBeforeOdia).map((r) => r.body?.language)),
  )

  /* Transient outage auto-downgrades to device speech ---------------- */
  console.log('\n== Wispr outage auto-downgrade ==')
  wisprStatus = 503
  whisperStatus = 503
  const cardsBeforeOutage = await page.locator('.chat-card').count()
  await holdLabour(950)
  await page.waitForSelector('.toast-warning', { timeout: 15000 })
  await page.waitForFunction(
    (before) => document.querySelectorAll('.chat-card').length === before + 1,
    cardsBeforeOutage,
    { timeout: 20000 },
  )
  const outageToast = await page.locator('.toast-warning').innerText()
  check('transient Wispr and Whisper errors activate device speech backup', /Device speech backup/i.test(outageToast), outageToast)
  const cardsAfterOutage = await page.locator('.chat-card').count()
  const requestsAfterOutage = requests.length
  await holdLabour(950)
  await page.waitForFunction(
    (before) => document.querySelectorAll('.chat-card').length === before + 1,
    cardsAfterOutage,
    { timeout: 15000 },
  )
  check(
    'subsequent press retries Wispr and keeps the backup chain available',
    (await page.evaluate(() => window.__recognitionStarts)) >= 1 &&
      requests.length === requestsAfterOutage + 1 &&
      whisperRequests.length >= 3,
    `Wispr requests=${requests.length - requestsAfterOutage}, Whisper requests=${whisperRequests.length}`,
  )

  check('no console or page errors', errors.length === 0, errors.join(' | '))
} catch (error) {
  const diag = await page.evaluate(() => ({
    cards: document.querySelectorAll('.chat-card').length,
    listening: document.querySelectorAll('.is-listening').length,
    processing: document.querySelectorAll('.live-bubble.is-processing').length,
    toasts: [...document.querySelectorAll('.toast')].map((el) => el.textContent),
  })).catch(() => null)
  console.error('\nDIAG:', JSON.stringify({ requests: requests.length, diag, errors }))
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
