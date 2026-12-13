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

/* Counts anything audible: a system voice utterance or a bundled clip. */
async function heardCount(page) {
  return page.evaluate(() => window.__spoken.length + window.__audioPlayed.length)
}

async function waitForHeard(page, before, timeout = 8000) {
  await page.waitForFunction(
    (previous) => window.__spoken.length + window.__audioPlayed.length > previous,
    before,
    { timeout },
  )
  return page.evaluate(() => {
    const spoken = window.__spoken.at(-1) ?? null
    const audio = window.__audioPlayed.at(-1) ?? ''
    const clip = audio.match(/([a-z0-9]+)\.(?:opus|mp3|wav)(?:$|\?)/)?.[1] ?? ''
    return { spoken, clip }
  })
}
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

async function dismissIntroPicker(page, langName = 'English') {
  const picker = page.locator('.intro-picker-view')
  if (!(await picker.isVisible().catch(() => false))) {
    await page.waitForSelector('#intro-stage', { timeout: 5000 })
    const startBtn = page.locator('.intro-cta-primary')
    await startBtn.waitFor({ state: 'visible', timeout: 5000 })
    if (!(await picker.isVisible().catch(() => false))) {
      await startBtn.click().catch(() => {})
    }
  }
  await picker.waitFor({ state: 'visible', timeout: 5000 })
  await page
    .locator('.intro-lang-tile-main')
    .filter({ hasText: langName })
    .first()
    .click()
  await page.waitForFunction(
    () => !document.querySelector('.intro-modal-card') && !document.querySelector('#intro-stage'),
    null,
    { timeout: 5000 },
  )
}

async function openPage(width, height, options = { autoDismissIntro: true }) {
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
  if (options.autoDismissIntro) {
    await dismissIntroPicker(page, 'English')
  }
  return { context, page, errors }
}

async function selectLang(page, roleLabel, nativeName) {
  const trigger = page.locator(`.lang-chip-wrap .lang-trigger[aria-label^="${roleLabel} language"]`)
  await trigger.click()
  const popover = page.locator(`.lang-popover[aria-label="${roleLabel} language"]`)
  await popover.waitFor({ state: 'visible' })
  await popover.locator('.lang-pill').filter({ hasText: nativeName }).click()
  await popover.waitFor({ state: 'detached' })
}

async function openSettingsViaHold(page) {
  const btn = page.getByRole('button', { name: 'Open settings' })
  const box = await btn.boundingBox()
  if (!box) throw new Error('No settings button')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(880)
  await page.mouse.up()
  await page.waitForFunction(() => document.querySelectorAll('.settings-panel').length === 1)
  // Let the sheet finish its enter transition so the trial input keeps the
  // state we type into (never a panel that is on its way out).
  await page.waitForTimeout(300)
}

/**
 * Wait for a card appended after `before` that matches a text needle and/or a
 * selector, then return that exact card. Tests use this instead of asserting an
 * absolute global card count, which is brittle when a delayed turn lands first.
 */
async function waitForNewCard(page, before, { needle = '', selector = '' } = {}, timeout = 15000) {
  let handle
  try {
    handle = await page.waitForFunction(
      ({ before: start, needle: text, selector: sel }) => {
        const cards = Array.from(document.querySelectorAll('.chat-card'))
        for (let index = start; index < cards.length; index += 1) {
          const card = cards[index]
          if (sel && !card.querySelector(sel)) continue
          if (text) {
            const content = Array.from(card.querySelectorAll('.translation-text'))
              .map((node) => node.textContent ?? '')
              .join(' ')
            if (!content.includes(text)) continue
          }
          return index
        }
        return false
      },
      { before, needle, selector },
      { timeout },
    )
  } catch (error) {
    const count = await page.locator('.chat-card').count()
    const lastCard = count
      ? (await page.locator('.chat-card').last().innerText()).replace(/\s+/g, ' ').slice(0, 400)
      : '(no cards)'
    throw new Error(
      `${error.message}\nneedle=${needle || '-'} selector=${selector || '-'} cardsBefore=${before} cardsNow=${count}\nlastCard=${lastCard}`,
    )
  }
  const index = await handle.jsonValue()
  return page.locator('.chat-card').nth(index)
}

/**
 * Fill the assessor text trial and submit it by clicking Try once React has
 * committed the typed value. Using the button avoids the Enter-before-commit
 * race that occasionally swallowed a submission; the dedicated "Enter runs
 * text trial" check still covers the keyboard path.
 */
async function submitTextTrial(page, text) {
  const panelOpen = page.locator('.text-trial-popup.is-open')
  if (!(await panelOpen.count())) {
    await page.getByRole('button', { name: 'Open assessor text trial' }).click()
    await page.waitForSelector('.text-trial-popup.is-open')
  }
  const input = page.locator('input[aria-label="Text trial input"]')
  await input.fill(text)
  await page.waitForFunction(() => {
    const button = document.querySelector('.trial-go')
    return button instanceof HTMLButtonElement && !button.disabled
  })
  await page.locator('.trial-go').click()
  await page.waitForFunction(() => !document.querySelector('.text-trial-popup.is-open'), null, { timeout: 5000 })
}

