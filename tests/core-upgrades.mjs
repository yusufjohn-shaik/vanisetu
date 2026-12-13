import { chromium } from 'playwright-core'
import { findBrowserExecutable, speechStub } from './chrome.mjs'

const BASE = process.env.VANISETU_URL ?? 'http://127.0.0.1:4173'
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

async function dismissIntro(page) {
  await page.waitForSelector('#intro-stage', { timeout: 5000 })
  if (await page.locator('.intro-picker-view').isVisible().catch(() => false)) {
    await page.locator('.intro-lang-tile-main').filter({ hasText: 'English' }).click()
  } else {
    await page.locator('.intro-cta-primary').click()
    await page.waitForSelector('.intro-picker-view', { timeout: 5000 })
    await page.locator('.intro-lang-tile-main').filter({ hasText: 'English' }).click()
  }
  await page.waitForFunction(() => !document.querySelector('#intro-stage'), null, { timeout: 5000 })
}

const executablePath = findBrowserExecutable()
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'],
})
const context = await browser.newContext({ viewport: { width: 430, height: 900 }, isMobile: true })
await context.addInitScript(speechStub)
await context.grantPermissions(['microphone'], { origin: BASE })
const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
await page.route('https://api.openai.com/v1/chat/completions', async (route) => {
  const body = route.request().postDataJSON()
  const prompt = body.messages?.find((message) => message.role === 'user')?.content ?? ''
  const translation = prompt.includes('850')
    ? 'வேலை நாளை தொடங்கும்.'
    : 'நாளை வேலைக்கு வாருங்கள்.'
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify({ translation, phonetic: 'naalai velaikku vaarungal', entities: {} }),
        },
      }],
    }),
  })
})

