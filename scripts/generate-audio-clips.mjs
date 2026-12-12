import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const ROOT = new URL('..', import.meta.url).pathname
const AUDIO_DIR = join(ROOT, 'public', 'audio')
const MANIFEST_PATH = join(ROOT, 'src', 'data', 'bundledAudio.ts')

const ESPEAK_VOICE = {
  bho: 'hi',
  hin: 'hi',
  ori: 'or',
  ben: 'bn',
  tam: 'ta',
  tel: 'te',
  kan: 'kn',
  mal: 'ml',
  mar: 'mr',
  guj: 'gu',
  eng: 'en',
}

const CORE_SCENARIO_IDS = [
  'helmet-needed',
  'scaffold-loose',
  'live-wire',
  'machine-broken',
  'worker-fell',
  'gloves-shoes',
  'harness-height',
  'dust-mask',
  'heat-water',
  'fever',
  'cut-bleeding',
  'chest-pain-breath',
  'leg-foot-injury',
  'medicine-dose',
  'daily-wage-confirm',
  'pay-overtime-check',
  'advance-request',
  'pay-not-received',
  'ration-card',
]

function normalizeAudioKey(value) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function synthesizeOpus(voice, text, outPath) {
  return new Promise((resolve, reject) => {
    const espeak = spawn('espeak-ng', ['-v', voice, '-s', '142', '--stdout', text], {
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const ffmpeg = spawn(
      'ffmpeg',
      ['-y', '-loglevel', 'error', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', '14k', '-application', 'voip', outPath],
      { stdio: ['pipe', 'ignore', 'pipe'] },
    )
    espeak.stdout.pipe(ffmpeg.stdin)

    let errText = ''
    espeak.stderr.on('data', (chunk) => {
      errText += chunk.toString()
    })
    ffmpeg.stderr.on('data', (chunk) => {
      errText += chunk.toString()
    })

    espeak.on('error', reject)
    ffmpeg.on('error', reject)
    ffmpeg.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg exited with ${code}: ${errText}`))
    })
  })
}

const tempDir = await mkdtemp(join(tmpdir(), 'vanisetu-audio-gen-'))
try {
  const entry = join(tempDir, 'entry.ts')
  const bundle = join(tempDir, 'data.mjs')
  await writeFile(
    entry,
    `
    export { ALL_LANGS, EMERGENCY_PHRASES } from '${join(ROOT, 'src/data/languages.ts')}';
    export { SCENARIO_BY_ID } from '${join(ROOT, 'src/data/scenarios.ts')}';
    `,
    'utf8',
  )
  await build({
    entryPoints: [entry],
    outfile: bundle,
    bundle: true,
    format: 'esm',
    platform: 'neutral',
  })

  const { ALL_LANGS, EMERGENCY_PHRASES, SCENARIO_BY_ID } = await import(pathToFileURL(bundle).href)
  await mkdir(AUDIO_DIR, { recursive: true })

  const items = []
  const manifest = {}

  for (const lang of ALL_LANGS) {
    const text = EMERGENCY_PHRASES[lang]
    const file = `emergency-${lang}.opus`
    items.push({ lang, text, file })
  }

  for (const scenarioId of CORE_SCENARIO_IDS) {
    const scenario = SCENARIO_BY_ID[scenarioId]
    if (!scenario) throw new Error(`Missing scenario: ${scenarioId}`)
    for (const lang of ALL_LANGS) {
      const text = scenario.phrases[lang].text
      const file = `${scenarioId}-${lang}.opus`
      items.push({ lang, text, file })
    }
  }

  const concurrency = 8
  let index = 0
  async function worker() {
    while (index < items.length) {
      const current = items[index]
      index += 1
      const voice = ESPEAK_VOICE[current.lang]
      await synthesizeOpus(voice, current.text, join(AUDIO_DIR, current.file))
      const key = `${current.lang}:${normalizeAudioKey(current.text)}`
      manifest[key] = `/audio/${current.file}`
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()))

  const sortedEntries = Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b))
  const tsSource = `import type { LangCode } from './languages'

/**
 * Offline fallback .opus audio clips for emergency and core worksite phrases.
 * Used only when cloud neural TTS and device/browser system voices are unavailable.
 */
const BUNDLED_AUDIO_CLIPS: Record<string, string> = {
${sortedEntries.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}
}

export function normalizeAudioLookupKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\\p{L}\\p{M}\\p{N}\\s]/gu, ' ')
    .replace(/\\s+/g, ' ')
    .trim()
}

export function findBundledAudioClip(lang: LangCode, text: string): string | null {
  const normalized = normalizeAudioLookupKey(text)
  if (!normalized) return null
  return BUNDLED_AUDIO_CLIPS[\`\${lang}:\${normalized}\`] ?? null
}
`
  await writeFile(MANIFEST_PATH, tsSource, 'utf8')
  console.log(`Generated ${items.length} Opus audio clips in public/audio/ and ${MANIFEST_PATH}`)
} finally {
  await rm(tempDir, { recursive: true, force: true })
}
