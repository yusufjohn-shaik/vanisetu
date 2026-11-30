import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const folder = dirname(fileURLToPath(import.meta.url))
const work = '/tmp/opencode/vanisetu-demo'
const base = process.env.BOLSETU_URL ?? 'http://127.0.0.1:4173'
mkdirSync(work, { recursive: true })

// Keep the demo deterministic: stub speech so no key or audio device is needed.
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
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: StubUtterance })
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: {
      speak(u) {
        window.__spoken.push({ text: u.text, lang: u.lang })
        setTimeout(() => u.onstart?.(), 30)
        setTimeout(() => u.onend?.(), 220)
      },
      cancel() {}, pause() {}, resume() {}, getVoices() { return [] },
      addEventListener() {}, removeEventListener() {},
    },
  })
}

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'],
})

const errors = []
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function makeCardPage(title, lines, accent, durationSec = 60) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const card = (title, lines, accent) => `<!doctype html><html><head><meta charset="utf-8"><style>
    *{box-sizing:border-box} html,body{margin:0;height:100%}
    body{background:#0F172A;color:#F8FAFC;font-family:'Noto Sans','DejaVu Sans',Arial,sans-serif;
      display:flex;flex-direction:column;justify-content:center;padding:90px;position:relative;overflow:hidden}
    body:before{content:'';position:absolute;left:0;top:0;bottom:0;width:16px;background:${accent}}
    .kicker{color:${accent};font-size:20px;font-weight:700;letter-spacing:.18em;text-transform:uppercase}
    h1{font-size:76px;margin:18px 0 10px;line-height:1}
    h2{font-size:34px;margin:0 0 36px;color:#CBD5E1;font-weight:500}
    p{font-size:23px;margin:8px 0;color:#94A3B8}
    .pill{display:inline-block;border:1px solid ${accent};color:${accent};border-radius:999px;padding:8px 20px;font-size:18px;margin-top:28px}
  </style></head><body><div class="kicker">BolSetu · Hackathon prototype</div><h1>${title}</h1><h2>${lines[0]}</h2>
  ${lines.slice(1).map((line) => `<p>${line}</p>`).join('')}<span class="pill">${lines.at(-1)}</span></body></html>`

  await page.setContent(card(title, lines, accent))
  return { page, durationSec }
}

