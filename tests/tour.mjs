import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { findBrowserExecutable, speechStub } from './chrome.mjs'

const BASE = process.env.VANISETU_URL ?? 'http://127.0.0.1:4173'
const ROOT = fileURLToPath(new URL('..', import.meta.url))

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

async function pickUiLangFromIntro(page, langNative) {
  const picker = page.locator('.intro-picker-view')
  if (!(await picker.isVisible().catch(() => false))) {
    await page.waitForSelector('#intro-stage', { timeout: 5000 })
    await page.locator('.intro-cta-primary').click()
  }
  await picker.waitFor({ state: 'visible', timeout: 5000 })
  await page.locator('.intro-lang-tile-main').filter({ hasText: langNative }).first().click()
  await page.waitForFunction(
    () => !document.querySelector('.intro-modal-card') && !document.querySelector('#intro-stage'),
    null,
    { timeout: 5000 },
  )
}

async function checkTourStepGeometry(page, step) {
  await page.waitForTimeout(320)
  const geo = await page.evaluate(() => {
    const r = (sel) => {
      const el = document.querySelector(sel)
      if (!el) return null
      const b = el.getBoundingClientRect()
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }
    }
    const overlaps = (a, b) =>
      Boolean(a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
    const card = r('.tour-caption-card')
    const dots = r('.tour-dots')
    const spot = r('.tour-spotlight-cutout')
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      card,
      dots,
      spot,
      cardInBounds: Boolean(
        card && card.left >= 8 && card.right <= window.innerWidth - 8 && card.top >= 54 && card.bottom <= window.innerHeight - 8,
      ),
      cardOverlapsSpot: overlaps(card, spot),
      dotsOverlapsSpot: overlaps(dots, spot),
      cardOverlapsDots: overlaps(card, dots),
    }
  })
  check(
    `step ${step} caption card & dots fit cleanly without overlapping spotlight`,
    geo.cardInBounds && !geo.cardOverlapsSpot && !geo.dotsOverlapsSpot && !geo.cardOverlapsDots,
    JSON.stringify(geo),
  )
}

async function openSettingsViaHold(page) {
  const btn = page.getByRole('button', { name: 'Open settings' })
  const box = await btn.boundingBox()
  if (!box) throw new Error('No settings button')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(880)
  await page.mouse.up()
  await page.waitForSelector('.settings-panel', { timeout: 5000 })
  await page.waitForTimeout(250)
}

