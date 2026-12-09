import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findBrowserExecutable, speechStub } from './chrome.mjs'

const BASE = process.env.VANISETU_URL ?? 'http://127.0.0.1:4173'
const SHOTS = process.env.VANISETU_SHOTS_DIR ?? join(tmpdir(), 'vanisetu-shots')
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

async function openPage(width, height, path = '/') {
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
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  return { context, page, errors }
}

const goWalkie = (page) => page.getByRole('button', { name: 'Walkie-Talkie', exact: true }).click()
const goGuides = (page) => page.getByRole('button', { name: 'Guides', exact: true }).click()
const goLog = (page) => page.getByRole('button', { name: 'Log', exact: true }).click()
const goSettingsTab = (page) => page.getByRole('button', { name: 'Settings', exact: true }).click()

async function openSettings(page) {
  if ((await page.locator('.settings-panel').count()) === 0) {
    if (await page.locator('.walk-status').count()) {
      await page.locator('.walk-status').click()
    } else {
      await goSettingsTab(page)
    }
  }
  await page.waitForSelector('.settings-panel')
}

async function closeSettings(page) {
  await page.getByRole('button', { name: 'Close settings' }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))
}

async function selectLang(page, role, nativeName) {
  const panel = role === 'Local' ? '.walk-panel.is-local' : '.walk-panel.is-labour'
  await page.locator(`${panel} .lang-trigger`).click()
  const popover = page.locator(`.lang-popover[aria-label="${role} language"]`)
  await popover.waitFor({ state: 'visible' })
  await popover.locator('.lang-pill').filter({ hasText: nativeName }).click()
  await page.waitForFunction(() => !document.querySelector('.lang-popover'))
}

async function logCardCount(page) {
  await goLog(page)
  await page.waitForTimeout(160)
  const count = await page.locator('.chat-card').count()
  return count
}

async function holdButton(page, selector, durationMs) {
  const button = page.locator(selector)
  await button.scrollIntoViewIfNeeded()
  const box = await button.boundingBox()
  if (!box) throw new Error(`No element for ${selector}`)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(durationMs)
  await page.mouse.up()
}

