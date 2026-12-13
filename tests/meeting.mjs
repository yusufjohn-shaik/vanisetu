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
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'],
})
const context = await browser.newContext({ viewport: { width: 430, height: 900 }, isMobile: true })
await context.addInitScript(speechStub)
const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))

try {
  console.log('\n== Meeting-to-execution agent ==')
  await page.goto(`${BASE}/?demo=1`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Open meeting action tracker' }).click()
  const dialog = page.getByRole('dialog', { name: 'Meeting → action tracker' })
  await dialog.waitFor()

  await dialog.getByRole('button', { name: 'Run 1-minute scripted demo' }).click()
  check(
    'demo extraction returns structured decision, action, owner, due date, and urgency fields',
    (await dialog.getByText('₹750', { exact: false }).count()) > 0 &&
      (await dialog.getByText('Owner: Supervisor · Deadline: Tomorrow', { exact: false }).count()) > 0 &&
      (await dialog.getByText('Urgency: urgent', { exact: false }).count()) > 0,
  )
  check('scripted transcript is visibly labeled', (await dialog.getByText('Scripted sample').count()) === 1)

  await dialog.getByRole('button', { name: 'Save reviewed items to in-app tracker' }).click()
  await dialog.getByText('In-app tracker · 3 tasks').waitFor()
  check('reviewed task list and per-person weekly digest appear', (await dialog.getByText('Supervisor (2 open)').count()) > 0)

  await dialog.getByRole('button', { name: 'Try scripted wage-change follow-up' }).click()
  await dialog.getByRole('button', { name: 'Save reviewed items to in-app tracker' }).click()
  await dialog.getByRole('region', { name: 'Decision conflicts' }).waitFor()
  check('cross-meeting memory flags a changed wage decision', (await dialog.getByText(/₹750/).count()) > 0 && (await dialog.getByText(/₹850/).count()) > 0)

  await dialog.getByRole('button', { name: 'Export' }).click()
  const confirmation = dialog.getByRole('alertdialog', { name: 'Confirm tracker export' })
  await confirmation.waitFor()
  check('export requires explicit in-app confirmation', (await confirmation.getByText(/Nothing is posted to an external service/).count()) === 1)
  await confirmation.getByRole('button', { name: 'Cancel' }).click()
  await dialog.getByRole('button', { name: 'Export' }).click()
  const downloadPromise = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Confirm export' }).click()
  const download = await downloadPromise
  check('confirmed export downloads a local JSON tracker', download.suggestedFilename().endsWith('.json'))
  await download.delete()

  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Open meeting action tracker' }).click()
  const reopened = page.getByRole('dialog', { name: 'Meeting → action tracker' })
  await reopened.getByText('In-app tracker · 4 tasks').waitFor()
  check('meeting tasks and memory persist after reload', true)
  check('no browser errors', errors.length === 0, errors.join(' | '))
} catch (error) {
  failures.push(`meeting agent test crashed: ${error instanceof Error ? error.message : String(error)}`)
} finally {
  await browser.close()
}

console.log(`\n${passes.length} passed, ${failures.length} failed`)
if (failures.length) {
  console.error(failures.join('\n'))
  process.exitCode = 1
}
