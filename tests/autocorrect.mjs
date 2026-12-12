import { mkdtemp, rm } from 'node:fs/promises'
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

const rootDir = fileURLToPath(new URL('..', import.meta.url))
const workDir = await mkdtemp(join(tmpdir(), 'vanisetu-autocorrect-'))
const outFile = join(workDir, 'autocorrect.mjs')

await build({
  entryPoints: [join(rootDir, 'src/lib/autocorrect.ts')],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  outfile: outFile,
})

const { autocorrectTranscript } = await import(pathToFileURL(outFile).href)

try {
  console.log('\n== Hybrid two-stage autocorrect ==')

  const r1 = autocorrectTranscript('Send today dihari 750 and 2 hours over time in u p i')
  check(
    'Stage 1 fixes spacing & phonetic site terms while preserving numbers',
    r1.changed && r1.text === 'Send today dihadi 750 and 2 hours overtime in UPI',
    r1.text,
  )

  const r2 = autocorrectTranscript('Need safeti helmat and scafold check, please!')
  check(
    'Stage 1 preserves Titlecase/punctuation across safety misspellings',
    r2.changed && r2.text === 'Need safety helmet and scaffold check, please!',
    r2.text,
  )

  const r3 = autocorrectTranscript('Hlemets? Call the supervisr and Check the harnass!')
  check(
    'Stage 2 guarded fuzzy fixes adjacent transpositions & missing letters',
    r3.changed && r3.text.includes('supervisor') && r3.text.includes('harness'),
    r3.text,
  )

  const r4 = autocorrectTranscript('Need paracitamol at haspital with ambulanec')
  check(
    'Stage 2 fixes 8+ char distance-2 medical typos safely',
    r4.changed &&
      r4.text === 'Need paracetamol at hospital with ambulance',
    r4.text,
  )

  const r5 = autocorrectTranscript('seene mein dard aur saans mein dikkat')
  check(
    'Hinglish medical complaint is untouched by autocorrect',
    !r5.changed && r5.text === 'seene mein dard aur saans mein dikkat',
    r5.text,
  )

  const r6 = autocorrectTranscript('मेरे भाई को ₹750 ओवरटाइम और helmet चाहिए, worked hard today')
  check(
    'Indic Unicode, currency slots, and valid English neighbors remain untouched',
    !r6.changed && r6.text === 'मेरे भाई को ₹750 ओवरटाइम और helmet चाहिए, worked hard today',
    r6.text,
  )

  const r7 = autocorrectTranscript('talk to broker about fever before leaving house')
  check(
    'Safe word allowlist blocks false-positive edits on common English words',
    !r7.changed && r7.text === 'talk to broker about fever before leaving house',
    r7.text,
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