try {
  /* ---------- TITLE CARD (60 s) ---------- */
  const { page: titlePage, durationSec: tDur } = await makeCardPage('VaniSetu', [
    'A voice bridge for every worker',
    'No reading. No typing. No keys needed.',
    'Demo: offline phrasebook, speech, guides, emergency mode',
    'docker compose up --build → localhost:3000',
  ], '#F97316')
  await wait(tDur * 1000) // 60 s title card
  await titlePage.close()

  /* ---------- END CARD (60 s) ---------- */
  const { page: endPage, durationSec: eDur } = await makeCardPage('VaniSetu', [
    'When a paid service is missing, VaniSetu falls back.',
    'Wispr key missing → device speech. LLM key missing → offline phrasebook.',
    'GitHub code · Docker compose · PDF deck · demo video',
    'Round 2 submission · 27–30 Nov',
  ], '#0D9488')
  await wait(eDur * 1000) // 60 s end card
  await endPage.close()

  /* ---------- 390x844 app recording ---------- */
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    recordVideo: { dir: work, size: { width: 390, height: 844 } },
  })
  await context.addInitScript(speechStub)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|ERR_/i.test(m.text())) errors.push(`console: ${m.text()}`)
  })

  await page.goto(base, { waitUntil: 'networkidle' })
  await page.addStyleTag({ content: `
    .demo-caption{position:fixed;left:14px;right:14px;bottom:18px;z-index:99999;
      background:rgba(15,23,42,.94);color:#F8FAFC;border-left:5px solid #F97316;
      border-radius:10px;padding:11px 14px;font:600 14px/1.35 'Noto Sans',Arial,sans-serif;
      box-shadow:0 8px 28px rgba(0,0,0,.35)}
    .demo-caption.teal{border-left-color:#0D9488}
  ` })
  await page.evaluate(() => {
    const el = document.createElement('div')
    el.id = 'demo-caption'
    el.className = 'demo-caption'
    document.body.appendChild(el)
  })
  const caption = async (text, ms = 2600, teal = false) => {
    await page.evaluate(({ text, teal }) => {
      const el = document.getElementById('demo-caption')
      el.textContent = text
      el.classList.toggle('teal', teal)
    }, { text, teal })
    await wait(ms)
  }

  await caption('VaniSetu: speak in your language. The other person hears theirs.', 3200)
  await caption('Worker side holds to talk. Local side listens — no reading or typing.', 3000, true)
  await page.getByRole('button', { name: /Flip the local area/i }).click()
  await caption('Table-top mode: the central switch flips the local side 180°.', 3200)
  await page.getByRole('button', { name: /Flip the local area/i }).click()

  await page.getByRole('button', { name: 'Open settings' }).click()
  await page.waitForSelector('.settings-panel')
  await caption('No keys set: AI shows OFFLINE, Wispr shows DEVICE. The app still starts.', 3800)
  await page.getByRole('button', { name: 'Close settings' }).click()

  await caption('Six-turn sample conversation. Worker Bhojpuri → local Tamil.', 3000, true)
  await page.getByRole('button', { name: 'Simulate Sample Conversation' }).click()
  await page.waitForSelector('.sample-card')
  await page.locator('.sample-card').first().click()
  await page.waitForFunction(() => document.querySelectorAll('.chat-card').length === 6, null, { timeout: 50000 })
  await caption('Every turn is translated, spoken aloud, and shown with phonetics.', 3600)
  await page.getByRole('button', { name: 'Simulate Sample Conversation' }).click()
  await page.waitForSelector('.sample-card')
  await page.getByRole('button', { name: 'Close samples' }).click()

  await caption('Picture guides: one tap translates common safety and health tasks.', 2800)
  await page.getByRole('button', { name: 'Open picture guides' }).click()
  await page.waitForSelector('.guides-panel')
  await page.getByRole('tab', { name: /Health/i }).click()
  await page.locator('.guide-card').first().click()
  await page.waitForFunction(() => !document.querySelector('.guides-panel'))
  await wait(900)
  await caption('Guide answer appears as a card and is spoken in the local language.', 3000, true)

  await caption('Emergency mode: urgent local-language speech and one-tap 108 / 112.', 3200)
  await page.getByRole('button', { name: 'Open Emergency Mode' }).click()
  await page.waitForSelector('.emergency-screen')
  await page.locator('.emergency-lang-pill').filter({ hasText: 'ಕನ್ನಡ' }).click()
  await wait(1400)
  await page.getByRole('button', { name: 'Close emergency mode' }).click()

  await caption('Built for low-literacy workers: one button, nine languages, offline first.', 3600)

  /* --- Additional steps to reach 3 minutes total --- */
  await caption('Switch local language to Kannada.', 2800, true)
  await page.locator('.zone-local .lang-pill').filter({ hasText: 'ಕನ್ನಡ' }).click()
  await caption('Kannada selected.', 2000)

  await caption('Switch back to Tamil.', 2800, true)
  await page.locator('.zone-local .lang-pill').filter({ hasText: 'தமிழ்' }).click()
  await caption('Tamil selected again.', 2000)

  await caption('The app is ready for a worker and a local person to communicate.', 3400)

  const rawPath = await page.video().path()
  await context.close()
  copyFileSync(rawPath, join(work, 'app.webm'))
  const elapsed = Math.round(Date.now() / 1000)
  console.log(`Recorded app segment (${elapsed}s). Console errors: ${errors.length}`)
  if (errors.length) console.log(errors.join('\n'))
} finally {
  await browser.close()
}

/* ---------- Compose a 16:9 MP4 with title, app and end cards ---------- */
const scalePad = 'scale=-2:660:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0x0F172A,setsar=1,fps=30'
execFileSync('ffmpeg', ['-y', '-i', join(work, 'app.webm'), '-vf', scalePad,
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-an', join(work, 'app.mp4')], { stdio: 'inherit' })

for (const name of ['title', 'end']) {
  execFileSync('ffmpeg', ['-y', '-loop', '1', '-t', '60', '-i', join(work, `${name}.png`),
    '-vf', 'scale=1280:720,setsar=1,fps=30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
    '-pix_fmt', 'yuv420p', '-an', join(work, `${name}.mp4`)], { stdio: 'inherit' })
}

const list = join(work, 'list.txt')
writeFileSync(list, [
  `file '${join(work, 'title.mp4')}'`,
  `file '${join(work, 'app.mp4')}'`,
  `file '${join(work, 'end.mp4')}'`,
].join('\n') + '\n')

execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', list,
  '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
  '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart',
  join(folder, 'vanisetu-demo.mp4')], { stdio: 'inherit' })

console.log('Wrote vanisetu-demo.mp4')
