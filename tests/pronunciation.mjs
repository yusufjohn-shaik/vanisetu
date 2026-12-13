import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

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

const mockVoices = [
  { name: 'Google US English', lang: 'en-US', localService: false, default: true, voiceURI: 'Google US English' },
  { name: 'Google UK English Female', lang: 'en-GB', localService: false, default: false, voiceURI: 'Google UK English Female' },
  { name: 'Microsoft Ravi - English (India)', lang: 'en-IN', localService: true, default: false, voiceURI: 'Microsoft Ravi' },
  { name: 'Bangla Bangladesh', lang: 'bn-BD', localService: false, default: false, voiceURI: 'Bangla BD' },
  { name: 'Google বাংলা (India)', lang: 'bn-IN', localService: true, default: false, voiceURI: 'hi-bn-in' },
  { name: 'Microsoft Swara Online (Natural) - Hindi (India)', lang: 'hi-IN', localService: false, default: false, voiceURI: 'Swara' },
]

const store = new Map()
class StubSpeechSynthesisUtterance {
  constructor(text) {
    this.text = text
  }
}
globalThis.SpeechSynthesisUtterance = StubSpeechSynthesisUtterance
globalThis.window = {
  setTimeout: globalThis.setTimeout.bind(globalThis),
  clearTimeout: globalThis.clearTimeout.bind(globalThis),
  SpeechSynthesisUtterance: StubSpeechSynthesisUtterance,
  speechSynthesis: {
    getVoices: () => mockVoices,
    addEventListener() {},
    removeEventListener() {},
    cancel() {},
    resume() {},
    speak() {},
  },
}
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
  configurable: true,
})
Object.defineProperty(globalThis, 'navigator', {
  value: { onLine: true, userAgent: 'Mozilla/5.0' },
  configurable: true,
})

const rootDir = fileURLToPath(new URL('..', import.meta.url))
const workDir = await mkdtemp(join(tmpdir(), 'vanisetu-pronunciation-'))
const entryFile = join(workDir, 'entry.ts')
const outFile = join(workDir, 'bundle.mjs')
const importSpec = (rel) => join(rootDir, rel).replaceAll('\\', '/')

await writeFile(
  entryFile,
  `
  export { formatSpeechForIndianTts, recommendedSpeechRate } from '${importSpec('src/lib/pronunciation.ts')}';
  export { tts } from '${importSpec('src/lib/tts.ts')}';
  `,
  'utf8',
)

await build({
  entryPoints: [entryFile],
  outfile: outFile,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  define: { 'import.meta.env': JSON.stringify({}) },
})

const { formatSpeechForIndianTts, recommendedSpeechRate, tts } = await import(pathToFileURL(outFile).href)

try {
  console.log('\n== Indian accent & pronunciation accuracy ==')

  const hiPay = formatSpeechForIndianTts('आज ₹1,200 और 2h OT UPI से मिलेगा', 'hin')
  check(
    'expands INR symbol, overtime shorthand, and UPI cleanly in Hindi',
    hiPay.includes('1200 रुपये') && hiPay.includes('2 घंटे ओवरटाइम') && hiPay.includes('U P I'),
    hiPay,
  )

  const taPay = formatSpeechForIndianTts('தினக்கூலி ₹750 + Rs. 200 OT', 'tam')
  check(
    'expands currency and overtime naturally in Tamil',
    taPay.includes('750 ரூபாய்') && taPay.includes('200 ரூபாய்') && taPay.includes('ஓவர்டைம்'),
    taPay,
  )

  const tePay = formatSpeechForIndianTts('రోజు కూలీ ₹900 మరియు 3h OT', 'tel')
  check(
    'expands currency and overtime naturally in Telugu',
    tePay.includes('900 రూపాయలు') && tePay.includes('3 గంటల ఓవర్‌టైమ్'),
    tePay,
  )

  const enSite = formatSpeechForIndianTts('Wear helmet/gloves · Check BP — Rs. 500 advance', 'eng')
  check(
    'replaces slashes, dots, dashes and Rs. for smooth Indian English cadence',
    enSite.includes('helmet, gloves, Check B P, 500 rupees advance'),
    enSite,
  )

  check(
    'recommended speech cadence is slower for Bhojpuri and Dravidian/Odia scripts',
    recommendedSpeechRate('bho') < recommendedSpeechRate('hin') &&
      recommendedSpeechRate('tam') < recommendedSpeechRate('eng'),
    JSON.stringify({
      bho: recommendedSpeechRate('bho'),
      tam: recommendedSpeechRate('tam'),
      hin: recommendedSpeechRate('hin'),
      eng: recommendedSpeechRate('eng'),
    }),
  )

  const engVoice = tts.getVoice('eng')
  check(
    'English prefers en-IN voice over en-US and en-GB',
    engVoice?.lang === 'en-IN' && engVoice?.name.includes('Ravi'),
    JSON.stringify(engVoice),
  )

  const benVoice = tts.getVoice('ben')
  check(
    'Bengali prefers bn-IN Indian accent voice over bn-BD',
    benVoice?.lang === 'bn-IN',
    JSON.stringify(benVoice),
  )

  check(
    'hasIndianVoice detects genuine -IN voices accurately',
    tts.hasIndianVoice('eng') && tts.hasIndianVoice('hin') && tts.hasIndianVoice('ben'),
  )
} finally {
  await rm(workDir, { recursive: true, force: true })
}

console.log(`\n${passes.length} passed, ${failures.length} failed`)
if (failures.length) {
  console.log('\nFailures:')
  for (const failure of failures) console.log(` - ${failure}`)
  process.exit(1)
}