try {
  /* ---------------------------------------------------------------- */
  /* 0. Verify 44 bundled tour Opus files exist on disk               */
  /* ---------------------------------------------------------------- */
  console.log('\n== Phase 2: bundled tour Opus assets ==')
  const langs = ['bho', 'hin', 'ori', 'ben', 'tam', 'tel', 'kan', 'mal', 'mar', 'guj', 'eng']
  const missingClips = []
  const tinyClips = []
  for (const lang of langs) {
    for (const step of [1, 2, 3, 4]) {
      const clipPath = join(ROOT, 'public', 'audio', `tour-step-${step}-${lang}.opus`)
      if (!existsSync(clipPath)) {
        missingClips.push(`tour-step-${step}-${lang}.opus`)
      } else if (statSync(clipPath).size < 3000) {
        tinyClips.push(`tour-step-${step}-${lang}.opus`)
      }
    }
  }
  check('all 44 tour Opus clips exist in public/audio', missingClips.length === 0, missingClips.join(', '))
  check('all 44 tour Opus clips are valid neural audio (>= 3 KB)', tinyClips.length === 0, tinyClips.join(', '))

  /* ---------------------------------------------------------------- */
  /* 1. Auto-start after picking language + Advance 1..4 + persistence*/
  /* ---------------------------------------------------------------- */
  console.log('\n== Phase 2: tour auto-start, advance & persistence ==')
  const ctx1 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await ctx1.addInitScript(speechStub)
  const page = await ctx1.newPage()
  const errors1 = []
  page.on('pageerror', (err) => errors1.push(err.message))

  await page.goto(BASE, { waitUntil: 'networkidle' })
  await pickUiLangFromIntro(page, 'தமிழ்')

  await page.waitForSelector('.tour-overlay[data-tour-step="1"]', { timeout: 5000 })
  check('tour auto-starts after Tamil selection at step 1', true)
  check(
    'tour speaks step 1 in Tamil (bundled neural clip or Tamil voice)',
    await page
      .waitForFunction(
        () =>
          window.__audioPlayed.some((src) => src.includes('tour-step-1-tam.opus')) ||
          window.__spoken.some((s) => s.lang === 'ta-IN'),
        null,
        { timeout: 4000 },
      )
      .then(() => true)
      .catch(() => false),
  )
  check(
    'progress dots render 4 dots with step 1 active',
    (await page.locator('.tour-dot').count()) === 4 &&
      (await page.locator('.tour-dot.is-active[aria-label="Step 1"]').count()) === 1,
  )
  check('spotlight cutout highlights target element', (await page.locator('.tour-spotlight-cutout').count()) === 1)
  await checkTourStepGeometry(page, 1)

  // Advance step 1 -> 2 -> 3 -> 4 -> done by tapping anywhere
  await page.locator('.tour-overlay').click({ position: { x: 40, y: 120 } })
  await page.waitForSelector('.tour-overlay[data-tour-step="2"]', { timeout: 3000 })
  check('tap anywhere advances to step 2', true)
  await checkTourStepGeometry(page, 2)

  await page.locator('.tour-overlay').click({ position: { x: 40, y: 120 } })
  await page.waitForSelector('.tour-overlay[data-tour-step="3"]', { timeout: 3000 })
  check('tap anywhere advances to step 3', true)
  await checkTourStepGeometry(page, 3)

  await page.locator('.tour-overlay').click({ position: { x: 40, y: 120 } })
  await page.waitForSelector('.tour-overlay[data-tour-step="4"]', { timeout: 3000 })
  check('tap anywhere advances to step 4', true)
  await checkTourStepGeometry(page, 4)

  await page.locator('.tour-overlay').click({ position: { x: 40, y: 120 } })
  await page.waitForFunction(() => !document.querySelector('.tour-overlay'), null, { timeout: 3000 })
  check('tapping after step 4 completes and closes tour', true)

  const storedTam = await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.tour.v1') ?? '{}'))
  check(
    'localStorage vanisetu.tour.v1 stores {lang: tam, step: 4, hasSeenTour.tam: true}',
    storedTam.lang === 'tam' && storedTam.step === 4 && storedTam.hasSeenTour?.tam === true,
    JSON.stringify(storedTam),
  )

  check(
    'header shows Replay tour button after tour finishes',
    (await page.locator('.tour-replay-header-btn').count()) === 1,
  )
  const headerOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check('header with Replay tour button has no horizontal overflow at 390px', headerOverflow <= 1, `overflow=${headerOverflow}`)

  /* ---------------------------------------------------------------- */
  /* 2. Persists across sessions / no tour on returning visits        */
  /* ---------------------------------------------------------------- */
  console.log('\n== Phase 2: persistence across sessions ==')
  await page.reload({ waitUntil: 'networkidle' })
  await pickUiLangFromIntro(page, 'தமிழ்')
  await page.waitForTimeout(2900)
  check(
    'tour does not mount on returning visit for already-seen language (Tamil)',
    (await page.locator('.tour-overlay').count()) === 0,
  )

  /* ---------------------------------------------------------------- */
  /* 3. Replay from Header & Settings & Intro Modal                   */
  /* ---------------------------------------------------------------- */
  console.log('\n== Phase 2: replay from header, Settings, and intro modal ==')
  await page.locator('.tour-replay-header-btn').click()
  await page.waitForSelector('.tour-overlay[data-tour-step="1"]', { timeout: 3000 })
  check('header Replay tour button restarts tour at step 1', true)

  // Test Skip button
  await page.locator('[data-tour-skip]').click()
  await page.waitForFunction(() => !document.querySelector('.tour-overlay'), null, { timeout: 3000 })
  const storedAfterSkip = await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.tour.v1') ?? '{}'))
  check(
    'Skip button ends tour and keeps hasSeenTour[tam] = true',
    storedAfterSkip.hasSeenTour?.tam === true && storedAfterSkip.step === 4,
    JSON.stringify(storedAfterSkip),
  )

  // Replay from Settings
  await openSettingsViaHold(page)
  await page.locator('.tour-replay-settings-btn').click()
  await page.waitForSelector('.tour-overlay[data-tour-step="1"]', { timeout: 3000 })
  check('Settings Replay tour button restarts tour at step 1', true)
  await page.locator('[data-tour-skip]').click()
  await page.waitForFunction(() => !document.querySelector('.tour-overlay'), null, { timeout: 3000 })

  // Replay from Intro modal
  await page.locator('.ui-lang-btn').click()
  await page.waitForSelector('.intro-picker-view', { timeout: 3000 })
  await page.locator('.intro-replay-tour-btn').click()
  await page.waitForSelector('.tour-overlay[data-tour-step="1"]', { timeout: 3000 })
  check('Intro modal Replay tour button starts tour at step 1', true)
  await page.locator('[data-tour-skip]').click()
  await page.waitForFunction(() => !document.querySelector('.tour-overlay'), null, { timeout: 3000 })

  /* ---------------------------------------------------------------- */
  /* 4. Language switch re-triggers tour for unseen language (Telugu) */
  /* ---------------------------------------------------------------- */
  console.log('\n== Phase 2: language switch re-triggers tour ==')
  await page.locator('.ui-lang-btn').click()
  await page.waitForSelector('.intro-picker-view', { timeout: 3000 })
  await page.locator('.intro-lang-tile-main').filter({ hasText: 'తెలుగు' }).click()
  await page.waitForFunction(() => !document.querySelector('.intro-modal-card'), null, { timeout: 3000 })

  await page.waitForSelector('.tour-overlay[data-tour-step="1"][data-tour-lang="tel"]', { timeout: 5000 })
  check('switching UI language to unseen Telugu auto-starts tour in Telugu', true)
  check(
    'Telugu tour plays bundled Opus clip when browser has no Telugu voice',
    await page
      .waitForFunction(() => window.__audioPlayed.some((src) => src.includes('tour-step-1-tel.opus')), null, {
        timeout: 4000,
      })
      .then(() => true)
      .catch(() => false),
  )
  await page.locator('[data-tour-skip]').click()
  await page.waitForFunction(() => !document.querySelector('.tour-overlay'), null, { timeout: 3000 })

  // Verify Settings disclosure when phone has no native voice for Telugu
  await openSettingsViaHold(page)
  const disclosureText = await page.locator('.tour-voice-disclosure').innerText().catch(() => '')
  check(
    'Settings discloses missing native voice & fallback behavior for Telugu',
    disclosureText.includes('Your phone cannot speak Telugu') && disclosureText.includes('Hindi instead'),
    disclosureText,
  )
  await page.getByRole('button', { name: 'Close settings' }).click()

  check('no uncaught page errors in primary tour flow', errors1.length === 0, errors1.join(' | '))
  await ctx1.close()

  /* ---------------------------------------------------------------- */
  /* 5. ?demo=1 suppresses tour completely                            */
  /* ---------------------------------------------------------------- */
  console.log('\n== Phase 2: ?demo=1 suppression ==')
  const demoCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await demoCtx.addInitScript(speechStub)
  const demoPage = await demoCtx.newPage()
  await demoPage.goto(`${BASE}/?demo=1`, { waitUntil: 'networkidle' })
  await demoPage.waitForTimeout(2900)
  check('?demo=1 never mounts tour overlay on launch', (await demoPage.locator('.tour-overlay').count()) === 0)
  // Even after changing UI language under ?demo=1, tour stays suppressed
  await demoPage.locator('.ui-lang-btn').click()
  await demoPage.waitForSelector('.intro-picker-view', { timeout: 3000 })
  await demoPage.locator('.intro-lang-tile-main').filter({ hasText: 'हिन्दी' }).click()
  await demoPage.waitForFunction(() => !document.querySelector('.intro-modal-card'), null, { timeout: 3000 })
  await demoPage.waitForTimeout(2900)
  const demoStorage = await demoPage.evaluate(() => localStorage.getItem('vanisetu.tour.v1'))
  check(
    '?demo=1 never mounts tour after language switch and leaves tour storage unset',
    (await demoPage.locator('.tour-overlay').count()) === 0 && demoStorage === null,
    String(demoStorage),
  )
  await demoCtx.close()

  /* ---------------------------------------------------------------- */
  /* 6. Hindi fallback when neither native voice nor audio clip plays */
  /* ---------------------------------------------------------------- */
  console.log('\n== Phase 2: Hindi fallback when voice + audio fail ==')
  const fbCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await fbCtx.addInitScript(() => {
    window.__spoken = []
    class StubUtterance {
      constructor(text) {
        this.text = text
        this.lang = ''
        this.onstart = null
        this.onend = null
        this.onerror = null
      }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: StubUtterance })
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speak(u) {
          window.__spoken.push({ text: u.text, lang: u.lang })
          setTimeout(() => {
            if (u.lang === 'hi-IN') {
              u.onstart?.()
              setTimeout(() => u.onend?.(), 80)
            } else {
              u.onerror?.()
            }
          }, 20)
        },
        cancel() {},
        pause() {},
        resume() {},
        getVoices: () => [{ name: 'Google हिन्दी', lang: 'hi-IN', localService: true, default: true, voiceURI: 'hi' }],
        addEventListener() {},
        removeEventListener() {},
      },
    })
    HTMLMediaElement.prototype.play = function failPlay() {
      return Promise.reject(new Error('audio-blocked'))
    }
  })
  const fbPage = await fbCtx.newPage()
  await fbPage.goto(BASE, { waitUntil: 'networkidle' })
  await pickUiLangFromIntro(fbPage, 'தமிழ்')
  await fbPage.waitForSelector('.tour-overlay[data-tour-step="1"]', { timeout: 5000 })
  const fellBackToHindi = await fbPage
    .waitForFunction(() => window.__spoken.some((s) => s.lang === 'hi-IN'), null, { timeout: 4000 })
    .then(() => true)
    .catch(() => false)
  check('tour falls back to Hindi voice when Tamil voice and Opus playback both fail', fellBackToHindi)
  await fbPage.locator('[data-tour-skip]').click()
  await fbPage.waitForFunction(() => !document.querySelector('.tour-overlay'), null, { timeout: 3000 })
  await openSettingsViaHold(fbPage)
  const fbDisclosure = await fbPage.locator('.tour-voice-disclosure').innerText().catch(() => '')
  check(
    'Settings shows exact Hindi fallback disclosure after fallback occurs',
    fbDisclosure.includes('Your phone cannot speak Tamil. The tour uses Hindi instead.'),
    fbDisclosure,
  )
  await fbCtx.close()
} finally {
  await browser.close()
}

console.log(`\n${passes.length} passed, ${failures.length} failed`)
if (failures.length > 0) {
  console.error('Failed checks:\n  - ' + failures.join('\n  - '))
  process.exit(1)
}
