import { chromium } from 'playwright-core'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findBrowserExecutable, speechStub } from '../tests/chrome.mjs'

const folder = dirname(fileURLToPath(import.meta.url))
const work = '/tmp/opencode/vanisetu-demo-final'
const BASE = process.env.VANISETU_URL ?? 'http://127.0.0.1:3000'
mkdirSync(work, { recursive: true })

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const stageHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><style>
  @font-face { font-family: 'DemoSans'; src: local('Noto Sans'), local('DejaVu Sans'), local('Arial'); }
  * { box-sizing: border-box; }
  html, body { margin: 0; width: 1280px; height: 720px; overflow: hidden; }
  body {
    background: #F2EEE3;
    font-family: 'Noto Sans', 'DejaVu Sans', Arial, sans-serif;
    color: #171512;
    position: relative;
  }
  body::before {
    content: ''; position: absolute; inset: 0;
    background:
      radial-gradient(circle at 92% 8%, rgba(180, 83, 31, 0.10), transparent 34%),
      radial-gradient(circle at 8% 92%, rgba(14, 90, 74, 0.10), transparent 30%),
      linear-gradient(rgba(23,21,18,0.035) 1px, transparent 1px),
      linear-gradient(90deg, rgba(23,21,18,0.035) 1px, transparent 1px);
    background-size: auto, auto, 34px 34px, 34px 34px;
    pointer-events: none;
  }
  .brand { position: absolute; left: 74px; top: 22px; font-size: 17px; font-weight: 800; letter-spacing: .01em; }
  .brand span { color: #B4531F; }
  .meta { position: absolute; right: 76px; top: 22px; font-size: 11.5px; font-weight: 700; letter-spacing: .13em; text-transform: uppercase; color: #6B6558; }
  .chapter { font-size: 11.5px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: #B4531F; margin-bottom: 10px; }
  h1 { font-size: 44px; line-height: 1.06; letter-spacing: -0.03em; margin: 0 0 14px; max-width: 720px; }
  .body { font-size: 17px; line-height: 1.44; color: #4C463D; margin: 0 0 16px; max-width: 710px; min-height: 49px; }
  ul.points { list-style: none; padding: 0; margin: 0; max-width: 710px; }
  ul.points li { position: relative; padding-left: 22px; font-size: 15.2px; line-height: 1.4; margin-bottom: 9px; color: #171512; }
  ul.points li::before { content: ''; position: absolute; left: 0; top: 7px; width: 8px; height: 8px; border-radius: 2px; background: #B4531F; }
  ul.points li:nth-child(2)::before { background: #0E5A4A; }
  ul.points li:nth-child(3)::before { background: #B3261E; }
  .side { position: absolute; left: 448px; top: 64px; width: 758px; }
  .proof { display: flex; gap: 8px; justify-content: flex-start; flex-wrap: wrap; width: 758px; margin-top: 20px; }
  .proof span { border: 1px solid rgba(23,21,18,.18); background: #FFFDF8; border-radius: 999px; padding: 6px 12px; font-size: 11px; font-weight: 700; color: #6B6558; }
  .proof span.hot { border-color: rgba(180,83,31,.4); color: #8A3B14; background: #F8E9D9; }
  .phone { position: absolute; left: 72px; top: 52px; width: 290px; height: 598px; border: 10px solid #171512; border-radius: 38px; background: #171512; box-shadow: 0 26px 54px rgba(23,21,18,.26); overflow: hidden; }
  .phone iframe { width: 390px; height: 844px; border: 0; transform: scale(0.685); transform-origin: top left; background: #F2EEE3; }
  .phone::after { content: ''; position: absolute; left: 50%; top: 8px; width: 82px; height: 6px; border-radius: 999px; background: rgba(255,255,255,.16); transform: translateX(-50%); }
  .caption { position: absolute; left: 74px; right: 76px; bottom: 22px; min-height: 50px; border-radius: 10px; background: rgba(23,21,18,.94); color: #F6F2E7; padding: 13px 18px 13px 20px; font-size: 15px; line-height: 1.35; font-weight: 600; display: flex; align-items: center; gap: 12px; box-shadow: 0 10px 28px rgba(0,0,0,.2); }
  .caption::before { content: ''; width: 5px; align-self: stretch; border-radius: 4px; background: #B4531F; flex: none; }
  .caption .tag { font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: #F0A45C; flex: none; }
  .progress { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(23,21,18,.12); }
  .progress i { display: block; height: 100%; width: 0; background: #0E5A4A; transition: width .3s linear; }
</style></head><body>
  <div class="brand">VaniSetu <span>· बोल सेतु</span></div>
  <div class="meta">3-minute product walkthrough · zero keys</div>
  <div class="phone"><iframe id="app" src="/" title="VaniSetu app"></iframe></div>
  <div class="side">
    <div class="chapter" id="chapter">00 · INTRO</div>
    <h1 id="title">A voice bridge for India's workers</h1>
    <p class="body" id="body"></p>
    <ul class="points" id="points"></ul>
    <div class="proof" id="proof"></div>
  </div>
  <div class="caption"><span class="tag" id="tag">LIVE</span><span id="caption"></span></div>
  <div class="progress"><i id="bar"></i></div>
</body></html>`

const browser = await chromium.launch({
  executablePath: findBrowserExecutable(),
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
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
  recordVideo: { dir: work, size: { width: 1280, height: 720 } },
})
await context.addInitScript(speechStub)
await context.grantPermissions(['microphone'], { origin: BASE })

const startedAt = Date.now()
const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
page.on('console', (message) => {
  if (message.type() !== 'error') return
  const text = message.text()
  if (/Failed to load resource|net::ERR|favicon/i.test(text)) return
  errors.push(`console: ${text}`)
})
await page.route(`${BASE}/stage`, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: stageHtml }))
await page.goto(`${BASE}/stage`, { waitUntil: 'networkidle' })

const app = page.frameLocator('#app')
await app.locator('.walk-panel').first().waitFor({ timeout: 15000 })
await page.bringToFront()

const timeline = []
const captions = []
let lastSpoken = 0
const spokenCues = []
const poll = setInterval(async () => {
  try {
    const spoken = await page.evaluate(() => document.querySelector('#app')?.contentWindow?.__spoken ?? [])
    if (spoken.length > lastSpoken) {
      for (let i = lastSpoken; i < spoken.length; i += 1) {
        spokenCues.push({ ...spoken[i], t: (Date.now() - startedAt) / 1000 })
      }
      lastSpoken = spoken.length
    }
  } catch {
    // The iframe may be between navigations; ignore.
  }
}, 220)

const setPanel = async ({ chapter, title, body, points, proof = [], tag = 'LIVE' }) => {
  await page.evaluate(({ chapter, title, body, points, proof, tag }) => {
    document.getElementById('chapter').textContent = chapter
    document.getElementById('title').textContent = title
    document.getElementById('body').textContent = body
    document.getElementById('points').innerHTML = points.map((point) => `<li>${point}</li>`).join('')
    document.getElementById('proof').innerHTML = proof.map((item) => `<span class="${item.hot ? 'hot' : ''}">${item.label}</span>`).join('')
    document.getElementById('tag').textContent = tag
    document.getElementById('caption').textContent = ''
  }, { chapter, title, body, points, proof, tag })
}

const say = async (text, narration, ms, progress) => {
  const at = (Date.now() - startedAt) / 1000
  captions.push({ text, narration, t: at })
  timeline.push({ text, t: at, ms })
  await page.evaluate(({ text, progress }) => {
    document.getElementById('caption').textContent = text
    document.getElementById('bar').style.width = `${progress}%`
  }, { text, progress })
  await wait(ms)
}

try {
  /* 00 — intro ------------------------------------------------------- */
  await setPanel({
    chapter: '00 · INTRO',
    title: "A voice bridge for India's workers",
    body: 'A two-panel walkie-talkie for the 70 million workers who speak fluently but cannot read an English menu.',
    points: [
      'Worker speaks Bhojpuri. Supervisor hears Tamil.',
      'No reading, no typing, no account, no required API key.',
      'One codebase: web, Docker and Capacitor Android.',
    ],
    proof: [{ label: '11 languages' }, { label: '31 picture guides' }, { label: '174 checks passing', hot: true }],
  })
  await say(
    'VaniSetu is a two-panel walkie-talkie for India’s workers. The worker speaks Bhojpuri. The supervisor hears Tamil. No reading, no typing, no account.',
    'VaniSetu is a two-panel walkie-talkie for India’s workers. The worker speaks Bhojpuri. The supervisor hears Tamil. No reading, no typing, no account.',
    15000,
    4,
  )

  /* 01 — home -------------------------------------------------------- */
  await setPanel({
    chapter: '01 · THE HOME SCREEN',
    title: 'Two panels. One conversation.',
    body: 'Green is the local supervisor. Orange is the migrant worker. The control strip sits between them, not in a hidden menu.',
    points: [
      'Each panel has its own native-script language trigger.',
      'Status, 180° flip, picture guides and SOS are always one thumb away.',
      'The latest translation stays large, with phonetics underneath.',
    ],
    proof: [{ label: 'Offline · guided' }, { label: 'Tap to replay' }, { label: 'No login' }],
  })
  await say(
    'Green is the local supervisor. Orange is the worker. Between them: live status, a 180-degree flip, picture guides and SOS.',
    'Green is the local supervisor. Orange is the worker. Between them: live status, a 180-degree flip, picture guides and SOS.',
    15000,
    10,
  )

  /* 02 — languages --------------------------------------------------- */
  await setPanel({
    chapter: '02 · LANGUAGE',
    title: 'Each side chooses its own language.',
    body: 'Five worker languages and eight local languages, every control written in the script the speaker actually reads.',
    points: [
      'Worker: Bhojpuri, Hindi, Odia, Bengali or Telugu.',
      'Local: Tamil, Kannada, Malayalam, Marathi, Gujarati, Telugu, Hindi or English.',
      'Device voice needs no network after the app has loaded.',
    ],
    proof: [{ label: '5 worker' }, { label: '8 local' }, { label: '11 scripts' }],
  })
  await app.locator('.walk-panel.is-local .lang-trigger').click()
  await app.locator('.lang-popover[aria-label="Local language"]').waitFor({ state: 'visible' })
  await wait(1200)
  await app.locator('.lang-popover .lang-pill').filter({ hasText: 'ಕನ್ನಡ' }).click()
  await wait(2200)
  await say(
    'Switch the local panel to Kannada. The card, the phonetics and the spoken voice follow immediately.',
    'Each side chooses its own language. Here the local panel switches to Kannada. The card, the phonetics and the voice follow immediately.',
    7000,
    18,
  )
  await app.locator('.walk-panel.is-local .lang-trigger').click()
  await app.locator('.lang-popover[aria-label="Local language"]').waitFor({ state: 'visible' })
  await app.locator('.lang-popover .lang-pill').filter({ hasText: 'தமிழ்' }).click()
  await wait(900)

  /* 03 — quick phrase + billboard ----------------------------------- */
  await setPanel({
    chapter: '03 · ONE-TAP PHRASE',
    title: 'A picture phrase is a full sentence.',
    body: 'Tap the safety chip and the local panel speaks the translation. Open the card for a fullscreen billboard on a noisy site.',
    points: [
      'Worker phrases are grouped by work, health, pay and ration.',
      'Roman phonetics help a second listener say it back.',
      'Tap any card to show it across a table or counter.',
    ],
    proof: [{ label: 'Tamil voice' }, { label: 'Billboard mode' }, { label: 'Offline match' }],
  })
  await app.locator('.walk-panel.is-labour .walk-chip').first().click()
  await wait(1800)
  await say(
    'One tap speaks the Tamil translation. The card can open full-screen when the room is loud.',
    'One tap speaks the Tamil translation. The card can open full-screen when the room is loud.',
    7000,
    25,
  )
  await app.locator('.walk-panel.is-local .walk-card').click()
  await app.locator('.billboard-card').waitFor({ timeout: 5000 })
  await wait(3200)
  await app.locator('.billboard-speak-btn').click()
  await wait(2200)
  await app.getByRole('button', { name: 'Close large card' }).click()
  await app.locator('.billboard-card').waitFor({ state: 'detached' }).catch(() => {})
  await wait(700)

  /* 04 — flip -------------------------------------------------------- */
  await setPanel({
    chapter: '04 · TABLE-TOP FLIP',
    title: 'Turn the phone around, not the conversation.',
    body: 'One tap rotates the local panel 180 degrees so two people can read it from opposite sides of a desk.',
    points: [
      'The worker panel stays upright for the worker.',
      'The local panel flips for the supervisor across the table.',
      'Flip state is announced to assistive technology.',
    ],
    proof: [{ label: '180°' }, { label: 'Face to face' }, { label: 'One tap' }],
  })
  await app.getByRole('button', { name: /Flip the local area/i }).click()
  await wait(2600)
  await say(
    'Flip the local panel for a face-to-face conversation across a table. Tap again to return.',
    'Flip the local panel for a face-to-face conversation across a table. Tap again to return.',
    6500,
    32,
  )
  await app.getByRole('button', { name: /Flip the local area/i }).click()
  await wait(700)

  /* 05 — guides ------------------------------------------------------ */
  await setPanel({
    chapter: '05 · PICTURE GUIDES',
    title: '31 situations that work without a network.',
    body: 'Safety, health, wages and ration. The offline banner is explicit, and the native-only relay is visibly disabled.',
    points: [
      'Featured tiles: helmet, bleeding, daily wage, live wire.',
      'All 31 guides are reachable in a searchable sheet.',
      'No fake relay: the web build says Pair is native-only.',
    ],
    proof: [{ label: 'Offline pack' }, { label: '31 guides' }, { label: 'Honest relay state', hot: true }],
  })
  await app.getByRole('button', { name: 'Guides', exact: true }).click()
  await app.locator('.guides-screen').waitFor()
  await wait(2800)
  await say(
    'Picture guides cover 31 field situations offline. The relay card is disabled and labelled native-only in the web build.',
    'Picture guides cover thirty-one field situations offline. The relay card is disabled and labelled native-only in the web build.',
    9000,
    42,
  )

  /* 06 — SOS --------------------------------------------------------- */
  await setPanel({
    chapter: '06 · EMERGENCY',
    title: 'A two-second hold, not an accidental tap.',
    body: 'Hold SOS to open Emergency Mode. It speaks the alert in the local language and offers one-tap 108 and 112.',
    points: [
      'Short taps cancel; only a full two-second hold opens the screen.',
      'The call links are tel:108 and tel:112 — never auto-dialled.',
      'The alert is spoken in eight local languages.',
    ],
    proof: [{ label: '2s hold' }, { label: 'tel:108 / 112' }, { label: 'Spoken alert' }],
  })
  const sosBadge = app.locator('.guides-sos-badge')
  await sosBadge.scrollIntoViewIfNeeded()
  await say('Hold SOS for two seconds.', 'Hold SOS for two seconds.', 1600, 50)
  await sosBadge.hover()
  await page.mouse.down()
  await wait(2350)
  await page.mouse.up()
  await app.locator('.emergency-screen').waitFor({ timeout: 5000 })
  await wait(2500)
  await say(
    'Emergency Mode speaks the alert and shows 108 and 112. We never auto-dial a call.',
    'Emergency Mode speaks the alert and shows 108 and 112. We never auto-dial a call.',
    7000,
    56,
  )
  await page.keyboard.press('Escape')
  await app.locator('.emergency-screen').waitFor({ state: 'detached', timeout: 5000 })
  await wait(500)
  await app.getByRole('button', { name: 'Walkie-Talkie', exact: true }).click()
  await wait(700)

  /* 07 — settings ---------------------------------------------------- */
  await setPanel({
    chapter: '07 · SETTINGS',
    title: 'Keys are optional. Startup is not.',
    body: 'Open Settings from the status pill or the tab. With no keys the app runs guided and on-device; add server keys later for cloud speech.',
    points: [
      'No .env and no secrets are required to boot.',
      'Wispr Flow and an LLM are upgrades, not gates.',
      'Shift log and sample conversations live here.',
    ],
    proof: [{ label: 'Zero-key boot' }, { label: 'Guided mode' }, { label: 'Device voice' }],
  })
  await app.locator('.walk-status').click()
  await app.locator('.settings-panel').waitFor()
  await wait(3200)
  await say(
    'Settings opens from the status pill. With no keys, the app runs guided and on-device. Cloud keys are optional.',
    'Settings opens from the status pill. With no keys, the app runs guided and on-device. Cloud keys are optional.',
    7500,
    62,
  )

  /* 08 — sample conversation ---------------------------------------- */
  await setPanel({
    chapter: '08 · SIX-TURN SAMPLE',
    title: 'A whole shift in thirteen seconds.',
    body: 'Play sample runs a Bhojpuri worker and a Tamil supervisor through wages, safety and a bank transfer.',
    points: [
      'Six bilingual turns, each translated and spoken.',
      'Cards record the route, phonetics and the matched guide.',
      'The same flow works with a live microphone or a text trial.',
    ],
    proof: [{ label: '6 turns' }, { label: 'Tamil + Hindi' }, { label: 'Log saved' }],
  })
  await app.locator('.settings-tool-btn').filter({ hasText: 'Play sample' }).click()
  await app.locator('.sample-card').first().click()
  await app.locator('.walk-demo-strip').waitFor()
  await wait(2500)
  await say(
    'Play sample runs six turns: Bhojpuri to Tamil, then Tamil back to Bhojpuri, with wages and safety.',
    'Play sample runs six turns: Bhojpuri to Tamil, then Tamil back to Bhojpuri, with wages and safety.',
    5000,
    70,
  )
  await app.locator('.walk-demo-strip').waitFor({ state: 'detached', timeout: 60000 })
  await wait(2800)
  await app.getByRole('button', { name: 'Log', exact: true }).click()
  await app.locator('.chat-card').first().waitFor()
  await wait(2200)
  await say(
    'Every turn is in the Log with replay, phonetics, feedback and native quick replies.',
    'Every turn is in the Log with replay, phonetics, feedback and native quick replies.',
    7500,
    78,
  )

  /* 09 — log replay -------------------------------------------------- */
  await setPanel({
    chapter: '09 · ACCOUNTABILITY',
    title: 'A conversation you can replay and prove.',
    body: 'The shift log is not a chat toy. It is a record of what was said about pay, overtime and safety.',
    points: [
      'Replay any card in the speaker’s language.',
      'Quick replies answer without touching the microphone.',
      'The shift ledger turns the log into a spoken receipt.',
    ],
    proof: [{ label: 'Replay' }, { label: 'Quick reply' }, { label: 'WhatsApp receipt' }],
  })
  await app.locator('.chat-scroll').evaluate((el) => { el.scrollTop = 0 })
  await wait(1200)
  await app.locator('.chat-card').first().getByRole('button', { name: /Replay Audio/i }).click()
  await wait(2600)
  await say(
    'Replay speaks the card again. The worker hears their own language; the supervisor hears theirs.',
    'Replay speaks the card again. The worker hears their own language; the supervisor hears theirs.',
    7000,
    85,
  )

  /* 10 — shift log --------------------------------------------------- */
  await app.getByRole('button', { name: 'Settings', exact: true }).click()
  await app.locator('.settings-panel').waitFor()
  await app.locator('.settings-tool-btn').filter({ hasText: 'Shift log' }).click()
  await app.locator('.shift-log-panel').waitFor()
  await app.getByRole('button', { name: 'Hear shift summary aloud' }).click()
  await wait(2600)
  await say(
    'The Shift Ledger reads the pay and safety summary aloud and exports a WhatsApp receipt.',
    'The Shift Ledger reads the pay and safety summary aloud and exports a WhatsApp receipt.',
    7500,
    91,
  )
  await app.getByRole('button', { name: 'Close shift log' }).click()
  await wait(500)

  /* 11 — proof ------------------------------------------------------- */
  await setPanel({
    chapter: '10 · WHAT IS VERIFIED',
    title: '174 checks. One honest build.',
    body: 'The same suite passes against the Vite preview and the Docker container. No keys, no console errors, no invented features.',
    points: [
      '135 UI checks, 24 Wispr transport and fallback checks, 15 proxy checks.',
      '390×844, 360×640 and 1280×900 with zero horizontal overflow.',
      'Docker compose serves port 3000 with no .env and no secrets.',
    ],
    proof: [{ label: 'Docker HTTP 200' }, { label: 'Zero console errors' }, { label: 'No fake relay', hot: true }],
  })
  await app.getByRole('button', { name: 'Walkie-Talkie', exact: true }).click()
  await wait(1500)
  await say(
    '174 automated checks pass against this build, including the Docker container. No keys, no secrets, no console errors.',
    'One hundred seventy-four automated checks pass against this build, including the Docker container. No keys, no secrets, no console errors.',
    9500,
    96,
  )

  /* 12 — end --------------------------------------------------------- */
  await setPanel({
    chapter: '11 · TRY IT',
    title: 'Speak. Translate. Show. Call for help.',
    body: 'Live at vanisetu-theta.vercel.app. The code, Docker setup, deck and this walkthrough are public.',
    points: [
      'Live demo: vanisetu-theta.vercel.app/?demo=1',
      'Code: github.com/yusufjohn-shaik/vanisetu',
      'Run locally: docker compose up --build → localhost:3000',
    ],
    proof: [{ label: 'Live on Vercel' }, { label: 'Docker ready' }, { label: '174 checks', hot: true }],
  })
  await say(
    'Try it at vanisetu-theta.vercel.app. The code, Docker setup and deck are public. Thank you.',
    'Try it at vanisetu theta dot vercel dot app. The code, Docker setup and deck are public. Thank you.',
    9000,
    100,
  )
} catch (error) {
  errors.push(`fatal: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
  console.error('FATAL', error)
} finally {
  clearInterval(poll)
  const rawPath = await page.video().path()
  await context.close()
  await browser.close()
  copyFileSync(rawPath, join(work, 'stage.webm'))
  writeFileSync(
    join(work, 'timeline.json'),
    JSON.stringify({ duration: (Date.now() - startedAt) / 1000, captions, spokenCues, timeline, errors }, null, 2),
  )
  console.log(`Recorded ${(Date.now() - startedAt) / 1000}s. Errors: ${errors.length}`)
  if (errors.length) console.log(errors.join('\n'))
}
