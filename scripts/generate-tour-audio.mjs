import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const ROOT = new URL('..', import.meta.url).pathname
const AUDIO_DIR = join(ROOT, 'public', 'audio')
const EDGE_SITE_PACKAGES = '/home/john/.local/lib/python3.14/site-packages'

const EDGE_NEURAL_VOICE = {
  bho: 'hi-IN-SwaraNeural',
  hin: 'hi-IN-SwaraNeural',
  ori: 'bn-IN-TanishaaNeural',
  ben: 'bn-IN-TanishaaNeural',
  tam: 'ta-IN-PallaviNeural',
  tel: 'te-IN-ShrutiNeural',
  kan: 'kn-IN-SapnaNeural',
  mal: 'ml-IN-SobhanaNeural',
  mar: 'mr-IN-AarohiNeural',
  guj: 'gu-IN-DhwaniNeural',
  eng: 'en-IN-NeerjaExpressiveNeural',
}

// Edge TTS has no native or-IN voice yet; render Odia phonetically through bn-IN-TanishaaNeural
// (which shares Odia's rounded vowel phonology) so it avoids robotic espeak synthesis.
const PHONETIC_TEXT_OVERRIDE = {
  ori: {
    1: 'কমলা রঙ্গর বাটন চাপি ধরি কুহন্তু। কথা সরিলে ছাড়ি দিঅন্তু।',
    2: 'সবুজ বাটন অন্য লোকঙ্ক পালি পাইঁ অটে।',
    3: 'বড় অক্ষর এঠারে দেখাযাএ।',
    4: 'তলে ছোট ছবি আছি। গাইড দেখিবাকু ট্যাপ করন্তু।',
  },
}

function runProcess(cmd, args, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], env })
    let errText = ''
    child.stderr.on('data', (chunk) => {
      errText += chunk.toString()
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${cmd} exited with ${code}: ${errText}`))
    })
  })
}

async function synthesizeEdgeNeuralOpus(voice, text, tmpMp3Path, outOpusPath) {
  const existingPyPath = process.env.PYTHONPATH
  const pythonPath = existingPyPath ? `${EDGE_SITE_PACKAGES}:${existingPyPath}` : EDGE_SITE_PACKAGES
  await runProcess(
    'python3',
    ['-m', 'edge_tts', '--voice', voice, '--rate=-4%', '--text', text, '--write-media', tmpMp3Path],
    { ...process.env, PYTHONPATH: pythonPath },
  )
  await runProcess('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    tmpMp3Path,
    '-c:a',
    'libopus',
    '-b:a',
    '32k',
    '-application',
    'audio',
    outOpusPath,
  ])
}

const tempDir = await mkdtemp(join(tmpdir(), 'vanisetu-tour-audio-'))
try {
  const entry = join(tempDir, 'entry.ts')
  const bundle = join(tempDir, 'tour-data.mjs')
  await writeFile(
    entry,
    `
    export { TOUR_LINES, TOUR_STEP_ORDER } from '${join(ROOT, 'src/data/tourLines.ts')}';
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

  const { TOUR_LINES, TOUR_STEP_ORDER } = await import(pathToFileURL(bundle).href)
  await mkdir(AUDIO_DIR, { recursive: true })

  const items = []
  for (const [lang, voice] of Object.entries(EDGE_NEURAL_VOICE)) {
    for (const step of TOUR_STEP_ORDER) {
      items.push({
        lang,
        step,
        voice,
        text: PHONETIC_TEXT_OVERRIDE[lang]?.[step] ?? TOUR_LINES[lang][step],
        file: `tour-step-${step}-${lang}.opus`,
      })
    }
  }

  let index = 0
  const concurrency = 4
  async function worker() {
    while (index < items.length) {
      const item = items[index]
      index += 1
      const tmpMp3 = join(tempDir, `${item.lang}-${item.step}.mp3`)
      const outOpus = join(AUDIO_DIR, item.file)
      await synthesizeEdgeNeuralOpus(item.voice, item.text, tmpMp3, outOpus)
      console.log(`Generated ${item.file} (${item.voice})`)
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()))
  console.log(`Done: ${items.length} neural tour clips generated.`)
} finally {
  await rm(tempDir, { recursive: true, force: true })
}
