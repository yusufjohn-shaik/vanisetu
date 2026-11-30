import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'

const BASE = process.env.BOLSETU_URL ?? 'http://127.0.0.1:4173'
const SHOTS = '/tmp/vanisetu-shots'
await mkdir(SHOTS, { recursive: true })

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

const speechStub = () => {
  window.__spoken = []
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
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    configurable: true,
    value: StubUtterance,
  })
  const synth = {
    speak(utterance) {
      window.__spoken.push({ text: utterance.text, lang: utterance.lang, rate: utterance.rate })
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
        }, 170)
      }, 35)
    },
    cancel() {},
    pause() {},
    resume() {},
    getVoices() {
      return []
    },
    addEventListener() {},
    removeEventListener() {},
  }
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth })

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

async function openPage(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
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
  await page.goto(BASE, { waitUntil: 'networkidle' })
  return { context, page, errors }
}

try {
  /* ---------------------------------------------------------------- */
  /* 390 x 844 — main phone flow                                      */
  /* ---------------------------------------------------------------- */
  console.log('\n== 390x844 layout ==')
  const { context, page, errors } = await openPage(390, 844)

  check('app title', (await page.title()).includes('VaniSetu'))
  check('two talk zones', (await page.locator('.talk-zone').count()) === 2)
  check('four worker language pills', (await page.locator('.zone-labour .lang-pill').count()) === 4)
  check('five local language pills', (await page.locator('.zone-local .lang-pill').count()) === 5)
  check('empty chat prompt', (await page.getByText('No reading. No typing.').count()) === 1)

  const talkBox = await page.locator('.zone-labour .talk-button').boundingBox()
  check('hold-to-talk is 96x96', Boolean(talkBox && Math.round(talkBox.width) === 96 && Math.round(talkBox.height) === 96), JSON.stringify(talkBox))

  const overflow = await page.evaluate(() => {
    const shell = document.querySelector('.app-shell')
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      shell: shell ? shell.scrollWidth - shell.clientWidth : 0,
      zones: [...document.querySelectorAll('.talk-zone')].map((zone) => zone.scrollWidth - zone.clientWidth),
      rows: [...document.querySelectorAll('.lang-row')].map((row) => row.scrollWidth - row.clientWidth),
    }
  })
  check('no horizontal page overflow', overflow.doc <= 1, JSON.stringify(overflow))
  check('no shell overflow', overflow.shell <= 1, JSON.stringify(overflow))
  check('no zone overflow', overflow.zones.every((value) => value <= 1), JSON.stringify(overflow))
  check('no language-row overflow', overflow.rows.every((value) => value <= 1), JSON.stringify(overflow))

  const layout = await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector)?.getBoundingClientRect()
    const header = box('.app-header')
    const chat = box('.chat-shell')
    const labour = box('.zone-labour')
    const local = box('.zone-local')
    return {
      headerBottom: header?.bottom ?? 0,
      chatHeight: chat?.height ?? 0,
      chatBottom: chat?.bottom ?? 0,
      labourTop: labour?.top ?? 0,
      labourBottom: labour?.bottom ?? 0,
      localTop: local?.top ?? 0,
      localBottom: local?.bottom ?? 0,
      viewport: window.innerHeight,
    }
  })
  check('chat has useful height', layout.chatHeight >= 140, JSON.stringify(layout))
  check('sections do not overlap', layout.chatBottom <= layout.labourTop + 1 && layout.labourBottom <= layout.viewport + 1, JSON.stringify(layout))
  await page.screenshot({ path: `${SHOTS}/01-phone-main.png` })

  /* Flip mode ------------------------------------------------------- */
  console.log('\n== table flip ==')
  await page.getByRole('button', { name: /Flip the local area/i }).click()
  await page.waitForFunction(() => document.querySelector('.local-flip-wrap')?.classList.contains('is-flipped'))
  check('local side flips 180 degrees', await page.evaluate(() => getComputedStyle(document.querySelector('.local-flip-wrap')).transform !== 'none'))
  check('flip switch is on', (await page.locator('.switch-track.on').count()) === 1)
  await page.waitForTimeout(700)
  const flipBounds = await page.evaluate(() => {
    const wrap = document.querySelector('.local-flip-wrap').getBoundingClientRect()
    const zone = document.querySelector('.zone-local').getBoundingClientRect()
    return { wrap: { top: wrap.top, bottom: wrap.bottom }, zone: { top: zone.top, bottom: zone.bottom }, overflow: getComputedStyle(document.querySelector('.local-flip-wrap')).overflow }
  })
  check('flipped zone stays in its slot', Math.abs(flipBounds.wrap.top - flipBounds.zone.top) <= 1 && Math.abs(flipBounds.wrap.bottom - flipBounds.zone.bottom) <= 1, JSON.stringify(flipBounds))
  check('flip animation is clipped', flipBounds.overflow === 'hidden', JSON.stringify(flipBounds))
  await page.screenshot({ path: `${SHOTS}/02-phone-flipped.png` })
  await page.getByRole('button', { name: /Flip the local area/i }).click()
  await page.waitForFunction(() => !document.querySelector('.local-flip-wrap')?.classList.contains('is-flipped'))

  /* Sample conversation 1 ------------------------------------------ */
  console.log('\n== sample conversation 1 ==')
  await page.getByRole('button', { name: 'Simulate Sample Conversation' }).click()
  await page.waitForSelector('.sample-card')
  check('two samples offered', (await page.locator('.sample-card').count()) === 2)
  await page.locator('.sample-card').first().click()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length >= 1, null, { timeout: 15000 })
  check('demo label visible', (await page.locator('.chat-audio-chip.is-demo').count()) === 1)
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 6, null, { timeout: 40000 })
  check('six bilingual cards', (await page.locator('.chat-card').count()) === 6)
  await page.waitForSelector('.toast-success', { timeout: 15000 })
  const spoken1 = await page.evaluate(() => window.__spoken)
  check('every sample turn is spoken', spoken1.length >= 6, `spoken=${spoken1.length}`)
  check('sample 1 uses Tamil voice', spoken1.some((item) => item.lang === 'ta-IN'), JSON.stringify(spoken1.map((s) => s.lang)))
  check('sample 1 uses Hindi voice for Bhojpuri', spoken1.some((item) => item.lang === 'hi-IN'))
  check('replay audio on cards', (await page.getByRole('button', { name: /Replay Audio/i }).count()) === 6)
  check('phonetics shown', (await page.locator('.phonetic-line').count()) === 6)
  await page.screenshot({ path: `${SHOTS}/03-sample-complete.png` })

  // Opening the picker after a completed demo must not announce "stopped".
  await page.getByRole('button', { name: 'Simulate Sample Conversation' }).click()
  await page.waitForSelector('.sample-card')
  const staleStop = await page.getByText('Sample conversation stopped.').count()
  check('no stale stop toast after completed demo', staleStop === 0)
  await page.getByRole('button', { name: 'Close samples' }).click()

  /* Sample conversation 2: Odia turn changes the worker zone -------- */
  console.log('\n== sample conversation 2 ==')
  await page.getByRole('button', { name: 'Simulate Sample Conversation' }).click()
  await page.locator('.sample-card').nth(1).click()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length >= 2, null, { timeout: 15000 })
  const secondRoute = await page.locator('.chat-card').nth(1).locator('.card-route').innerText()
  check('second sample uses Odia turn', secondRoute.includes('ଓଡ଼ିଆ'), secondRoute)
  const selectedWorker = await page.locator('.zone-labour .lang-pill.is-selected .lang-native').innerText()
  check('worker zone follows Odia turn', selectedWorker.includes('ଓଡ଼ିଆ'), selectedWorker)
  await page.getByRole('button', { name: 'Stop sample conversation' }).click()
  await page.waitForFunction(() => !document.querySelector('.chat-audio-chip.is-demo'))
  check('sample can be stopped', (await page.locator('.chat-audio-chip.is-demo').count()) === 0)

  /* Guides ---------------------------------------------------------- */
  console.log('\n== picture guides ==')
  // Sample 2 left Kannada selected; switch back to Tamil and confirm the pill works.
  await page.locator('.zone-local .lang-pill').filter({ hasText: 'தமிழ்' }).click()
  const selectedLocal = await page.locator('.zone-local .lang-pill.is-selected .lang-native').innerText()
  check('local language pill switches', selectedLocal.includes('தமிழ்'), selectedLocal)
  const cardsBefore = await page.locator('.chat-card').count()
  await page.getByRole('button', { name: 'Open picture guides' }).click()
  await page.waitForSelector('.guides-panel')
  check('three guide tabs', (await page.locator('.guide-tab').count()) === 3)
  const workCards = await page.locator('.guide-card').count()
  check('work guides present', workCards >= 5, `count=${workCards}`)
  await page.getByRole('tab', { name: /Health/i }).click()
  const healthCards = await page.locator('.guide-card').count()
  check('health guides present', healthCards >= 5, `count=${healthCards}`)
  const spokenBeforeGuide = await page.evaluate(() => window.__spoken.length)
  await page.locator('.guide-card').first().click()
  await page.waitForFunction((before) => document.querySelectorAll('.chat-card').length === before + 1, cardsBefore, { timeout: 8000 })
  check('guide tap adds a card', (await page.locator('.chat-card').count()) === cardsBefore + 1)
  check('guide sheet closes after tap', (await page.locator('.guides-panel').count()) === 0)
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeGuide, { timeout: 5000 })
  const spokenGuide = await page.evaluate(() => window.__spoken.at(-1))
  check('guide is spoken in local language', Boolean(spokenGuide && spokenGuide.lang === 'ta-IN'), JSON.stringify(spokenGuide))
  check('guide card marked', (await page.locator('.origin-guide').count()) >= 1)
  await page.screenshot({ path: `${SHOTS}/04-guide-card.png` })

  /* Feedback + replay ----------------------------------------------- */
  console.log('\n== feedback and replay ==')
  await page.getByRole('button', { name: 'Understood — thumbs up' }).first().click()
  check('thumbs-up is selected', (await page.locator('.feedback-btn.up.is-chosen').count()) === 1)
  check('feedback toast', (await page.getByText('Thank you — marked as understood.').count()) === 1)
  await page.getByRole('button', { name: /Replay Audio/i }).first().click()
  await page.waitForSelector('.chat-audio-chip.is-speaking')
  check('speaking chip appears on replay', (await page.locator('.chat-audio-chip.is-speaking').count()) === 1)
  await page.waitForFunction(() => !document.querySelector('.chat-audio-chip.is-speaking'), null, { timeout: 5000 })
  check('speaking chip clears', (await page.locator('.chat-audio-chip.is-speaking').count()) === 0)

  /* Emergency ------------------------------------------------------- */
  console.log('\n== emergency mode ==')
  await page.getByRole('button', { name: 'Open Emergency Mode' }).click()
  await page.waitForSelector('.emergency-screen')
  check('emergency headline', (await page.locator('#emergency-title').innerText()) === 'Emergency!')
  check('108 ambulance link', (await page.locator('a.dial-btn.ambulance').getAttribute('href')) === 'tel:108')
  check('112 emergency link', (await page.locator('a.dial-btn.all-emergency').getAttribute('href')) === 'tel:112')
  check('five emergency languages', (await page.locator('.emergency-lang-pill').count()) === 5)
  const emergencySpokenBefore = (await page.evaluate(() => window.__spoken.length))
  await page.locator('.emergency-lang-pill').filter({ hasText: 'ಕನ್ನಡ' }).click()
  await page.waitForFunction((before) => window.__spoken.length > before, emergencySpokenBefore, { timeout: 5000 })
  const emergencySpoken = await page.evaluate(() => window.__spoken.at(-1))
  check('emergency speaks Kannada', emergencySpoken.lang === 'kn-IN', JSON.stringify(emergencySpoken))
  await page.screenshot({ path: `${SHOTS}/05-emergency.png` })
  await page.getByRole('button', { name: 'Close emergency mode' }).click()
  await page.waitForFunction(() => !document.querySelector('.emergency-screen'))
  check('emergency closes', (await page.locator('.emergency-screen').count()) === 0)

  /* Settings, persistence, AI fallback ------------------------------ */
  console.log('\n== settings ==')
  await page.getByRole('button', { name: 'Open settings' }).click()
  await page.waitForSelector('.settings-panel')
  const keyInput = page.locator('input[placeholder="sk-… (optional)"]')
  await keyInput.fill('sk-test-123')
  await page.waitForTimeout(5600) // a toast expiry re-renders the app; draft must survive
  check('settings draft survives parent re-render', (await keyInput.inputValue()) === 'sk-test-123')
  await page.screenshot({ path: `${SHOTS}/06-settings.png` })
  await page.getByRole('button', { name: /Save settings/i }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))
  check('AI ready chip after save', (await page.locator('.mode-chip.ai').count()) === 1)
  check('AI key stored', (await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.settings.v1') ?? '{}').apiKey)) === 'sk-test-123')

  // AI success path: a valid JSON reply must become an AI-translated card.
  await page.route('**/chat/completions', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                translation: 'சேஃப்டி ஹெல்மெட் தேவை.',
                phonetic: 'Safety helmet venum.',
              }),
            },
          },
        ],
      }),
    }),
  )
  await page.getByRole('button', { name: 'Open settings' }).click()
  await page.waitForSelector('.settings-panel')
  const cardsBeforeAi = await page.locator('.chat-card').count()
  const aiTrialInput = page.locator('input[aria-label="Text trial input"]')
  await aiTrialInput.fill('मुझे सेफ्टी हेलमेट चाहिए')
  await aiTrialInput.press('Enter')
  await page.waitForFunction((before) => document.querySelectorAll('.chat-card').length === before + 1, cardsBeforeAi, {
    timeout: 15000,
  })
  const aiTranslation = await page.locator('.chat-card .translation-text').last().innerText()
  check('AI success translation is shown', aiTranslation.includes('சேஃப்டி ஹெல்மெட்'), aiTranslation)
  check('AI card has no fallback note', (await page.locator('.card-api-note').count()) === 0)
  await page.unroute('**/chat/completions')

  await page.route('**/chat/completions', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: { message: 'test upstream failure' } }),
    }),
  )

  await page.getByRole('button', { name: 'Open settings' }).click()
  await page.waitForSelector('.settings-panel')
  const trialInput = page.locator('input[aria-label="Text trial input"]')
  await trialInput.fill('मुझे सेफ्टी हेलमेट चाहिए')
  await trialInput.press('Enter')
  await page.waitForFunction(() => !document.querySelector('.settings-panel'), null, { timeout: 5000 })
  check('Enter runs text trial', (await page.locator('.settings-panel').count()) === 0)
  await page.waitForSelector('.card-api-note', { timeout: 15000 })
  check('AI failure falls back to offline card', (await page.locator('.card-api-note').count()) === 1)
  check('fallback toast shown', (await page.getByText(/AI unavailable/i).count()) >= 1)
  check('typed trial card marked', (await page.locator('.origin-text').count()) >= 1)

  // Clear the key and confirm the offline chip returns.
  await page.getByRole('button', { name: 'Open settings' }).click()
  await page.waitForSelector('.settings-panel')
  await page.getByRole('button', { name: 'Clear keys' }).click()
  await page.getByRole('button', { name: /Save settings/i }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))
  check('offline ready chip after clearing keys', (await page.locator('.mode-chip.offline').count()) === 1)

  /* Clear chat ------------------------------------------------------ */
  console.log('\n== clear chat ==')
  await page.getByRole('button', { name: 'Clear conversation' }).click()
  await page.waitForSelector('.chat-empty')
  check('chat clears', (await page.locator('.chat-card').count()) === 0)
  check('empty prompt returns', (await page.getByText('No reading. No typing.').count()) === 1)

  /* Hold-to-talk, both directions ---------------------------------- */
  console.log('\n== hold to talk ==')
  // Emergency mode left Kannada selected; reset to the default pair for PTT.
  await page.locator('.zone-labour .lang-pill').filter({ hasText: 'भोजपुरी' }).click()
  await page.locator('.zone-local .lang-pill').filter({ hasText: 'தமிழ்' }).click()
  const holdButton = async (zone) => {
    const button = page.locator(`${zone} .talk-button`)
    const box = await button.boundingBox()
    if (!box) throw new Error(`No talk button in ${zone}`)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(850)
  }

  const spokenBeforeLabour = await page.evaluate(() => window.__spoken.length)
  await holdButton('.zone-labour')
  check('labour zone enters listening state', (await page.locator('.zone-labour.is-listening').count()) === 1)
  check('language pills lock while listening', await page.locator('.zone-labour .lang-pill').first().isDisabled())
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 1, null, { timeout: 12000 })
  const labourCard = page.locator('.chat-card').first()
  const labourSaid = await labourCard.locator('.said-text').innerText()
  const labourRoute = await labourCard.locator('.card-route').innerText()
  check('labour PTT transcribes speech', labourSaid.includes('हेलमेट'), labourSaid)
  check('labour PTT translates to Tamil', labourRoute.includes('தமிழ்'), labourRoute)
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeLabour, { timeout: 6000 })
  check('labour PTT is spoken', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'ta-IN')

  const spokenBeforeLocal = await page.evaluate(() => window.__spoken.length)
  await holdButton('.zone-local')
  check('local zone enters listening state', (await page.locator('.zone-local.is-listening').count()) === 1)
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 2, null, { timeout: 12000 })
  const localCard = page.locator('.chat-card').nth(1)
  const localSaid = await localCard.locator('.said-text').innerText()
  const localRoute = await localCard.locator('.card-route').innerText()
  check('local PTT transcribes Tamil', localSaid.includes('காய்ச்சல்'), localSaid)
  check('local PTT translates to Bhojpuri', localRoute.includes('भोजपुरी'), localRoute)
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeLocal, { timeout: 6000 })
  check('local PTT is spoken with Hindi voice', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'hi-IN')
  await page.screenshot({ path: `${SHOTS}/09-ptt-cards.png` })

  /* Cancelling a turn that is already translating ------------------ */
  console.log('\n== cancel in-flight translation ==')
  await page.evaluate(() => {
    window.__recognitionDelay = 1200
  })
  const cardsBeforeCancel = await page.locator('.chat-card').count()
  const spokenBeforeCancel = await page.evaluate(() => window.__spoken.length)
  await holdButton('.zone-labour')
  await page.mouse.up()
  await page.waitForSelector('.live-bubble.is-processing', { timeout: 3000 })
  await page.getByRole('button', { name: 'Open picture guides' }).click()
  await page.waitForSelector('.guides-panel')
  await page.waitForTimeout(1700)
  check('cancelled turn adds no card', (await page.locator('.chat-card').count()) === cardsBeforeCancel)
  check('cancelled turn stays silent', (await page.evaluate(() => window.__spoken.length)) === spokenBeforeCancel)
  check('cancelled turn leaves guides open', (await page.locator('.guides-panel').count()) === 1)
  await page.getByRole('button', { name: 'Close guides' }).click()
  await page.evaluate(() => {
    window.__recognitionDelay = 40
  })

  check('no console or page errors (390x844)', errors.length === 0, errors.join(' | '))
  await context.close()

  /* ---------------------------------------------------------------- */
  /* 360 x 640 — small phone                                          */
  /* ---------------------------------------------------------------- */
  console.log('\n== 360x640 layout ==')
  const small = await openPage(360, 640)
  const smallOverflow = await small.page.evaluate(() => {
    const shell = document.querySelector('.app-shell')
    const chat = document.querySelector('.chat-shell')?.getBoundingClientRect()
    const labour = document.querySelector('.zone-labour')?.getBoundingClientRect()
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      shell: shell ? shell.scrollWidth - shell.clientWidth : 0,
      zones: [...document.querySelectorAll('.talk-zone')].map((zone) => zone.scrollWidth - zone.clientWidth),
      rows: [...document.querySelectorAll('.lang-row')].map((row) => row.scrollWidth - row.clientWidth),
      chatHeight: chat?.height ?? 0,
      chatBottom: chat?.bottom ?? 0,
      labourTop: labour?.top ?? 0,
      labourBottom: labour?.bottom ?? 0,
      viewport: window.innerHeight,
    }
  })
  check('small phone has no horizontal overflow', smallOverflow.doc <= 1 && smallOverflow.shell <= 1 && smallOverflow.zones.every((v) => v <= 1) && smallOverflow.rows.every((v) => v <= 1), JSON.stringify(smallOverflow))
  check('small phone keeps a readable chat', smallOverflow.chatHeight >= 130, JSON.stringify(smallOverflow))
  check('small phone sections fit', smallOverflow.chatBottom <= smallOverflow.labourTop + 1 && smallOverflow.labourBottom <= smallOverflow.viewport + 1, JSON.stringify(smallOverflow))
  const smallTalk = await small.page.locator('.zone-local .talk-button').boundingBox()
  check('small phone talk button stays 96px', Boolean(smallTalk && Math.round(smallTalk.width) === 96 && Math.round(smallTalk.height) === 96), JSON.stringify(smallTalk))
  check('header buttons all visible', (await small.page.locator('.header-actions .header-btn').count()) === 4)
  await small.page.screenshot({ path: `${SHOTS}/07-small-phone.png` })

  // Sample playback must still work at the small size.
  await small.page.getByRole('button', { name: 'Simulate Sample Conversation' }).click()
  await small.page.locator('.sample-card').first().click()
  await small.page.waitForFunction(() => document.querySelectorAll('.chat-card').length >= 2, null, { timeout: 15000 })
  check('small phone sample cards render', (await small.page.locator('.chat-card').count()) >= 2)
  check('no console or page errors (360x640)', small.errors.length === 0, small.errors.join(' | '))
  await small.context.close()

  /* ---------------------------------------------------------------- */
  /* Desktop                                                          */
  /* ---------------------------------------------------------------- */
  console.log('\n== desktop ==')
  const desktop = await openPage(1280, 900)
  const desktopLayout = await desktop.page.evaluate(() => {
    const shell = document.querySelector('.app-shell')?.getBoundingClientRect()
    return { shellWidth: shell?.width ?? 0, viewport: window.innerWidth }
  })
  check('desktop shell is centred and capped', desktopLayout.shellWidth <= 860 && desktopLayout.shellWidth > 600, JSON.stringify(desktopLayout))
  check('no console or page errors (desktop)', desktop.errors.length === 0, desktop.errors.join(' | '))
  await desktop.page.screenshot({ path: `${SHOTS}/08-desktop.png` })
  await desktop.context.close()
} catch (error) {
  failures.push(`fatal: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
  console.error('\nFATAL:', error)
} finally {
  await browser.close()
}

console.log(`\n${passes.length} passed, ${failures.length} failed`)
if (failures.length) {
  console.log('\nFailures:')
  for (const failure of failures) console.log(` - ${failure}`)
  process.exit(1)
}
