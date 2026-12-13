import { existsSync } from 'node:fs'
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

const store = new Map()
const mockLocalStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
  clear: () => store.clear(),
}

let onlineState = true
globalThis.window = {
  setTimeout: globalThis.setTimeout.bind(globalThis),
  clearTimeout: globalThis.clearTimeout.bind(globalThis),
}
Object.defineProperty(globalThis, 'localStorage', { value: mockLocalStorage, configurable: true })
Object.defineProperty(globalThis, 'navigator', {
  value: {
    get onLine() {
      return onlineState
    },
  },
  configurable: true,
})

const tempDir = await mkdtemp(join(tmpdir(), 'vanisetu-offline-test-'))
const entryFile = join(tempDir, 'entry.ts')
const outFile = join(tempDir, 'bundle.mjs')
// `URL.pathname` keeps a leading slash on Windows and leaves backslashes in
// the import specifier, which esbuild reads as escapes. Use the real path and
// emit forward slashes so the generated entry resolves on every platform.
const rootDir = fileURLToPath(new URL('..', import.meta.url))
const importSpecifier = (relativePath) => join(rootDir, relativePath).replaceAll('\\', '/')

await writeFile(
  entryFile,
  `
  export { translate } from '${importSpecifier('src/lib/translate.ts')}';
  export {
    loadCachedTranslation,
    saveCachedTranslation,
    clearTranslationCache,
    loadSavedPhrases,
    saveSavedPhrases,
    loadSavedPhraseAsTranslation,
    sortSavedPhrases,
  } from '${importSpecifier('src/lib/storage.ts')}';
  export { transcribeWithWispr, WisprApiError } from '${importSpecifier('src/lib/wispr.ts')}';
  export { findBundledAudioClip } from '${importSpecifier('src/data/bundledAudio.ts')}';
  export { EMERGENCY_PHRASES } from '${importSpecifier('src/data/languages.ts')}';
  `,
  'utf8',
)

await build({
  entryPoints: [entryFile],
  outfile: outFile,
  bundle: true,
  format: 'esm',
  platform: 'browser',
  define: {
    'import.meta.env': JSON.stringify({}),
  },
})

const mod = await import(pathToFileURL(outFile).href)
const originalFetch = globalThis.fetch

