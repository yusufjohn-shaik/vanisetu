import { chromium } from 'playwright-core'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const folder = dirname(fileURLToPath(import.meta.url))
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

try {
  const page = await browser.newPage()
  await page.emulateMedia({ media: 'print' })
  await page.goto(`file://${join(folder, 'pitch-deck.html')}`, { waitUntil: 'networkidle' })
  await page.pdf({
    path: join(folder, 'vanisetu-pitch-deck.pdf'),
    format: 'A4',
    printBackground: true,
    preferCSSPageSize: true,
  })
  console.log('Wrote vanisetu-pitch-deck.pdf')
} finally {
  await browser.close()
}