try {
  /* ---------------------------------------------------------------- */
  /* 390 x 844 — walkie-talkie home                                   */
  /* ---------------------------------------------------------------- */
  console.log('\n== 390x844 walkie layout ==')
  const { context, page, errors } = await openPage(390, 844)

  check('app title', (await page.title()).includes('VaniSetu'))
  check('default daylight theme', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light')
  check('two walkie panels', (await page.locator('.walk-panel').count()) === 2)
  check('local panel present', (await page.locator('.walk-panel.is-local').count()) === 1)
  check('worker panel present', (await page.locator('.walk-panel.is-labour').count()) === 1)

  const localFill = await page.evaluate(() => getComputedStyle(document.querySelector('.walk-panel.is-local .lang-trigger')).backgroundColor)
  const workerFill = await page.evaluate(() => getComputedStyle(document.querySelector('.walk-panel.is-labour .lang-trigger')).backgroundColor)
  check('local signal panel uses deep green', localFill === 'rgb(14, 90, 74)', localFill)
  check('worker signal panel uses field orange', workerFill === 'rgb(180, 83, 31)', workerFill)

  const controls = await page.locator('.walk-controls > *').count()
  check('control strip has status, flip, guides, SOS', controls === 4, `count=${controls}`)
  check('four primary tabs', (await page.locator('.tab-btn').count()) === 4)
  check('status pill reads offline guided', (await page.locator('.walk-status').innerText()).toLowerCase().includes('offline'), await page.locator('.walk-status').innerText())

  const localTrigger = await page.locator('.walk-panel.is-local .lang-trigger').innerText()
  const workerTrigger = await page.locator('.walk-panel.is-labour .lang-trigger').innerText()
  check('local language trigger shows Tamil', localTrigger.includes('தமிழ்') && localTrigger.includes('TAMIL'), localTrigger)
  check('worker language trigger shows Bhojpuri', workerTrigger.includes('भोजपुरी') && workerTrigger.includes('BHOJPURI'), workerTrigger)

  const workerCard = await page.locator('.walk-panel.is-labour .walk-card-text').innerText()
  const localCard = await page.locator('.walk-panel.is-local .walk-card-text').innerText()
  check('worker card starts on helmet picture guide', workerCard.includes('हेलमेट'), workerCard)
  check('local card shows the Tamil translation', localCard.includes('ஹெல்மெட்'), localCard)
  check('both cards show phonetic hints', (await page.locator('.walk-card-phon').count()) === 2)
  check('worker talk button uses native hold hint', (await page.locator('.walk-panel.is-labour .talk-button-title').innerText()).includes('दबा के बोलीं'), await page.locator('.walk-panel.is-labour .talk-button-title').innerText())

  const talkBox = await page.locator('.walk-panel.is-labour .talk-button').boundingBox()
  check(
    'full-width hold-to-talk button has a large touch target',
    Boolean(talkBox && talkBox.width >= 300 && talkBox.height >= 70),
    JSON.stringify(talkBox),
  )

  const overflow = await page.evaluate(() => {
    const shell = document.querySelector('.app-shell')
    const screen = document.querySelector('.walkie-screen')
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      shell: shell ? shell.scrollWidth - shell.clientWidth : 0,
      walkie: screen ? screen.scrollWidth - screen.clientWidth : 0,
    }
  })
  check('no horizontal page overflow', overflow.doc <= 1, JSON.stringify(overflow))
  check('no shell overflow', overflow.shell <= 1, JSON.stringify(overflow))
  check('no walkie-screen overflow', overflow.walkie <= 1, JSON.stringify(overflow))

  const layout = await page.evaluate(() => {
    const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect()
    const local = rect('.walk-panel.is-local')
    const controlsEl = rect('.walk-controls')
    const worker = rect('.walk-panel.is-labour')
    const tab = rect('.tab-bar')
    return {
      localBottom: local?.bottom ?? 0,
      controlsTop: controlsEl?.top ?? 0,
      controlsBottom: controlsEl?.bottom ?? 0,
      workerTop: worker?.top ?? 0,
      workerBottom: worker?.bottom ?? 0,
      tabTop: tab?.top ?? 0,
      viewport: window.innerHeight,
    }
  })
  check(
    'panels and control strip do not overlap',
    layout.localBottom <= layout.controlsTop + 1 &&
      layout.controlsBottom <= layout.workerTop + 1 &&
      layout.workerBottom <= layout.tabTop + 1,
    JSON.stringify(layout),
  )
  check('tab bar sits inside the viewport', layout.tabTop > 0 && layout.tabTop < layout.viewport)
  await page.screenshot({ path: `${SHOTS}/01-walkie-daylight.png` })

  /* Language pickers ------------------------------------------------- */
  console.log('\n== language pickers ==')
  await page.locator('.walk-panel.is-local .lang-trigger').click()
  await page.waitForSelector('.lang-popover[aria-label="Local language"]')
  check('eight local language options', (await page.locator('.lang-popover .lang-pill').count()) === 8)
  await page.screenshot({ path: `${SHOTS}/01b-lang-local.png` })
  await page.locator('.lang-popover .lang-pill').filter({ hasText: 'ಕನ್ನಡ' }).click()
  await page.waitForFunction(() => !document.querySelector('.lang-popover'))
  const kannadaCard = await page.locator('.walk-panel.is-local .walk-card-text').innerText()
  check('local card switches to Kannada script', kannadaCard.includes('ಹೆಲ್ಮೆಟ್'), kannadaCard)
  await selectLang(page, 'Local', 'తెలుగు')
  const teluguCard = await page.locator('.walk-panel.is-local .walk-card-text').innerText()
  check('local card switches to Telugu script', teluguCard.includes('హెల్మెట్'), teluguCard)
  await selectLang(page, 'Local', 'English')
  const englishCard = await page.locator('.walk-panel.is-local .walk-card-text').innerText()
  check('local card switches to English', englishCard.includes('safety helmet'), englishCard)
  await selectLang(page, 'Local', 'தமிழ்')

  await page.locator('.walk-panel.is-labour .lang-trigger').click()
  await page.waitForSelector('.lang-popover[aria-label="Worker language"]')
  check('five worker language options', (await page.locator('.lang-popover .lang-pill').count()) === 5)
  await page.locator('.lang-popover .lang-pill').filter({ hasText: 'ଓଡ଼ିଆ' }).click()
  await page.waitForFunction(() => !document.querySelector('.lang-popover'))
  const odiaCard = await page.locator('.walk-panel.is-labour .walk-card-text').innerText()
  check('worker card switches to Odia script', odiaCard.includes('ହେଲମେଟ'), odiaCard)
  await selectLang(page, 'Worker', 'తెలుగు')
  const teluguWorkerCard = await page.locator('.walk-panel.is-labour .walk-card-text').innerText()
  check('worker card switches to Telugu script', teluguWorkerCard.includes('హెల్మెట్'), teluguWorkerCard)
  await selectLang(page, 'Worker', 'भोजपुरी')

  /* Table flip ------------------------------------------------------- */
  console.log('\n== table flip ==')
  await page.getByRole('button', { name: /Flip the local area/i }).click()
  await page.waitForFunction(() => document.querySelector('.walk-panel.is-local')?.classList.contains('is-flipped'))
  check(
    'local panel flips 180 degrees',
    await page.evaluate(() => getComputedStyle(document.querySelector('.walk-panel.is-local')).transform !== 'none'),
  )
  check('flip control reports pressed', (await page.getByRole('button', { name: /Flip the local area/i }).getAttribute('aria-pressed')) === 'true')
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${SHOTS}/02-flipped.png` })
  await page.getByRole('button', { name: /Flip the local area/i }).click()
  await page.waitForFunction(() => !document.querySelector('.walk-panel.is-local.is-flipped'))

  /* Settings + theme ------------------------------------------------- */
  console.log('\n== settings sheet and theme ==')
  await openSettings(page)
  check('settings sheet opens from the status pill', (await page.locator('.settings-panel').count()) === 1)
  check('four AI preset chips available', (await page.locator('.ai-preset-chip').count()) === 4)
  check('settings exposes shift log and sample tools', (await page.locator('.settings-tool-btn').count()) === 2)
  await page.getByRole('button', { name: 'Obsidian' }).click()
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  check('obsidian dark theme applied', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark')
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${SHOTS}/03-settings-obsidian.png` })
  await page.getByRole('button', { name: 'Daylight' }).click()
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
  await closeSettings(page)
  check('settings sheet closes cleanly', (await page.locator('.settings-panel').count()) === 0)

  /* Quick phrase chips + replay + billboard -------------------------- */
  console.log('\n== quick phrases ==')
  check('four quick worker phrase chips', (await page.locator('.walk-chip').count()) === 4)
  const chipLabels = await page.locator('.walk-chip span').allInnerTexts()
  check('quick chips use worker native script', chipLabels.every((label) => /[^\u0000-\u007F]/.test(label)), chipLabels.join(' · '))
  const spokenBeforeChip = await page.evaluate(() => window.__spoken.length)
  await page.locator('.walk-chip').first().click()
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeChip, { timeout: 5000 })
  check('quick phrase speaks the local translation', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'ta-IN')
  check('quick phrase appears in the conversation log', (await logCardCount(page)) === 1)
  await page.screenshot({ path: `${SHOTS}/04-log-quick-phrase.png` })

  const quickReplyNative = await page.locator('.quick-reply-chip .quick-reply-native').first().innerText()
  check('quick reply chip shows localized native script', /[^\u0000-\u007F]/.test(quickReplyNative), quickReplyNative)
  const spokenBeforeReply = await page.evaluate(() => window.__spoken.length)
  await page.locator('.quick-reply-chip').first().click()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 2, null, { timeout: 5000 })
  check('quick reply appends opposite-side card', (await page.locator('.origin-reply').count()) === 1)
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeReply, { timeout: 5000 })
  check('quick reply speaks in worker language', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'hi-IN')

  await page.locator('.show-card-btn').last().click()
  await page.waitForSelector('.billboard-card')
  const billboardText = await page.locator('.billboard-translation').innerText()
  check('fullscreen billboard shows large translation', billboardText.trim().length > 4, billboardText)
  const spokenBeforeBillboard = await page.evaluate(() => window.__spoken.length)
  await page.locator('.billboard-speak-btn').click()
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeBillboard, { timeout: 5000 })
  check('billboard replay speaks aloud', true)
  await page.getByRole('button', { name: 'Close large card' }).click()
  await page.waitForFunction(() => !document.querySelector('.billboard-card'))

  await page.getByRole('button', { name: 'Understood — thumbs up' }).first().click()
  check('thumbs-up feedback is selected', (await page.locator('.feedback-btn.up.is-chosen').count()) === 1)
  check('feedback toast shown', (await page.getByText('Thank you — marked as understood.').count()) === 1)
  await page.getByRole('button', { name: /Replay Audio/i }).first().click()
  await page.waitForSelector('.chat-audio-chip.is-speaking')
  check('replay marks the card as speaking', (await page.locator('.chat-audio-chip.is-speaking').count()) === 1)
  await page.waitForFunction(() => !document.querySelector('.chat-audio-chip.is-speaking'), null, { timeout: 5000 })
  check('speaking chip clears after replay', (await page.locator('.chat-audio-chip.is-speaking').count()) === 0)

  /* Walkie card -> billboard ---------------------------------------- */
  await goWalkie(page)
  await page.locator('.walk-panel.is-local .walk-card').click()
  await page.waitForSelector('.billboard-card')
  check('tapping a walkie card opens the large card', (await page.locator('.billboard-card').count()) === 1)
  await page.getByRole('button', { name: 'Close large card' }).click()
  await page.waitForFunction(() => !document.querySelector('.billboard-card'))

  /* Picture guides screen ------------------------------------------- */
  console.log('\n== picture guides screen ==')
  await page.getByRole('button', { name: 'Open picture guides' }).click()
  await page.waitForSelector('.guides-screen')
  check('guided screen title', (await page.locator('.guides-title').innerText()) === 'Picture Guides')
  check('guides offline banner present', (await page.locator('.guides-offline-banner').count()) === 1)
  check('four featured guide tiles', (await page.locator('.guide-tile').count()) === 4)
  const allGuidesLabel = await page.locator('.guides-all-btn').innerText()
  check('all picture guides button present', /all \d{2} picture guides/i.test(allGuidesLabel), allGuidesLabel)
  check(
    'nearby relay is honestly disabled in web build',
    await page.locator('.guides-relay-btn').isDisabled(),
  )
  await page.screenshot({ path: `${SHOTS}/05-guides-screen.png` })

  const spokenBeforeGuide = await page.evaluate(() => window.__spoken.length)
  await page.locator('.guide-tile').nth(1).click()
  await page.waitForFunction(() => !document.querySelector('.guides-screen'))
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeGuide, { timeout: 5000 })
  const guideSpoken = await page.evaluate(() => window.__spoken.at(-1))
  check('guide tile speaks the local language', guideSpoken.lang === 'ta-IN', JSON.stringify(guideSpoken))
  const cutCard = await page.locator('.walk-panel.is-local .walk-card-text').innerText()
  check('guide tile updates the local walkie card', cutCard.includes('ரத்தம்'), cutCard)
  check('guide tap is stored in the log', (await logCardCount(page)) === 3)
  check('guide card is marked as a picture guide', (await page.locator('.origin-guide').count()) >= 1)
  await page.screenshot({ path: `${SHOTS}/06-log-guide-card.png` })

  /* SOS hold on guides screen --------------------------------------- */
  console.log('\n== SOS hold ==')
  await goGuides(page)
  const sosBadge = page.locator('.guides-sos-badge')
  await sosBadge.scrollIntoViewIfNeeded()
  const sosBox = await sosBadge.boundingBox()
  if (!sosBox) throw new Error('No SOS badge')
  await page.mouse.move(sosBox.x + sosBox.width / 2, sosBox.y + sosBox.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(950)
  check('SOS shows hold progress', (await page.locator('.guides-sos-copy strong').innerText()).includes('Keep holding'))
  await page.mouse.up()
  await page.waitForTimeout(250)
  check('short SOS hold is cancelled', (await page.locator('.emergency-screen').count()) === 0)
  await page.mouse.move(sosBox.x + sosBox.width / 2, sosBox.y + sosBox.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(2250)
  await page.mouse.up()
  await page.waitForSelector('.emergency-screen', { timeout: 5000 })
  check('2 second SOS hold opens Emergency Mode', (await page.locator('.emergency-screen').count()) === 1)
  check('emergency headline', (await page.locator('#emergency-title').innerText()) === 'Emergency')
  check('108 ambulance link', (await page.locator('a.dial-btn.ambulance').getAttribute('href')) === 'tel:108')
  check('112 emergency link', (await page.locator('a.dial-btn.all-emergency').getAttribute('href')) === 'tel:112')
  check('eight emergency languages', (await page.locator('.emergency-lang-pill').count()) === 8)
  const emergencySpokenBefore = await page.evaluate(() => window.__spoken.length)
  await page.locator('.emergency-lang-pill').filter({ hasText: 'ಕನ್ನಡ' }).click()
  await page.waitForFunction((before) => window.__spoken.length > before, emergencySpokenBefore, { timeout: 5000 })
  check('emergency speaks Kannada', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'kn-IN')
  await page.screenshot({ path: `${SHOTS}/07-emergency.png` })
  await page.getByRole('button', { name: 'Close emergency mode' }).click()
  await page.waitForFunction(() => !document.querySelector('.emergency-screen'))
  check('emergency closes back to guides', (await page.locator('.guides-screen').count()) === 1)
  await page.getByRole('button', { name: 'Back to walkie-talkie' }).click()
  await page.waitForFunction(() => !document.querySelector('.guides-screen'))
  await selectLang(page, 'Local', 'தமிழ்')
  check('local language resets to Tamil after emergency', (await page.locator('.walk-panel.is-local .lang-trigger').innerText()).includes('தமிழ்'))

  /* All guides sheet ------------------------------------------------- */
  console.log('\n== all guides sheet ==')
  await goGuides(page)
  await page.locator('.guides-all-btn').click()
  await page.waitForSelector('.guides-panel')
  check('three guide category tabs', (await page.locator('.guide-tab').count()) === 3)
  const workGuideCount = await page.locator('.guide-card').count()
  check('work guides populated', workGuideCount >= 5, `count=${workGuideCount}`)
  await page.getByRole('tab', { name: /Health/i }).click()
  check('health guides populated', (await page.locator('.guide-card').count()) >= 5)
  await page.getByRole('button', { name: 'Close guides' }).click()
  await page.waitForFunction(() => !document.querySelector('.guides-panel'))
  await goWalkie(page)

  /* Settings text trial + offline intelligence ---------------------- */
  console.log('\n== offline text trial ==')
  await goSettingsTab(page)
  await page.locator('input[aria-label="Text trial input"]').fill('आज की दिहाड़ी सात सौ पचास रुपये है')
  await page.locator('input[aria-label="Text trial input"]').press('Enter')
  await page.waitForFunction(() => !document.querySelector('.settings-panel'), null, { timeout: 5000 })
  check('Enter runs the text trial', (await page.locator('.settings-panel').count()) === 0)
  check('text trial returns to walkie view', (await page.locator('.walkie-screen').count()) === 1)
  const wageCardText = await page.locator('.walk-panel.is-local .walk-card-text').innerText()
  check('offline translation parses spoken Hindi number words (750)', wageCardText.includes('750'), wageCardText)
  check('typed trial is added to the log', (await logCardCount(page)) === 4)
  check('typed trial card is marked', (await page.locator('.origin-text').count()) >= 1)

  await goSettingsTab(page)
  await page.locator('input[aria-label="Text trial input"]').fill('मुझे दो दिन की छुट्टी और 1000 रुपये एडवांस चाहिए')
  await page.locator('input[aria-label="Text trial input"]').press('Enter')
  await page.waitForFunction(() => !document.querySelector('.settings-panel'), null, { timeout: 5000 })
  await goLog(page)
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 5, null, { timeout: 5000 })
  const compoundText = await page.locator('.chat-card .translation-text').last().innerText()
  check('compound input preserves leave and advance', compoundText.includes('லீவ்') && compoundText.includes('முன்பணம்'), compoundText)

  await goSettingsTab(page)
  await page.locator('input[aria-label="Text trial input"]').fill('seene mein dard aur saans mein dikkat')
  await page.locator('input[aria-label="Text trial input"]').press('Enter')
  await page.waitForFunction(() => !document.querySelector('.settings-panel'), null, { timeout: 5000 })
  await goLog(page)
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 6, null, { timeout: 5000 })
  const chestCard = page.locator('.chat-card').last()
  const chestText = await chestCard.locator('.translation-text').innerText()
  check('Hinglish urgent symptom matches Tamil hospital advice', chestText.includes('ஆஸ்பத்திரி'), chestText)
  check('Hinglish urgent symptom is a confident match', (await chestCard.locator('.card-warning').count()) === 0)

  /* Confirmation guard ----------------------------------------------- */
  console.log('\n== confirmation guard ==')
  await goSettingsTab(page)
  const spokenBeforeAmbiguous = await page.evaluate(() => window.__spoken.length)
  await page.locator('input[aria-label="Text trial input"]').fill('bhai kal kaam par aana hai')
  await page.locator('input[aria-label="Text trial input"]').press('Enter')
  await page.waitForFunction(() => !document.querySelector('.settings-panel'), null, { timeout: 5000 })
  await goLog(page)
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 7, null, { timeout: 5000 })
  await page.waitForTimeout(350)
  check('medium-confidence guess renders Did you mean card', (await page.locator('.confirm-guess-box').count()) === 1)
  check('guessed scenario is NOT auto-spoken', (await page.evaluate(() => window.__spoken.length)) === spokenBeforeAmbiguous)
  await page.locator('.confirm-guess-btn').first().click()
  await page.waitForFunction(() => !document.querySelector('.confirm-guess-box'), null, { timeout: 5000 })
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeAmbiguous, { timeout: 5000 })
  check('confirming picture option speaks Tamil aloud', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'ta-IN')

  await goSettingsTab(page)
  const spokenBeforeNoMatch = await page.evaluate(() => window.__spoken.length)
  await page.locator('input[aria-label="Text trial input"]').fill('आज मौसम बहुत अच्छा है')
  await page.locator('input[aria-label="Text trial input"]').press('Enter')
  await page.waitForFunction(() => !document.querySelector('.settings-panel'), null, { timeout: 5000 })
  await goLog(page)
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 8, null, { timeout: 5000 })
  await page.waitForTimeout(350)
  check('unrelated chitchat triggers polite no-match warning', (await page.locator('.chat-card').last().locator('.card-warning').count()) === 1)
  check('no-match chitchat is NOT auto-spoken', (await page.evaluate(() => window.__spoken.length)) === spokenBeforeNoMatch)

  /* AI translation + failure fallback ------------------------------- */
  console.log('\n== AI translation ==')
  await goSettingsTab(page)
  const keyInput = page.locator('input[placeholder="sk-… (optional)"]')
  await keyInput.fill('sk-test-123')
  await page.waitForTimeout(5600)
  check('settings draft survives parent re-render', (await keyInput.inputValue()) === 'sk-test-123')
  await page.getByRole('button', { name: /Save settings/i }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))
  await goWalkie(page)
  check('AI status after save', (await page.locator('.walk-status').innerText()).toLowerCase().includes('ai on'), await page.locator('.walk-status').innerText())
  check(
    'AI key stored',
    (await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.settings.v1') ?? '{}').apiKey)) === 'sk-test-123',
  )

  const aiBodies = []
  await page.route('**/chat/completions', (route) => {
    aiBodies.push(route.request().postDataJSON())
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
                entities: { amountInr: 750, overtimeHours: 2, category: 'pay' },
              }),
            },
          },
        ],
      }),
    })
  })
  await goLog(page)
  const cardsBeforeAi = await page.locator('.chat-card').count()
  await goSettingsTab(page)
  const aiTrialInput = page.locator('input[aria-label="Text trial input"]')
  await aiTrialInput.fill('मुझे सेफ्टी हेलमेट चाहिए')
  await aiTrialInput.press('Enter')
  await page.waitForFunction(() => !document.querySelector('.settings-panel'), null, { timeout: 5000 })
  await goLog(page)
  await page.waitForFunction((before) => document.querySelectorAll('.chat-card').length === before + 1, cardsBeforeAi, {
    timeout: 15000,
  })
  const aiTranslation = await page.locator('.chat-card .translation-text').last().innerText()
  check('AI success translation is shown', aiTranslation.includes('சேஃப்டி ஹெல்மெட்'), aiTranslation)
  check('AI card has no fallback note', (await page.locator('.card-api-note').count()) === 0)
  check('AI request includes conversation history', JSON.stringify(aiBodies[0]).includes('Recent conversation:'))
  check('AI card renders structured entity pills', (await page.locator('.chat-card').last().locator('.field-entity-pill').count()) >= 2)
  await page.unroute('**/chat/completions')

  await page.route('**/chat/completions', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: { message: 'test upstream failure' } }),
    }),
  )
  await goSettingsTab(page)
  await page.locator('input[aria-label="Text trial input"]').fill('मुझे सेफ्टी हेलमेट चाहिए')
  await page.locator('input[aria-label="Text trial input"]').press('Enter')
  await page.waitForFunction(() => !document.querySelector('.settings-panel'), null, { timeout: 5000 })
  await goLog(page)
  await page.waitForSelector('.card-api-note', { timeout: 15000 })
  check('AI failure falls back to an offline card', (await page.locator('.card-api-note').count()) === 1)
  check('fallback toast shown', (await page.getByText(/AI unavailable/i).count()) >= 1)
  await page.unroute('**/chat/completions')

  await goSettingsTab(page)
  await page.getByRole('button', { name: 'Clear keys' }).click()
  await page.getByRole('button', { name: /Save settings/i }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))
  await goWalkie(page)
  check('status returns to offline guided after clearing keys', (await page.locator('.walk-status').innerText()).toLowerCase().includes('offline'), await page.locator('.walk-status').innerText())

  /* Shift log -------------------------------------------------------- */
  console.log('\n== shift log ==')
  await goSettingsTab(page)
  await page.locator('.settings-tool-btn').filter({ hasText: 'Shift log' }).click()
  await page.waitForSelector('.shift-log-panel')
  const shiftItems = await page.locator('.shift-log-item').count()
  check('shift log lists the shift turns', shiftItems >= 2, `count=${shiftItems}`)
  const waHref = await page.locator('.shift-whatsapp-link').getAttribute('href')
  check('shift log includes WhatsApp receipt link', Boolean(waHref && waHref.startsWith('https://wa.me/?text=')), waHref)
  const spokenBeforeShift = await page.evaluate(() => window.__spoken.length)
  await page.getByRole('button', { name: 'Hear shift summary aloud' }).click()
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeShift, { timeout: 5000 })
  check('shift log speaks native summary aloud', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'hi-IN')
  await page.getByRole('button', { name: 'Close shift log' }).click()
  await page.waitForFunction(() => !document.querySelector('.shift-log-panel'))

  /* Clear conversation ---------------------------------------------- */
  console.log('\n== clear conversation ==')
  await goLog(page)
  await page.getByRole('button', { name: 'Clear conversation' }).click()
  await page.waitForSelector('.chat-empty')
  check('chat clears from the log', (await page.locator('.chat-card').count()) === 0)
  check('empty prompt returns', (await page.getByText('Speak in your voice.', { exact: false }).count()) >= 1)
  await page.screenshot({ path: `${SHOTS}/08-log-empty.png` })

  /* Demo 1 ----------------------------------------------------------- */
  console.log('\n== sample conversation 1 ==')
  await openSettings(page)
  await page.locator('.settings-tool-btn').filter({ hasText: 'Play sample' }).click()
  await page.waitForSelector('.sample-card')
  check('two samples offered', (await page.locator('.sample-card').count()) === 2)
  await page.locator('.sample-card').first().click()
  await page.waitForSelector('.walk-demo-strip')
  check('demo ribbon appears on the walkie screen', (await page.locator('.walk-demo-strip').innerText()).toLowerCase().includes('sample'), await page.locator('.walk-demo-strip').innerText())
  await page.screenshot({ path: `${SHOTS}/09-demo-running.png` })
  await page.waitForFunction(() => !document.querySelector('.walk-demo-strip'), null, { timeout: 60000 })
  await goLog(page)
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 6, null, { timeout: 10000 })
  check('six bilingual demo cards', (await page.locator('.chat-card').count()) === 6)
  const spoken1 = await page.evaluate(() => window.__spoken)
  check('every sample turn is spoken', spoken1.length >= 6, `spoken=${spoken1.length}`)
  check('sample 1 uses Tamil voice', spoken1.some((item) => item.lang === 'ta-IN'))
  check('sample 1 uses Hindi voice', spoken1.some((item) => item.lang === 'hi-IN'))
  check('replay audio on every demo card', (await page.getByRole('button', { name: /Replay Audio/i }).count()) === 6)
  check('phonetics shown on demo cards', (await page.locator('.phonetic-line').count()) === 6)
  await page.screenshot({ path: `${SHOTS}/10-demo-log.png` })

  await goWalkie(page)
  await openSettings(page)
  await page.locator('.settings-tool-btn').filter({ hasText: 'Play sample' }).click()
  await page.waitForSelector('.sample-card')
  check('no stale stop toast after a completed demo', (await page.getByText('Sample conversation stopped.').count()) === 0)
  await page.getByRole('button', { name: 'Close samples' }).click()
  await page.waitForFunction(() => !document.querySelector('.simulate-panel'))

  /* Demo 2 (Odia) ---------------------------------------------------- */
  console.log('\n== sample conversation 2 ==')
  await openSettings(page)
  await page.locator('.settings-tool-btn').filter({ hasText: 'Play sample' }).click()
  await page.locator('.sample-card').nth(1).click()
  await page.waitForSelector('.walk-demo-strip')
  await page.waitForTimeout(4500)
  const stopDemoBtn = page.locator('.walk-demo-strip button')
  if (await stopDemoBtn.count()) await stopDemoBtn.click()
  await page.waitForFunction(() => !document.querySelector('.walk-demo-strip'))
  await goLog(page)
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length >= 2, null, { timeout: 5000 })
  const secondRoute = await page.locator('.chat-card').nth(1).locator('.card-route').innerText()
  check('second sample uses Odia turn', secondRoute.includes('ଓଡ଼ିଆ'), secondRoute)
  check('sample can be stopped', (await page.getByText('Sample conversation stopped.').count()) >= 1)

  /* Reset before the push-to-talk checks ---------------------------- */
  await page.getByRole('button', { name: 'Clear conversation' }).click()
  await page.waitForSelector('.chat-empty')
  check('demo conversation clears back to empty', (await page.locator('.chat-card').count()) === 0)

  /* Hold to talk ----------------------------------------------------- */
  console.log('\n== hold to talk ==')
  await goWalkie(page)
  await selectLang(page, 'Worker', 'भोजपुरी')
  await selectLang(page, 'Local', 'தமிழ்')
  const spokenBeforeLabour = await page.evaluate(() => window.__spoken.length)
  const labourButton = page.locator('.walk-panel.is-labour .talk-button')
  const labourBox = await labourButton.boundingBox()
  if (!labourBox) throw new Error('No labour talk button')
  await page.mouse.move(labourBox.x + labourBox.width / 2, labourBox.y + labourBox.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(850)
  check('worker hold enters listening state', (await page.locator('.walk-panel.is-labour .talk-button.is-active').count()) === 1)
  check('listening button shows the inline waveform', (await page.locator('.walk-panel.is-labour .talk-button-wave').count()) === 1)
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelectorAll('.walk-panel.is-local .walk-card-text').length === 1 && document.querySelector('.walk-panel.is-local .walk-card-text').textContent.includes('ஹெல்மெட்'), null, { timeout: 12000 })
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeLabour, { timeout: 6000 })
  check('worker PTT is spoken in Tamil', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'ta-IN')
  check('worker PTT adds one log card', (await logCardCount(page)) === 1)
  const labourCard = page.locator('.chat-card').first()
  check('worker PTT transcribes speech', (await labourCard.locator('.said-text').innerText()).includes('हेलमेट'))
  check('worker PTT translates to Tamil', (await labourCard.locator('.card-route').innerText()).includes('தமிழ்'))
  await page.screenshot({ path: `${SHOTS}/11-log-ptt.png` })

  await goWalkie(page)
  const localButton = page.locator('.walk-panel.is-local .talk-button')
  const localBox = await localButton.boundingBox()
  if (!localBox) throw new Error('No local talk button')
  await page.mouse.move(localBox.x + localBox.width / 2, localBox.y + localBox.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(850)
  check('local hold enters listening state', (await page.locator('.walk-panel.is-local .talk-button.is-active').count()) === 1)
  await page.mouse.up()
  await goLog(page)
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 2, null, { timeout: 12000 })
  const localCardEl = page.locator('.chat-card').nth(1)
  check('local PTT transcribes Tamil', (await localCardEl.locator('.said-text').innerText()).includes('காய்ச்சல்'))
  check('local PTT translates to Bhojpuri', (await localCardEl.locator('.card-route').innerText()).includes('भोजपुरी'))

  /* Cancel an in-flight translation --------------------------------- */
  console.log('\n== cancel in-flight translation ==')
  const cardsBeforeCancel = await page.locator('.chat-card').count()
  await goWalkie(page)
  await page.evaluate(() => {
    window.__recognitionDelay = 1200
  })
  const spokenBeforeCancel = await page.evaluate(() => window.__spoken.length)
  const cancelBox = await page.locator('.walk-panel.is-labour .talk-button').boundingBox()
  await page.mouse.move(cancelBox.x + cancelBox.width / 2, cancelBox.y + cancelBox.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(850)
  await page.mouse.up()
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: 'Open picture guides' }).click()
  await page.waitForSelector('.guides-screen')
  await page.waitForTimeout(1700)
  check('cancelled turn stays silent', (await page.evaluate(() => window.__spoken.length)) === spokenBeforeCancel)
  await goLog(page)
  await page.waitForTimeout(200)
  check('cancelled turn adds no card', (await page.locator('.chat-card').count()) === cardsBeforeCancel)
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
    const screen = document.querySelector('.walkie-screen')
    const buttons = [...document.querySelectorAll('.walk-panel .talk-button')].map((el) => {
      const r = el.getBoundingClientRect()
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }
    })
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      shell: shell ? shell.scrollWidth - shell.clientWidth : 0,
      walkie: screen ? screen.scrollWidth - screen.clientWidth : 0,
      buttons,
      tabs: document.querySelectorAll('.tab-btn').length,
      chips: document.querySelectorAll('.walk-chip').length,
    }
  })
  check(
    'small phone has no horizontal overflow',
    smallOverflow.doc <= 1 && smallOverflow.shell <= 1 && smallOverflow.walkie <= 1,
    JSON.stringify(smallOverflow),
  )
  check('small phone keeps both talk buttons', smallOverflow.buttons.length === 2, JSON.stringify(smallOverflow.buttons))
  check('small phone keeps four tabs', smallOverflow.tabs === 4)
  check('small phone keeps four quick chips', smallOverflow.chips === 4)
  await small.page.screenshot({ path: `${SHOTS}/12-small-phone.png` })

  await small.page.getByRole('button', { name: 'Guides', exact: true }).click()
  await small.page.waitForSelector('.guides-screen')
  const smallGuides = await small.page.evaluate(() => {
    const screen = document.querySelector('.guides-screen')
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      screen: screen ? screen.scrollWidth - screen.clientWidth : 0,
      tiles: document.querySelectorAll('.guide-tile').length,
    }
  })
  check(
    'small phone guides fit without horizontal overflow',
    smallGuides.doc <= 1 && smallGuides.screen <= 1 && smallGuides.tiles === 4,
    JSON.stringify(smallGuides),
  )
  await small.page.screenshot({ path: `${SHOTS}/13-small-guides.png` })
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
  check('desktop shell is centred and clean', desktopLayout.shellWidth <= 780 && desktopLayout.shellWidth > 600, JSON.stringify(desktopLayout))
  check('no console or page errors (desktop)', desktop.errors.length === 0, desktop.errors.join(' | '))
  await desktop.page.screenshot({ path: `${SHOTS}/14-desktop.png` })
  await desktop.context.close()

  /* ---------------------------------------------------------------- */
  /* ?demo=1 Preload                                                  */
  /* ---------------------------------------------------------------- */
  console.log('\n== ?demo=1 preload ==')
  const demo = await openPage(390, 844, '/?demo=1')
  await demo.page.waitForFunction(
    () => document.querySelector('.walk-panel.is-local .walk-card-text')?.textContent?.includes('700'),
    null,
    { timeout: 5000 },
  )
  const demoLocalCard = await demo.page.locator('.walk-panel.is-local .walk-card-text').innerText()
  check('?demo=1 shows the latest translation on the walkie screen', demoLocalCard.includes('700'), demoLocalCard)
  await goLog(demo.page)
  await demo.page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 2, null, { timeout: 5000 })
  check('?demo=1 preloads 2 sample cards immediately', (await demo.page.locator('.chat-card').count()) === 2)
  check('no console or page errors (?demo=1)', demo.errors.length === 0, demo.errors.join(' | '))
  await demo.context.close()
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