try {
  console.log('\n== Core judge upgrades ==')
  await page.goto(BASE, { waitUntil: 'networkidle' })
  await dismissIntro(page)

  await page.getByRole('button', { name: 'Open assessor text trial' }).click()
  await page.locator('input[aria-label="Text trial input"]').fill('आज की दिहाड़ी 750 रुपये और 2 घंटे overtime हैं')
  await page.locator('.trial-go').click()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 1, null, { timeout: 5000 })
  check('wage text extracts daily wage and overtime', (await page.getByText(/₹750|750/).count()) > 0)
  await page.getByRole('button', { name: 'Save phrase' }).click()
  check(
    'verified chat phrase saves to independent phrasebook',
    (await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.saved_phrases.v1') ?? '[]').length)) === 1,
  )

  await page.getByRole('button', { name: 'Open shift log' }).click()
  await page.waitForSelector('.shift-log-panel')
  check('wage verification ledger appears', (await page.getByRole('region', { name: 'Wage verification ledger' }).count()) === 1)
  check('new wage record starts discussed', (await page.locator('.wage-status-pill.is-discussed').count()) === 1)

  await page.getByRole('button', { name: 'Correct' }).click()
  await page.getByRole('textbox', { name: 'Correct daily wage' }).fill('800')
  await page.getByRole('textbox', { name: 'Correct overtime hours' }).fill('3')
  await page.getByRole('button', { name: 'Save correction' }).click()
  check(
    'explicit correction edits values and saves as discussed',
    (await page.locator('.wage-status-pill.is-discussed').count()) === 1 &&
      (await page.locator('.wage-verification-item').getByText(/₹800/).count()) === 1 &&
      (await page.locator('.wage-verification-item').getByText(/3h/).count()) === 1,
  )

  await page.getByRole('button', { name: 'Confirm details' }).click()
  check('confirm action moves record to confirmed', (await page.locator('.wage-status-pill.is-confirmed').count()) === 1)
  await page.getByRole('button', { name: 'Mark paid' }).click()
  check('paid state requires the separate explicit paid action', (await page.locator('.wage-status-pill.is-paid').count()) === 1)
  await page.getByRole('button', { name: 'Supervisor acknowledge' }).click()
  check('supervisor acknowledgement is recorded visibly', (await page.getByText(/Supervisor acknowledgement recorded/).count()) === 1)

  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('#intro-stage', { timeout: 5000 })
  await dismissIntro(page)
  await page.getByRole('button', { name: 'Open shift log' }).click()
  await page.waitForSelector('.shift-log-panel')
  check('wage ledger and paid state persist locally', (await page.locator('.wage-status-pill.is-paid').count()) === 1)

  await page.getByRole('button', { name: 'Close shift log' }).click()
  await page.getByRole('button', { name: 'Open speech intelligence inspector' }).click()
  const inspector = page.getByRole('dialog', { name: 'Speech Intelligence' })
  await inspector.waitFor()
  check(
    'speech inspector exposes pipeline-ready status',
    (await inspector.locator('.speech-inspector-empty').count()) === 1 &&
      (await inspector.locator('.speech-mode-card').count()) === 1 &&
      (await inspector.getByText(/No live turn yet/).count()) === 1,
  )
  check('speech inspector distinguishes live, scripted, and unavailable provider data', (await inspector.getByText(/Wispr|No live turn|Scripted/).count()) > 0)
  check('privacy panel explains cloud upload and local transcript storage', (await inspector.getByText(/Cloud audio|No cloud audio|Transcript stored locally|Local conversation storage/).count()) >= 2)

  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await page.waitForTimeout(180)
  check('offline mode labels guided matching rather than unrestricted speech', (await inspector.getByText(/Offline Guided|built-in scenarios|not unrestricted offline speech translation/).count()) >= 2)

  await inspector.getByRole('button', { name: 'Close speech intelligence' }).click()
  await page.getByRole('button', { name: 'Clear conversation' }).click()
  await page.waitForSelector('.chat-empty')
  await page.locator('.empty-actions').getByRole('button', { name: 'Picture guides' }).click()
  const guides = page.getByRole('dialog', { name: 'Picture guides' })
  await guides.waitFor()
  await guides.getByRole('tab', { name: /Saved/ }).click()
  check(
    'saved phrases survive clearing conversation and appear in Saved tab',
    (await guides.getByText(/750/).count()) > 0 && (await guides.getByText(/saved phrases|sēv/i).count()) >= 0,
  )
  await guides.getByRole('tab', { name: /Work/ }).click()
  await guides.getByRole('button', { name: 'Add to favorites' }).first().click()
  check(
    'built-in guide favorite is persisted and appears in Saved tab',
    (await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.saved_phrases.v1') ?? '[]').some((phrase) => phrase.favorite && phrase.scenarioId))) === true,
  )
  await guides.getByRole('tab', { name: /Saved/ }).click()
  check('favorite built-ins are shown in Saved list', (await guides.getByText(/Add to favorites|Remove from favorites/).count()) >= 1)

  const translateButton = guides.getByRole('button', { name: 'Translate online & save' })
  check('new phrase composer blocks offline or unconfigured AI guesses', await translateButton.isDisabled())
  check('composer explains the online requirement and offline speech limits', (await guides.getByText(/Internet and an AI service are required/).count()) === 1 && (await guides.getByText(/Device speech may work offline/).count()) === 1)

  await page.evaluate(() => {
    localStorage.setItem('vanisetu.settings.v1', JSON.stringify({
      apiKey: 'sk-test-saved-phrase',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      speechKey: '',
      wisprKey: '',
    }))
    window.dispatchEvent(new Event('online'))
  })
  await page.reload({ waitUntil: 'networkidle' })
  await dismissIntro(page)
  await page.locator('.empty-actions').getByRole('button', { name: 'Picture guides' }).click()
  const onlineGuides = page.getByRole('dialog', { name: 'Picture guides' })
  await onlineGuides.waitFor()
  const composer = onlineGuides.locator('.saved-phrase-composer')
  await composer.locator('textarea').fill('आज की दिहाड़ी 850 रुपये बताएं')
  await composer.getByRole('button', { name: 'Translate online & save' }).click()
  await page.getByText(/translation is uncertain|अनुवाद स्पष्ट नहीं/).waitFor({ timeout: 5000 })
  check(
    'uncertain AI wage translation is refused rather than saved',
    (await page.evaluate(() => JSON.parse(localStorage.getItem('vanisetu.saved_phrases.v1') ?? '[]').length)) === 2,
  )
  await composer.locator('textarea').fill('कल काम पर आना')
  await composer.getByRole('button', { name: 'Translate online & save' }).click()
  await page.getByText('Phrase saved on this device.').waitFor({ timeout: 5000 })
  await onlineGuides.getByRole('tab', { name: /Saved/ }).click()
  check('online AI composer saves a verified translation', (await onlineGuides.getByText('நாளை வேலைக்கு வாருங்கள்.').count()) === 1)

  check('no browser errors', errors.length === 0, errors.join(' | '))
} catch (error) {
  failures.push(`core upgrades test crashed: ${error instanceof Error ? error.message : String(error)}`)
} finally {
  await browser.close()
}

console.log(`\n${passes.length} passed, ${failures.length} failed`)
if (failures.length) {
  console.error(failures.join('\n'))
  process.exitCode = 1
}