try {
  console.log('\n== Offline fast-path & AI translation cache ==')
  mockLocalStorage.clear()
  onlineState = true

  let fetchCount = 0
  globalThis.fetch = async () => {
    fetchCount += 1
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                translation: 'பைப் லைன் கசிவை உடனே சரி செய்யுங்கள்.',
                phonetic: 'Pipe line kasivai udane sari seiyungal.',
                entities: { category: 'work', topic: 'Pipe leak repair', urgency: 'urgent' },
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }

  const config = {
    apiKey: 'sk-test-key',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    speechKey: '',
    wisprKey: 'wsk-test-key',
  }

  const first = await mod.translate('यहाँ पाइप लाइन से पानी बह रहा है', 'bho', 'tam', config, false, [])
  check(
    'online translate calls AI once and returns translation',
    fetchCount === 1 && first.engine === 'ai' && first.translatedText.includes('பைப் லைன்') && !first.fromCache,
    JSON.stringify({ fetchCount, first }),
  )

  const repeatOnline = await mod.translate('  यहाँ   पाइप लाइन से पानी बह रहा है  ', 'bho', 'tam', config, false, [])
  check(
    'repeat standalone phrase hits local cache online without API call',
    fetchCount === 1 && repeatOnline.fromCache === true && repeatOnline.translatedText === first.translatedText,
    JSON.stringify({ fetchCount, repeatOnline }),
  )

  onlineState = false
  const cachedOffline = await mod.translate('यहाँ पाइप लाइन से पानी बह रहा है', 'bho', 'tam', config, false, [])
  check(
    'offline mode returns cached AI translation with zero fetch calls',
    fetchCount === 1 && cachedOffline.fromCache === true && cachedOffline.translatedText === first.translatedText,
    JSON.stringify({ fetchCount, cachedOffline }),
  )

  const unseenOffline = await mod.translate('मुझे सेफ्टी हेलमेट चाहिए', 'bho', 'tam', config, false, [])
  check(
    'offline mode skips AI fetch on unseen phrase and runs offline matcher cleanly',
    fetchCount === 1 && unseenOffline.engine === 'offline' && !unseenOffline.apiError && unseenOffline.matchedScenarioId,
    JSON.stringify({ fetchCount, unseenOffline }),
  )

  let wisprErr = null
  try {
    await mod.transcribeWithWispr(new Blob(['RIFFdata'], { type: 'audio/wav' }), 'bho', 'wsk-test-key', false, false)
  } catch (err) {
    wisprErr = err
  }
  check(
    'transcribeWithWispr fails fast offline with zero fetch calls',
    fetchCount === 1 && wisprErr instanceof mod.WisprApiError && /offline/i.test(wisprErr.message),
    String(wisprErr),
  )

  // Verify AI translation missing ₹ amount (entityWarning) is NOT cached
  onlineState = true
  globalThis.fetch = async () => {
    fetchCount += 1
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                translation: 'இன்றைய சம்பளம் கொடுங்கள்.',
                phonetic: 'Indraiya sambalam kodungal.',
                entities: { category: 'pay' },
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }
  const defective = await mod.translate('मुझे 850 रुपये चाहिए', 'bho', 'tam', config, false, [])
  const shouldNotBeCached = mod.loadCachedTranslation('bho', 'tam', 'मुझे 850 रुपये चाहिए')
  check(
    'AI translation with entityWarning is never cached',
    Boolean(defective.entityWarning) && shouldNotBeCached === null,
    JSON.stringify({ entityWarning: defective.entityWarning, shouldNotBeCached }),
  )

  // Verify bounded LRU eviction at 200 entries
  mod.clearTranslationCache()
  for (let i = 0; i < 205; i += 1) {
    mod.saveCachedTranslation('bho', 'tam', `वाक्य संख्या ${i}`, {
      sourceText: `वाक्य संख्या ${i}`,
      translatedText: `வாக்கியம் ${i}`,
      phonetic: `vaakkiyam ${i}`,
      sourceLang: 'bho',
      targetLang: 'tam',
      confidence: 0.96,
      engine: 'ai',
    })
  }
  const rawCache = JSON.parse(mockLocalStorage.getItem('vanisetu.translation_cache.v1') ?? '{}')
  check(
    'translation cache evicts oldest entries past 200 limit',
    Object.keys(rawCache).length === 200 &&
      mod.loadCachedTranslation('bho', 'tam', 'वाक्य संख्या 0') === null &&
      mod.loadCachedTranslation('bho', 'tam', 'वाक्य संख्या 204') !== null,
    `size=${Object.keys(rawCache).length}`,
  )

  mod.saveSavedPhrases([
    {
      id: 'saved-1',
      kind: 'custom',
      sourceLang: 'bho',
      targetLang: 'tam',
      sourceText: 'गेट नंबर 3 का चाबी सुपरवाइज़र के पास बा',
      translatedText: 'கேட் எண் 3 சாவி மேற்பார்வையாளரிடம் உள்ளது.',
      phonetic: 'Gate en 3 saavi merparvaiyalaridam ullathu.',
      favorite: false,
      createdAt: 200,
    },
    {
      id: 'saved-2',
      kind: 'custom',
      sourceLang: 'hin',
      targetLang: 'tel',
      sourceText: 'मेरा कमरा नंबर 14 है',
      translatedText: 'నా గది నంబర్ 14.',
      phonetic: 'Naa gadi number 14.',
      favorite: true,
      createdAt: 100,
    },
  ])
  const sortedSaved = mod.loadSavedPhrases()
  check(
    'saved phrases persist and sort favorites first',
    sortedSaved.length === 2 && sortedSaved[0].id === 'saved-2' && sortedSaved[1].id === 'saved-1',
    JSON.stringify(sortedSaved.map((s) => s.id)),
  )
  mod.clearTranslationCache()
  onlineState = false
  const fetchBeforeSavedOffline = fetchCount
  const savedOffline = await mod.translate(
    'गेट नंबर 3 का चाबी सुपरवाइज़र के पास बा',
    'bho',
    'tam',
    { apiKey: 'sk-test-fake', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', speechKey: '', wisprKey: '' },
    false,
    [],
  )
  check(
    'explicitly saved custom phrase resolves offline even after LRU cache cleared',
    fetchCount === fetchBeforeSavedOffline &&
      savedOffline.fromCache === true &&
      savedOffline.translatedText === 'கேட் எண் 3 சாவி மேற்பார்வையாளரிடம் உள்ளது.',
    JSON.stringify(savedOffline),
  )

  const emergencyTamClip = mod.findBundledAudioClip('tam', mod.EMERGENCY_PHRASES.tam)
  const helmetHinClip = mod.findBundledAudioClip('hin', 'मुझे एक सेफ्टी हेलमेट चाहिए। मेरा वाला टूट गया है।')
  check(
    'bundled Opus clips exist for emergency and core phrases',
    Boolean(emergencyTamClip) &&
      Boolean(helmetHinClip) &&
      existsSync(join(rootDir, 'public', emergencyTamClip.replace(/^\//, ''))) &&
      existsSync(join(rootDir, 'public', helmetHinClip.replace(/^\//, ''))),
    JSON.stringify({ emergencyTamClip, helmetHinClip }),
  )
} finally {
  globalThis.fetch = originalFetch
  await rm(tempDir, { recursive: true, force: true })
}

console.log(`\n${passes.length} passed, ${failures.length} failed`)
if (failures.length) {
  console.log('\nFailures:')
  for (const failure of failures) console.log(` - ${failure}`)
  process.exit(1)
}