try {
  /* ---------------------------------------------------------------- */
  /* 390 x 844 — main handheld phone flow                             */
  /* ---------------------------------------------------------------- */
  console.log('\n== 390x844 intro + UI language + layout ==')
  const { context, page, errors } = await openPage(390, 844, { autoDismissIntro: false })

  await page.waitForSelector('#intro-stage.is-playing', { timeout: 4000 })
  check('full-screen intro stage shown (not boxed popup)', (await page.locator('.intro-fullscreen').count()) === 1 && (await page.locator('.intro-modal-card').count()) === 0)
  check('bouncy mic logo renders inside full-screen intro', (await page.locator('#intro-stage .intro-mic-svg').count()) === 1)
  await page.locator('#replay-btn').waitFor({ state: 'visible', timeout: 4000 })
  await page.locator('#replay-btn').click()
  check('replay intro button keeps stage active', (await page.locator('#intro-stage.is-playing').count()) === 1)
  await page.waitForTimeout(1600)
  const introOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('full-screen intro has no horizontal overflow', introOverflow <= 1, `overflow=${introOverflow}`)
  await page.screenshot({ path: `${SHOTS}/00-intro-stage.png` })
  await page.locator('.intro-cta-primary').waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.intro-cta-primary').click()
  await page.waitForSelector('.intro-picker-view', { timeout: 5000 })
  check(
    'start speaking opens 11-language popup over intro',
    (await page.locator('.intro-lang-tile').count()) === 11 &&
      (await page.locator('.intro-lang-grid[role="group"]').count()) === 1 &&
      (await page.locator('.intro-modal-card [role="option"], .intro-modal-card [role="listbox"]').count()) === 0,
  )
  await page.locator('.intro-lang-tile-main').filter({ hasText: 'తెలుగు' }).click()
  await page.waitForFunction(
    () => !document.querySelector('.intro-modal-card') && !document.querySelector('#intro-stage'),
    null,
    { timeout: 5000 },
  )
  check(
    'selecting Telugu closes intro & updates interface headline',
    (await page.locator('.empty-headline-native').innerText()).includes('మీ గొంతులో'),
  )

  await page.locator('.ui-lang-btn').click()
  await page.waitForSelector('.intro-picker-view', { timeout: 5000 })
  await page.locator('.intro-lang-tile-main').filter({ hasText: 'भोजपुरी' }).click()
  await page.waitForFunction(() => !document.querySelector('.intro-modal-card'), null, { timeout: 5000 })

  check('app title', (await page.title()).includes('VaniSetu'))
  check('default daylight theme', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light')
  check('two talk zones', (await page.locator('.talk-zone').count()) === 2)
  check('two clean language triggers', (await page.locator('.lang-trigger').count()) === 2)
  check('native-script empty headline shown', (await page.locator('.empty-headline-native').innerText()).includes('अपना आवाज'))
  check('empty UI language pill visible', (await page.locator('.empty-ui-lang-link').count()) === 1)
  const guideBtnText = await page.getByRole('button', { name: /Hear voice guide/ }).innerText()
  check('voice guide button does not misuse holdHint', !guideBtnText.includes('दबा के बोलीं') && guideBtnText.includes('सुनीं'), guideBtnText)
  const workerSub = await page.locator('.zone-labour .talk-button-sub').innerText()
  check('worker talk button shows native-script hint', workerSub.includes('दबा के बोलीं'), workerSub)
  const spokenBeforeWelcome = await page.evaluate(() => window.__spoken.length)
  await page.getByRole('button', { name: /Hear voice guide/ }).click()
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeWelcome, { timeout: 5000 })
  check('spoken voice guide plays in worker language', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'hi-IN')
  await page.waitForTimeout(260)

  await page.locator('.ui-lang-btn').click()
  await page.waitForSelector('.intro-picker-view', { timeout: 5000 })
  await page.locator('.intro-lang-tile-main').filter({ hasText: 'English' }).click()
  await page.waitForFunction(() => !document.querySelector('.intro-modal-card'), null, { timeout: 5000 })
  check('interactive UI button switches app text back to English', (await page.getByText('No typing, no reading required.').count()) === 1)

  const talkBox = await page.locator('.zone-labour .talk-button').boundingBox()
  check(
    'hold-to-talk capsule has generous touch area (>= 140x54)',
    Boolean(talkBox && talkBox.width >= 140 && talkBox.height >= 54),
    JSON.stringify(talkBox),
  )

  const overflow = await page.evaluate(() => {
    const shell = document.querySelector('.app-shell')
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      shell: shell ? shell.scrollWidth - shell.clientWidth : 0,
      zones: [...document.querySelectorAll('.talk-zone')].map((zone) => zone.scrollWidth - zone.clientWidth),
    }
  })
  check('no horizontal page overflow', overflow.doc <= 1, JSON.stringify(overflow))
  check('no shell overflow', overflow.shell <= 1, JSON.stringify(overflow))
  check('no zone overflow', overflow.zones.every((value) => value <= 1), JSON.stringify(overflow))

  const layout = await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector)?.getBoundingClientRect()
    const chat = box('.chat-shell')
    const dock = box('.voice-dock')
    return {
      chatHeight: chat?.height ?? 0,
      chatBottom: chat?.bottom ?? 0,
      dockTop: dock?.top ?? 0,
      dockBottom: dock?.bottom ?? 0,
      viewport: window.innerHeight,
    }
  })
  const canvasFits = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('.waveform-canvas')]
    return canvases.length > 0 && canvases.every((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 20 && r.height > 10 && r.height <= 90 && el.width <= 2048 && el.height <= 1024
    })
  })
  check('handheld chat dominates viewport (>= 560px)', layout.chatHeight >= 560, JSON.stringify(layout))
  check(
    'sections do not overlap',
    layout.chatBottom <= layout.dockTop + 1 && layout.dockBottom <= layout.viewport + 1,
    JSON.stringify(layout),
  )
  check('waveform canvas renders within bounds', canvasFits)
  await page.screenshot({ path: `${SHOTS}/01-phone-daylight.png` })

  /* Language Popover ------------------------------------------------ */
  console.log('\n== language popover ==')
  await page.locator('.lang-chip-wrap .lang-trigger[aria-label^="Speaker 2 language"]').click()
  await page.waitForSelector('.lang-popover[aria-label="Speaker 2 language"]')
  check('all eleven options accessible inside popover', (await page.locator('.lang-popover .lang-pill').count()) === 11)
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${SHOTS}/01c-lang-popover.png` })
  await page.locator('.lang-popover .lang-pill').filter({ hasText: 'తెలుగు' }).click()
  await page.waitForFunction(() => !document.querySelector('.lang-popover'))
  check('Telugu selectable on local side', (await page.locator('.zone-local .talk-button-title').innerText()).includes('తెలుగు'))
  await selectLang(page, 'Speaker 2', 'தமிழ்')

  /* Caregiver settings lock + Theme switch ---------------------------- */
  console.log('\n== caregiver lock & theme switch ==')
  await page.getByRole('button', { name: 'Open settings' }).click()
  await page.waitForSelector('.toast-action-btn')
  check('short tap on Settings does not open panel for workers', (await page.locator('.settings-panel').count()) === 0)
  await page.locator('.toast-action-btn').click()
  await page.waitForSelector('.settings-panel')
  check('caregiver toast Open button unlocks settings', true)
  await page.getByRole('button', { name: 'Obsidian' }).click()
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  check('obsidian dark theme applied', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark')
  await page.getByRole('button', { name: 'Close settings' }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))
  await page.screenshot({ path: `${SHOTS}/01b-phone-obsidian.png` })

  await openSettingsViaHold(page)
  await page.getByRole('button', { name: 'Daylight' }).click()
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
  await page.getByRole('button', { name: 'Close settings' }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))

  /* Flip mode ------------------------------------------------------- */
  console.log('\n== table flip ==')
  await page.getByRole('button', { name: /Flip the conversation area/i }).click()
  await page.waitForFunction(() => document.querySelector('.local-flip-wrap')?.classList.contains('is-flipped'))
  check(
    'local side flips 180 degrees',
    await page.evaluate(() => getComputedStyle(document.querySelector('.local-flip-wrap')).transform !== 'none'),
  )
  check('flip button active', (await page.locator('.flip-btn.is-active').count()) === 1)
  await page.waitForTimeout(560)
  await page.screenshot({ path: `${SHOTS}/02-phone-flipped.png` })
  await page.getByRole('button', { name: /Flip the conversation area/i }).click()
  await page.waitForFunction(() => !document.querySelector('.local-flip-wrap'))

  /* Sample conversation 1 ------------------------------------------ */
  console.log('\n== sample conversation 1 ==')
  await page.getByRole('button', { name: /Simulate Sample Conversation/ }).click()
  await page.waitForSelector('.sample-card')
  check('two samples offered', (await page.locator('.sample-card').count()) === 2)
  await page.locator('.sample-card').first().click()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length >= 1, null, { timeout: 15000 })
  check('demo label visible', (await page.locator('.chat-audio-chip.is-demo').count()) === 1)
  check('live strip visible during demo', (await page.locator('.dock-live-strip').count()) === 1)
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 6, null, { timeout: 40000 })
  check('six bilingual cards', (await page.locator('.chat-card').count()) === 6)
  await page.waitForSelector('.toast-success', { timeout: 15000 })
  const spoken1 = await page.evaluate(() => window.__spoken)
  check('every sample turn is spoken', spoken1.length >= 6, `spoken=${spoken1.length}`)
  check(
    'sample 1 uses Tamil voice',
    spoken1.some((item) => item.lang === 'ta-IN'),
    JSON.stringify(spoken1.map((s) => s.lang)),
  )
  check(
    'sample 1 uses Hindi voice for Bhojpuri',
    spoken1.some((item) => item.lang === 'hi-IN'),
  )
  check('replay audio on cards', (await page.getByRole('button', { name: /Replay Audio/i }).count()) === 6)
  check('phonetics shown', (await page.locator('.phonetic-line').count()) === 6)
  await page.screenshot({ path: `${SHOTS}/03-sample-complete.png` })

  await page.getByRole('button', { name: /Simulate Sample Conversation/ }).click()
  await page.waitForSelector('.sample-card')
  const staleStop = await page.getByText('Sample conversation stopped.').count()
  check('no stale stop toast after completed demo', staleStop === 0)
  await page.getByRole('button', { name: 'Close samples' }).click()
  await page.waitForFunction(() => !document.querySelector('.simulate-panel'))

  /* Sample conversation 2: Odia turn changes the worker zone -------- */
  console.log('\n== sample conversation 2 ==')
  await page.getByRole('button', { name: /Simulate Sample Conversation/ }).click()
  await page.locator('.sample-card').nth(1).click()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length >= 2, null, { timeout: 15000 })
  const secondRoute = await page.locator('.chat-card').nth(1).locator('.card-route').innerText()
  check('second sample uses Odia turn', secondRoute.includes('ଓଡ଼ିଆ'), secondRoute)
  const activeWorkerLabel = await page.locator('.zone-labour .talk-button-title').innerText()
  check('worker zone follows Odia turn', activeWorkerLabel.includes('ଓଡ଼ିଆ'), activeWorkerLabel)
  await page.getByRole('button', { name: /Stop sample conversation/ }).click()
  await page.waitForFunction(() => !document.querySelector('.chat-audio-chip.is-demo'))
  check('sample can be stopped', (await page.locator('.chat-audio-chip.is-demo').count()) === 0)

  /* Guides ---------------------------------------------------------- */
  console.log('\n== picture guides ==')
  await selectLang(page, 'Speaker 1', 'ଓଡ଼ିଆ')
  await selectLang(page, 'Speaker 2', 'தமிழ்')
  const selectedLocal = await page.locator('.zone-local .talk-button-title').innerText()
  check('local language switches cleanly', selectedLocal.includes('தமிழ்'), selectedLocal)
  const cardsBefore = await page.locator('.chat-card').count()
  await page.getByRole('button', { name: /Open picture guides/ }).click()
  await page.waitForSelector('.guides-panel')
  check('four guide tabs (incl. Saved)', (await page.locator('.guide-tab').count()) === 4)
  const workCards = await page.locator('.guide-card').count()
  check('work guides present', workCards >= 5, `count=${workCards}`)
  // Star a built-in guide and verify it pins into Saved tab
  await page.locator('.guide-fav-btn').first().click()
  check('starring a guide toggles active state', (await page.locator('.guide-fav-btn.is-active').count()) === 1)
  await page.getByRole('tab', { name: /Saved/i }).click()
  const savedAfterStar = await page.locator('.saved-card').count()
  check('starred guide appears in Saved tab', savedAfterStar === 1, `count=${savedAfterStar}`)
  await page.locator('.guide-tab').first().click()
  // Unstar so clean count check proceeds
  await page.locator('.guide-fav-btn').first().click()
  await page.getByRole('tab', { name: /Health/i }).click()
  const healthCards = await page.locator('.guide-card').count()
  check('health guides present', healthCards >= 5, `count=${healthCards}`)
  const heardBeforePreview = await heardCount(page)
  await page.locator('.guide-preview-btn').first().click()
  const previewHeard = await waitForHeard(page, heardBeforePreview)
  check(
    'guide preview speaks Odia without closing sheet',
    (await page.locator('.guides-panel').count()) === 1 &&
      (previewHeard.spoken?.lang === 'or-IN' || previewHeard.clip === 'ori'),
    JSON.stringify(previewHeard),
  )
  await page.screenshot({ path: `${SHOTS}/04a-guides-sheet.png` })
  const spokenBeforeGuide = await page.evaluate(() => window.__spoken.length)
  await page.locator('.guide-card-main').first().click()
  await page.waitForFunction(
    (before) => document.querySelectorAll('.chat-card').length === before + 1,
    cardsBefore,
    { timeout: 8000 },
  )
  check('guide tap adds a card', (await page.locator('.chat-card').count()) === cardsBefore + 1)
  await page.waitForFunction(() => !document.querySelector('.guides-panel'))
  check('guide sheet closes after tap', (await page.locator('.guides-panel').count()) === 0)
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeGuide, { timeout: 5000 })
  const spokenGuide = await page.evaluate(() => window.__spoken.at(-1))
  check(
    'guide is spoken in local language',
    Boolean(spokenGuide && spokenGuide.lang === 'ta-IN'),
    JSON.stringify(spokenGuide),
  )
  check('guide card marked', (await page.locator('.origin-guide').count()) >= 1)
  // Save a chat card to offline Saved phrases
  const saveBtnsCount = await page.locator('.save-phrase-btn').count()
  if (saveBtnsCount > 0) {
    await page.locator('.save-phrase-btn').first().click()
    check('chat card save button marks is-saved', (await page.locator('.save-phrase-btn.is-saved').count()) === 1)
    await page.getByRole('button', { name: /Open picture guides/ }).click()
    await page.waitForSelector('.guides-panel')
    await page.getByRole('tab', { name: /Saved/i }).click()
    const customSavedCards = await page.locator('.saved-card').count()
    check('saved chat card appears inside Saved tab', customSavedCards >= 1, `count=${customSavedCards}`)
    await page.getByRole('button', { name: 'Close guides' }).click()
  }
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
  await page.getByRole('button', { name: /Open Emergency Mode/ }).click()
  await page.waitForSelector('.emergency-screen')
  check('emergency headline', (await page.locator('#emergency-title').innerText()) === 'Emergency')
  check('108 ambulance link', (await page.locator('a.dial-btn.ambulance').getAttribute('href')) === 'tel:108')
  check('112 emergency link', (await page.locator('a.dial-btn.all-emergency').getAttribute('href')) === 'tel:112')
  await page.locator('a.dial-btn.ambulance').click()
  check(
    'quick tap on 108 shows hold-to-call guard instead of instant dial',
    (await page.locator('a.dial-btn.ambulance small').innerText()).includes('Hold 1s'),
  )
  check('seven emergency languages', (await page.locator('.emergency-lang-pill').count()) === 7)
  const emergencyTelBefore = await heardCount(page)
  await page.locator('.emergency-lang-pill').filter({ hasText: 'తెలుగు' }).click()
  const emergencyTel = await waitForHeard(page, emergencyTelBefore)
  check(
    'emergency speaks Telugu',
    emergencyTel.spoken?.lang === 'te-IN' || emergencyTel.clip === 'tel',
    JSON.stringify(emergencyTel),
  )
  const emergencyKanBefore = await heardCount(page)
  await page.locator('.emergency-lang-pill').filter({ hasText: 'ಕನ್ನಡ' }).click()
  const emergencyKan = await waitForHeard(page, emergencyKanBefore)
  check(
    'emergency speaks Kannada',
    emergencyKan.spoken?.lang === 'kn-IN' || emergencyKan.clip === 'kan',
    JSON.stringify(emergencyKan),
  )
  await page.screenshot({ path: `${SHOTS}/05-emergency.png` })
  await page.getByRole('button', { name: 'Close emergency mode' }).click()
  await page.waitForFunction(() => !document.querySelector('.emergency-screen'))
  check('emergency closes', (await page.locator('.emergency-screen').count()) === 0)

  /* Settings, persistence, AI fallback ------------------------------ */
  console.log('\n== settings ==')
  await openSettingsViaHold(page)
  await page.locator('.ai-preset-chip').filter({ hasText: 'Gemini' }).click()
  check(
    'Gemini preset populates base URL',
    (await page.locator('input[type="url"]').inputValue()).includes('generativelanguage.googleapis.com'),
  )
  await page.locator('.ai-preset-chip').filter({ hasText: 'OpenAI' }).click()
  const keyInput = page.locator('input[placeholder="sk-… (optional)"]')
  await keyInput.fill('sk-test-123')
  await page.waitForTimeout(5600)
  check('settings draft survives parent re-render', (await keyInput.inputValue()) === 'sk-test-123')
  const voiceSelects = page.locator('.voice-picker select')
  check('settings offers a voice picker for each side', (await voiceSelects.count()) === 2)
  const workerVoiceSelect = voiceSelects.first()
  const workerVoiceLabels = await workerVoiceSelect.locator('option').allTextContents()
  check(
    'voice picker lists the installed Indian voices',
    workerVoiceLabels.some((label) => label.includes('Google ଓଡ଼ିଆ')) && workerVoiceLabels[0].includes('Auto'),
    workerVoiceLabels.join(' | '),
  )
  check(
    'recommended voice ranks first and Auto stays default',
    workerVoiceLabels.some((label) => label.includes('best')) && (await workerVoiceSelect.inputValue()) === '',
    workerVoiceLabels.join(' | '),
  )
  const spokenBeforeAudition = await page.evaluate(() => window.__spoken.length)
  await workerVoiceSelect.selectOption({ index: 1 })
  await page.waitForFunction(
    (before) => window.__spoken.length > before && Boolean(window.__spoken.at(-1)?.voice),
    spokenBeforeAudition,
  )
  check(
    'choosing a voice auditions it immediately',
    (await page.evaluate(() => window.__spoken.at(-1)?.voice)) === 'Google ଓଡ଼ିଆ',
    JSON.stringify(await page.evaluate(() => window.__spoken.at(-1))),
  )
  check(
    'chosen voice is remembered per language',
    (await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.tts_voices.v1') ?? '{}').ori)) ===
      'Google ଓଡ଼ିଆ',
  )
  await page.screenshot({ path: `${SHOTS}/06-settings.png` })
  await page.getByRole('button', { name: /Save settings/i }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))
  check('AI key saved and settings closed', (await page.locator('.settings-panel').count()) === 0)
  check(
    'AI key stored',
    (await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.settings.v1') ?? '{}').apiKey)) ===
      'sk-test-123',
  )

  await page.getByRole('button', { name: 'Open assessor text trial' }).click()
  await page.waitForSelector('.text-trial-popup.is-open')
  check('homepage text trial opens from right edge', (await page.locator('.text-trial-popup.is-open').count()) === 1)
  check('homepage text trial offers four samples', (await page.locator('.text-trial-sample').count()) === 4)
  const firstTrialSample = page.locator('.text-trial-sample').first()
  const firstTrialPhrase = await firstTrialSample.getAttribute('title')
  await firstTrialSample.click()
  check(
    'sample fills the text trial input',
    Boolean(firstTrialPhrase) && (await page.locator('input[aria-label="Text trial input"]').inputValue()) === firstTrialPhrase,
  )
  await page.getByRole('button', { name: 'Close text trial' }).click()
  await page.waitForFunction(() => !document.querySelector('.text-trial-popup.is-open'))
  check('text trial popup closes', (await page.locator('.text-trial-popup.is-open').count()) === 0)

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
  const cardsBeforeAi = await page.locator('.chat-card').count()
  await submitTextTrial(page, 'मुझे सेफ्टी हेलमेट चाहिए')
  const aiCard = await waitForNewCard(page, cardsBeforeAi, { needle: 'சேஃப்டி' }, 20000)
  const aiTranslation = await aiCard.locator('.translation-text').innerText()
  check('AI success translation is shown', aiTranslation.includes('சேஃப்டி ஹெல்மெட்'), aiTranslation)
  check('AI card has no fallback note', (await aiCard.locator('.card-api-note').count()) === 0)
  check('AI request includes conversation history', JSON.stringify(aiBodies[0]).includes('Recent conversation:'))
  check('AI card renders structured entity pills', (await aiCard.locator('.field-entity-pill').count()) >= 2)
  await page.unroute('**/chat/completions')

  await page.route('**/chat/completions', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: { message: 'test upstream failure' } }),
    }),
  )

  await page
    .waitForFunction(() => !document.querySelector('.chat-audio-chip.is-speaking'), null, { timeout: 8000 })
    .catch(() => {})
  const cardsBeforeFailure = await page.locator('.chat-card').count()
  await page.getByRole('button', { name: 'Open assessor text trial' }).click()
  await page.waitForSelector('.text-trial-popup.is-open')
  const trialInput = page.locator('input[aria-label="Text trial input"]')
  await trialInput.fill('मुझे सुरक्षा बेल्ट चाहिए')
  await page.waitForFunction(() => {
    const button = document.querySelector('.trial-go')
    return button instanceof HTMLButtonElement && !button.disabled
  })
  await trialInput.press('Enter')
  await page.waitForFunction(() => !document.querySelector('.text-trial-popup.is-open'), null, { timeout: 5000 })
  check('Enter runs text trial from homepage popup', (await page.locator('.text-trial-popup.is-open').count()) === 0)
  try {
    await page.waitForFunction(
      (before) => document.querySelectorAll('.chat-card').length === before + 1,
      cardsBeforeFailure,
      { timeout: 20000 },
    )
    await page.waitForSelector('.card-api-note', { timeout: 15000 })
  } catch (error) {
    console.log('DEBUG settings:', await page.evaluate(() => localStorage.getItem('vanisetu.settings.v1')))
    console.log('DEBUG cards:', await page.locator('.chat-card').count())
    console.log('DEBUG toasts:', await page.locator('.toast').allInnerTexts().catch(() => []))
    console.log('DEBUG last card:', (await page.locator('.chat-card').last().innerHTML().catch(() => '(none)')).slice(0, 1200))
    throw error
  }
  check('AI failure falls back to offline card', (await page.locator('.card-api-note').count()) === 1)
  check('fallback toast shown', (await page.getByText(/AI unavailable/i).count()) >= 1)
  check('typed trial card marked', (await page.locator('.origin-text').count()) >= 1)

  await openSettingsViaHold(page)
  await page.getByRole('button', { name: 'Clear keys' }).click()
  await page.getByRole('button', { name: /Save settings/i }).click()
  await page.waitForFunction(() => !document.querySelector('.settings-panel'))
  check(
    'cleared AI key is removed from storage',
    !(await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.settings.v1') ?? '{}').apiKey)),
  )

  /* Clear chat + Quick Starter Chip --------------------------------- */
  console.log('\n== clear chat & quick starter ==')
  await selectLang(page, 'Speaker 1', 'भोजपुरी')
  await selectLang(page, 'Speaker 2', 'தமிழ்')
  await page.getByRole('button', { name: 'Clear conversation' }).click()
  await page.waitForSelector('.chat-empty')
  check('chat clears', (await page.locator('.chat-card').count()) === 0)
  check('empty prompt returns', (await page.getByText('Speak in your voice').count()) === 1)

  const spokenBeforeStarter = await page.evaluate(() => window.__spoken.length)
  await page.locator('.quick-try-chip').first().click()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 1, null, { timeout: 5000 })
  check('quick starter chip creates card', (await page.locator('.chat-card').count()) === 1)
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeStarter, { timeout: 5000 })

  /* Quick reply, Billboard card, Shift Log -------------------------- */
  console.log('\n== quick reply, billboard & shift log ==')
  const quickNative = await page.locator('.quick-reply-chip .quick-reply-native').first().innerText()
  check('quick reply chip shows localized native script', /[^\u0000-\u007F]/.test(quickNative), quickNative)
  const spokenBeforeReply = await page.evaluate(() => window.__spoken.length)
  await page.locator('.quick-reply-chip').first().click()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 2, null, { timeout: 5000 })
  check('quick reply appends opposite-side card', (await page.locator('.origin-reply').count()) === 1)
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeReply, { timeout: 5000 })
  check('quick reply speaks in worker language', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'hi-IN')

  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('#intro-stage', { timeout: 5000 })
  check('full-screen intro returns on every visit', true)
  await page.waitForSelector('.intro-picker-view', { timeout: 5000 })
  check('UI language popup auto-opens after intro on visit', true)
  await dismissIntroPicker(page, 'English')
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 2, null, { timeout: 5000 })
  check('conversation persists across page reload', (await page.locator('.chat-card').count()) === 2)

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

  await page.getByRole('button', { name: 'Open shift log' }).click()
  await page.waitForSelector('.shift-log-panel')
  check('shift log shows stats and records', (await page.locator('.shift-log-item').count()) === 2)
  const waHref = await page.locator('.shift-whatsapp-link').getAttribute('href')
  check('shift log includes WhatsApp share receipt link', Boolean(waHref && waHref.startsWith('https://wa.me/?text=')), waHref)
  const spokenBeforeShift = await page.evaluate(() => window.__spoken.length)
  await page.getByRole('button', { name: 'Hear shift summary aloud' }).click()
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeShift, { timeout: 5000 })
  check('shift log speaks native summary aloud', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'hi-IN')
  await page.getByRole('button', { name: 'Close shift log' }).click()
  await page.waitForFunction(() => !document.querySelector('.shift-log-panel'))

  /* Slot-preserving, spoken number words, compound & Hinglish ------- */
  console.log('\n== slot preservation, spoken words & Hinglish matching ==')
  const cardsBeforeWage = await page.locator('.chat-card').count()
  await submitTextTrial(page, 'आज की दिहाड़ी सात सौ पचास रुपये है')
  const wageCard = await waitForNewCard(page, cardsBeforeWage, { needle: '750' })
  const wageCardText = await wageCard.locator('.translation-text').innerText()
  check('offline translation parses spoken Hindi number words (750)', wageCardText.includes('750'), wageCardText)

  const cardsBeforeCompound = await page.locator('.chat-card').count()
  await submitTextTrial(page, 'मुझे दो दिन की छुट्टी और 1000 रुपये एडवांस चाहिए')
  const compoundCard = await waitForNewCard(page, cardsBeforeCompound, { needle: 'முன்பணம்' })
  const compoundText = await compoundCard.locator('.translation-text').innerText()
  check(
    'compound offline input preserves two days leave and the 1000 advance',
    compoundText.includes('லீவ்') && compoundText.includes('முன்பணம்') && compoundText.includes('ஆயிரம்'),
    compoundText,
  )

  const cardsBeforeChest = await page.locator('.chat-card').count()
  await submitTextTrial(page, 'seene mein dard aur saans mein dikkat')
  const chestCard = await waitForNewCard(page, cardsBeforeChest, { needle: 'ஆஸ்பத்திரி' })
  const chestText = await chestCard.locator('.translation-text').innerText()
  check('Hinglish urgent symptom matches Tamil hospital advice', chestText.includes('ஆஸ்பத்திரி'), chestText)
  check('Hinglish urgent symptom is confident match', (await chestCard.locator('.card-warning').count()) === 0)

  /* English <-> Telugu translation & slot preservation --------------- */
  console.log('\n== English & Telugu translator ==')
  await selectLang(page, 'Speaker 1', 'English')
  await selectLang(page, 'Speaker 2', 'తెలుగు')
  const cardsBeforeEnTel = await page.locator('.chat-card').count()
  await submitTextTrial(page, 'Today daily wage is 850 rupees')
  const enTelCard = await waitForNewCard(page, cardsBeforeEnTel, { needle: 'కూలి' })
  const enTelWage = await enTelCard.locator('.translation-text').innerText()
  check('English to Telugu preserves 850 wage slot', enTelWage.includes('కూలి') && enTelWage.includes('850'), enTelWage)
  await page.waitForFunction(() => window.__spoken.at(-1)?.lang === 'te-IN', null, { timeout: 5000 })
  check('English to Telugu speaks aloud in te-IN', true)
  await selectLang(page, 'Speaker 1', 'भोजपुरी')
  await selectLang(page, 'Speaker 2', 'தமிழ்')

  /* Low-confidence ambiguity: Did you mean confirmation card ------- */
  console.log('\n== confirmation guard (never auto-speak guess) ==')
  const spokenBeforeAmbiguous = await page.evaluate(() => window.__spoken.length)
  const cardsBeforeAmbiguous = await page.locator('.chat-card').count()
  await submitTextTrial(page, 'bhai kal kaam par aana hai')
  const guessCard = await waitForNewCard(page, cardsBeforeAmbiguous, { selector: '.confirm-guess-box' })
  await page.waitForTimeout(350)
  check('medium-confidence guess renders Did you mean card', (await guessCard.locator('.confirm-guess-box').count()) === 1)
  check('guessed scenario is NOT auto-spoken', (await page.evaluate(() => window.__spoken.length)) === spokenBeforeAmbiguous)
  await page.locator('.confirm-guess-btn').first().click()
  await page.waitForFunction(() => !document.querySelector('.confirm-guess-box'), null, { timeout: 5000 })
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeAmbiguous, { timeout: 5000 })
  check('confirming picture option speaks Tamil aloud', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'ta-IN')

  const spokenBeforeNoMatch = await page.evaluate(() => window.__spoken.length)
  const cardsBeforeNoMatch = await page.locator('.chat-card').count()
  await submitTextTrial(page, 'आज मौसम बहुत अच्छा है')
  const noMatchCard = await waitForNewCard(page, cardsBeforeNoMatch, { selector: '.card-warning' })
  await page.waitForTimeout(350)
  check('unrelated chitchat triggers polite no-match warning', (await noMatchCard.locator('.card-warning').count()) === 1)
  check('no-match chitchat is NOT auto-spoken', (await page.evaluate(() => window.__spoken.length)) === spokenBeforeNoMatch)

  /* 15s Wispr Hero Beat inside Simulate modal ---------------------- */
  console.log('\n== 15s Wispr Hero Beat ==')
  await page.getByRole('button', { name: /Simulate Sample Conversation/ }).click()
  await page.waitForSelector('.wispr-beat-card')
  const spokenBeforeBeat = await page.evaluate(() => window.__spoken.length)
  await page.locator('.wispr-beat-card').click()
  await page.waitForFunction(() => document.querySelectorAll('.raw-diff-line').length === 1, null, { timeout: 8000 })
  const beatCard = page.locator('.chat-card').last()
  check('Wispr preview renders raw filler vs cleaned comparison', (await beatCard.locator('.raw-diff-line').innerText()).includes('uhh'))
  check('Wispr preview is honestly labelled scripted', (await beatCard.locator('.origin-tag.origin-preview').innerText()).includes('Scripted preview'))
  check('Wispr preview explains it is not a live recording', (await beatCard.locator('.card-preview-note').innerText()).includes('not a live Wispr recording'))
  check('Wispr preview does not claim a live Wispr engine', (await beatCard.locator('.origin-tag.is-wispr').count()) === 0)
  check('Wispr preview preserves ₹750 entity pill', (await beatCard.locator('.field-entity-pill.is-money').innerText()).includes('750'))
  check('Wispr preview preserves 2h overtime pill', (await beatCard.locator('.field-entity-pill').allInnerTexts()).includes('2h OT'))
  const previewTamil = await beatCard.locator('.translation-text').innerText()
  check('Wispr preview keeps 750, overtime and UPI in Tamil', previewTamil.includes('750') && previewTamil.includes('ஓவர்') && /UPI/i.test(previewTamil), previewTamil)
  await page.waitForFunction((before) => window.__spoken.length > before, spokenBeforeBeat, { timeout: 6000 })
  check('Wispr preview speaks Tamil aloud', (await page.evaluate(() => window.__spoken.at(-1)?.lang)) === 'ta-IN')

  await page.getByRole('button', { name: 'Clear conversation' }).click()
  await page.waitForSelector('.chat-empty')

  /* Hold-to-talk, both directions ---------------------------------- */
  console.log('\n== hold to talk ==')
  await selectLang(page, 'Speaker 1', 'भोजपुरी')
  await selectLang(page, 'Speaker 2', 'தமிழ்')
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
  check('expanded capsule shows inline waveform', (await page.locator('.zone-labour .talk-button-wave').count()) === 1)
  await page.screenshot({ path: `${SHOTS}/09a-listening-capsule.png` })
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
  check('local capsule shows inline waveform', (await page.locator('.zone-local .talk-button-wave').count()) === 1)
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

  /* Hardware Volume-Button PTT event -------------------------------- */
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('vanisetu:hw-ptt', { detail: { action: 'down' } }))
  })
  await page.waitForSelector('.zone-labour.is-listening', { timeout: 3000 })
  check('hardware PTT down enters worker listening state', true)
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('vanisetu:hw-ptt', { detail: { action: 'up' } }))
  })
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 3, null, { timeout: 12000 })
  check('hardware PTT up completes worker translation turn', true)

  /* Cancelling a turn that is already translating ------------------ */
  console.log('\n== cancel in-flight translation ==')
  await page.evaluate(() => {
    window.__recognitionDelay = 1200
  })
  const cardsBeforeCancel = await page.locator('.chat-card').count()
  await holdButton('.zone-labour')
  await page.mouse.up()
  await page.waitForSelector('.live-bubble.is-processing', { timeout: 3000 })
  await page.getByRole('button', { name: /Open picture guides/ }).click()
  await page.waitForSelector('.guides-panel')
  // A turn that resolves in the instant before the cancel click can start one
  // utterance, which the cancel then stops. What cancellation guarantees is
  // that no *new* speech starts after it, so sample the counter after the click.
  const spokenAfterCancel = await page.evaluate(() => window.__spoken.length)
  await page.waitForTimeout(1700)
  check('cancelled turn adds no card', (await page.locator('.chat-card').count()) === cardsBeforeCancel)
  check('cancelled turn stays silent', (await page.evaluate(() => window.__spoken.length)) === spokenAfterCancel)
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
    const dock = document.querySelector('.voice-dock')?.getBoundingClientRect()
    return {
      doc: document.documentElement.scrollWidth - window.innerWidth,
      shell: shell ? shell.scrollWidth - shell.clientWidth : 0,
      zones: [...document.querySelectorAll('.talk-zone')].map((zone) => zone.scrollWidth - zone.clientWidth),
      chatHeight: chat?.height ?? 0,
      chatBottom: chat?.bottom ?? 0,
      dockTop: dock?.top ?? 0,
      dockBottom: dock?.bottom ?? 0,
      viewport: window.innerHeight,
    }
  })
  check(
    'small phone has no horizontal overflow',
    smallOverflow.doc <= 1 && smallOverflow.shell <= 1 && smallOverflow.zones.every((v) => v <= 1),
    JSON.stringify(smallOverflow),
  )
  check('small phone keeps huge chat height (>= 400px)', smallOverflow.chatHeight >= 400, JSON.stringify(smallOverflow))
  check(
    'small phone sections fit',
    smallOverflow.chatBottom <= smallOverflow.dockTop + 1 && smallOverflow.dockBottom <= smallOverflow.viewport + 1,
    JSON.stringify(smallOverflow),
  )
  check('header buttons all visible', (await small.page.locator('.header-actions .header-btn').count()) === 5)
  check('header UI language button visible on small phone', await small.page.locator('.ui-lang-btn').isVisible())
  await small.page.screenshot({ path: `${SHOTS}/07-small-phone.png` })

  await small.page.getByRole('button', { name: /Simulate Sample Conversation/ }).click()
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
  check(
    'desktop shell is centred and clean',
    desktopLayout.shellWidth <= 780 && desktopLayout.shellWidth > 600,
    JSON.stringify(desktopLayout),
  )
  check('no console or page errors (desktop)', desktop.errors.length === 0, desktop.errors.join(' | '))
  await desktop.page.screenshot({ path: `${SHOTS}/08-desktop.png` })
  await desktop.context.close()

  /* ---------------------------------------------------------------- */
  /* ?demo=1 Preload                                                  */
  /* ---------------------------------------------------------------- */
  console.log('\n== ?demo=1 preload ==')
  const demoCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await demoCtx.addInitScript(speechStub)
  const demoPage = await demoCtx.newPage()
  await demoPage.goto(`${BASE}/?demo=1`, { waitUntil: 'networkidle' })
  await demoPage.waitForFunction(() => document.querySelectorAll('.chat-card').length === 2, null, { timeout: 5000 })
  check('?demo=1 preloads 2 Bhojpuri-Tamil sample cards immediately', (await demoPage.locator('.chat-card').count()) === 2)
  await demoCtx.close()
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
