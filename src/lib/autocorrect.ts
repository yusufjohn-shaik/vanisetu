/**
 * Hybrid two-stage transcript autocorrection for VaniSetu:
 *
 *   Stage 1 — Exact phonetic, spacing, and Bharat ASR rules
 *             (e.g. "over time" -> "overtime", "u p i" -> "UPI", "helmat" -> "helmet").
 *   Stage 2 — Guarded Damerau-Levenshtein fuzzy correction against curated
 *             site, safety, pay, and medical vocabulary.
 *
 * Non-Latin scripts (Devanagari, Telugu, Tamil, Bengali, etc.), numbers,
 * currency values, short tokens (< 5 chars), and common everyday English/Hinglish
 * words are never mutated so slots and regional grammar stay intact.
 */

export interface TranscriptCorrection {
  from: string
  to: string
  stage: 'rule' | 'fuzzy'
}

export interface AutocorrectResult {
  text: string
  rawText: string
  changed: boolean
  corrections: TranscriptCorrection[]
}

const PHRASE_RULES: Array<[RegExp, string]> = [
  [/\bu\s*\.?\s*p\s*\.?\s*i\b/gi, 'UPI'],
  [/\bover\s+time\b/gi, 'overtime'],
  [/\bhard\s+hat\b/gi, 'helmet'],
  [/\bpay\s+slip\b/gi, 'payslip'],
  [/\bpara\s+cetamol\b/gi, 'paracetamol'],
]

const EXACT_MISSPELLINGS: Record<string, string> = {
  // PPE & construction safety
  helmat: 'helmet',
  helmatt: 'helmet',
  helment: 'helmet',
  helmit: 'helmet',
  saftey: 'safety',
  safty: 'safety',
  safeti: 'safety',
  glovs: 'gloves',
  gluvs: 'gloves',
  gloveses: 'gloves',
  harnes: 'harness',
  harnass: 'harness',
  harnees: 'harness',
  scafold: 'scaffold',
  scafflod: 'scaffold',
  scafolding: 'scaffolding',
  scaffoling: 'scaffolding',
  electrik: 'electric',
  electrc: 'electric',
  mashine: 'machine',
  machin: 'machine',
  brocken: 'broken',
  supervisr: 'supervisor',
  suprvisor: 'supervisor',
  contractr: 'contractor',

  // Pay, attendance & Bharat site terms
  dihari: 'dihadi',
  dihadii: 'dihadi',
  ovartime: 'overtime',
  overtim: 'overtime',
  overtym: 'overtime',
  salery: 'salary',
  sallary: 'salary',
  salari: 'salary',
  acount: 'account',
  accout: 'account',
  acccount: 'account',
  paymnt: 'payment',
  paymant: 'payment',
  advanc: 'advance',
  advanse: 'advance',
  deducton: 'deduction',
  thekadar: 'thekedar',
  thekedarr: 'thekedar',
  thkedar: 'thekedar',
  masdoor: 'mazdoor',
  majdoor: 'mazdoor',
  mazdur: 'mazdoor',
  mistery: 'mistri',
  paisea: 'paisa',
  upai: 'UPI',

  // Medical & emergency
  bukar: 'bukhar',
  bhukar: 'bukhar',
  hospetal: 'hospital',
  haspital: 'hospital',
  hospitl: 'hospital',
  haspatal: 'haspataal',
  ambulans: 'ambulance',
  ambulence: 'ambulance',
  ambulanc: 'ambulance',
  paracetmol: 'paracetamol',
  paracetamal: 'paracetamol',
  paracitamol: 'paracetamol',
  medicin: 'medicine',
  medicen: 'medicine',
  medcine: 'medicine',
  docter: 'doctor',
  doktor: 'doctor',
  emergancy: 'emergency',
  emargency: 'emergency',
  accidant: 'accident',
  acident: 'accident',
  bleading: 'bleeding',
  bleding: 'bleeding',
  bandag: 'bandage',
  bandge: 'bandage',
  fractur: 'fracture',
  frakture: 'fracture',
  painkiler: 'painkiller',
  stich: 'stitch',
  stiches: 'stitches',
  dawaiya: 'dawai',
  vomitng: 'vomiting',
  diziness: 'dizziness',
}

const DOMAIN_VOCAB = [
  'helmet',
  'safety',
  'gloves',
  'harness',
  'scaffold',
  'scaffolding',
  'electric',
  'electricity',
  'machine',
  'broken',
  'supervisor',
  'contractor',
  'dihadi',
  'thekedar',
  'mazdoor',
  'mistri',
  'overtime',
  'salary',
  'account',
  'payment',
  'advance',
  'deduction',
  'payslip',
  'paisa',
  'ration',
  'bukhar',
  'haspataal',
  'hospital',
  'ambulance',
  'paracetamol',
  'medicine',
  'doctor',
  'emergency',
  'accident',
  'bleeding',
  'bandage',
  'fracture',
  'painkiller',
  'dawai',
  'vomiting',
  'dizziness',
  'diarrhea',
  'drinking',
  'toilet',
  'worker',
  'transfer',
] as const

const DOMAIN_SET = new Set<string>(DOMAIN_VOCAB)

/**
 * Valid English/Hinglish words that must NOT be fuzzy-rewritten even if within
 * edit distance 1 of a domain word (e.g. "worked" vs "worker", "broker" vs "broken").
 */
const SAFE_WORD_ALLOWLIST = new Set<string>([
  'about',
  'above',
  'advice',
  'after',
  'again',
  'alive',
  'alone',
  'along',
  'already',
  'always',
  'amount',
  'ankle',
  'another',
  'anything',
  'around',
  'asked',
  'asking',
  'back',
  'behind',
  'below',
  'better',
  'black',
  'bleed',
  'blood',
  'board',
  'boots',
  'bottle',
  'break',
  'breakfast',
  'breath',
  'breathing',
  'bring',
  'broke',
  'broker',
  'brother',
  'bucket',
  'build',
  'building',
  'bukhaar',
  'cable',
  'cables',
  'called',
  'calling',
  'cannot',
  'card',
  'carry',
  'cause',
  'center',
  'change',
  'charged',
  'check',
  'chest',
  'chhati',
  'chhutti',
  'chutti',
  'clean',
  'clear',
  'close',
  'closed',
  'clothes',
  'come',
  'coming',
  'company',
  'confirm',
  'confirmed',
  'contract',
  'could',
  'cough',
  'coughing',
  'count',
  'cover',
  'crane',
  'cream',
  'current',
  'daily',
  'danger',
  'dangerous',
  'deduct',
  'deducted',
  'delay',
  'device',
  'did',
  'dikkat',
  'dinner',
  'dizzy',
  'does',
  'doing',
  'dollars',
  'double',
  'down',
  'drink',
  'drive',
  'driver',
  'dropped',
  'during',
  'early',
  'elbow',
  'empty',
  'enough',
  'enter',
  'evening',
  'every',
  'extra',
  'falling',
  'family',
  'faster',
  'fault',
  'feeling',
  'fever',
  'field',
  'finger',
  'finished',
  'first',
  'floor',
  'floors',
  'focused',
  'forced',
  'forget',
  'found',
  'fourth',
  'friday',
  'friend',
  'front',
  'getting',
  'ghanta',
  'ghante',
  'given',
  'giving',
  'glass',
  'glove',
  'going',
  'goggles',
  'ground',
  'guard',
  'guide',
  'hammer',
  'hands',
  'happen',
  'happened',
  'happy',
  'hazri',
  'headed',
  'health',
  'heard',
  'heavy',
  'hello',
  'helped',
  'helping',
  'hindi',
  'holding',
  'holiday',
  'holidays',
  'hours',
  'house',
  'hundred',
  'hurry',
  'hurting',
  'immediately',
  'injured',
  'injury',
  'inside',
  'issue',
  'jacket',
  'joining',
  'kidney',
  'kitchen',
  'knife',
  'knives',
  'known',
  'labour',
  'ladder',
  'large',
  'later',
  'laugh',
  'leaving',
  'light',
  'lights',
  'listen',
  'little',
  'living',
  'locked',
  'loose',
  'lunch',
  'machines',
  'making',
  'manager',
  'march',
  'market',
  'masks',
  'mason',
  'matter',
  'maybe',
  'meals',
  'means',
  'medical',
  'meter',
  'might',
  'minus',
  'minute',
  'minutes',
  'missing',
  'mobile',
  'monday',
  'money',
  'month',
  'months',
  'morning',
  'mostly',
  'mouth',
  'moving',
  'muscle',
  'needed',
  'needing',
  'needs',
  'never',
  'night',
  'noise',
  'noisy',
  'normal',
  'nothing',
  'notice',
  'number',
  'nurse',
  'office',
  'other',
  'outside',
  'owner',
  'packet',
  'painful',
  'paise',
  'paper',
  'papers',
  'patra',
  'patta',
  'payer',
  'paying',
  'payroll',
  'people',
  'pending',
  'person',
  'phone',
  'piece',
  'pills',
  'place',
  'plank',
  'planks',
  'please',
  'plumbing',
  'pocket',
  'point',
  'police',
  'power',
  'pressure',
  'problem',
  'quick',
  'quite',
  'raised',
  'ready',
  'really',
  'reason',
  'receipt',
  'receive',
  'received',
  'remaining',
  'repair',
  'report',
  'required',
  'right',
  'rough',
  'round',
  'rupay',
  'rupaya',
  'rupaye',
  'rupee',
  'rupees',
  'saans',
  'safer',
  'safely',
  'saturday',
  'saying',
  'scale',
  'second',
  'seena',
  'seene',
  'sending',
  'sense',
  'serious',
  'settled',
  'seven',
  'sharp',
  'shift',
  'shifts',
  'shirt',
  'shock',
  'shoes',
  'short',
  'should',
  'shoulder',
  'shown',
  'since',
  'single',
  'sitting',
  'sixty',
  'sleep',
  'slipped',
  'small',
  'smoke',
  'something',
  'sorry',
  'sound',
  'speak',
  'speaking',
  'stand',
  'standing',
  'start',
  'started',
  'station',
  'staying',
  'steel',
  'still',
  'stomach',
  'stone',
  'stopped',
  'store',
  'strap',
  'street',
  'strong',
  'stuck',
  'sunday',
  'supply',
  'support',
  'swelling',
  'switch',
  'switched',
  'table',
  'tablet',
  'tablets',
  'taking',
  'telling',
  'thank',
  'thanks',
  'their',
  'there',
  'these',
  'thick',
  'thing',
  'things',
  'think',
  'third',
  'those',
  'three',
  'throat',
  'thursday',
  'tight',
  'tired',
  'today',
  'together',
  'tomorrow',
  'tools',
  'total',
  'touch',
  'tough',
  'towel',
  'tower',
  'train',
  'truck',
  'trying',
  'tuesday',
  'twice',
  'under',
  'until',
  'urgent',
  'using',
  'value',
  'vests',
  'voice',
  'wages',
  'waiting',
  'walking',
  'wants',
  'water',
  'wednesday',
  'weeks',
  'weight',
  'welcome',
  'where',
  'which',
  'while',
  'white',
  'whole',
  'without',
  'worked',
  'workers',
  'working',
  'works',
  'worry',
  'worse',
  'would',
  'wound',
  'wrist',
  'wrong',
  'yesterday',
  'young',
])

const TOKEN_BOUNDARY_RE = /^([^a-zA-Z]*)([a-zA-Z]+)([^a-zA-Z]*)$/

function preserveCase(source: string, replacement: string): string {
  if (replacement === 'UPI') return 'UPI'
  if (source.toUpperCase() === source && source.length > 1) {
    return replacement.toUpperCase()
  }
  const first = source[0]
  if (first && first === first.toUpperCase() && first !== first.toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1)
  }
  return replacement
}

/** Optimal String Alignment (restricted Damerau-Levenshtein) distance. */
function damerauLevenshtein(a: string, b: string): number {
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = 0; i <= m; i += 1) dp[i][0] = i
  for (let j = 0; j <= n; j += 1) dp[0][j] = j

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let best = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, dp[i - 2][j - 2] + 1)
      }
      dp[i][j] = best
    }
  }
  return dp[m][n]
}

function findFuzzyMatch(lowerToken: string): string | null {
  if (lowerToken.length < 5) return null
  if (DOMAIN_SET.has(lowerToken) || SAFE_WORD_ALLOWLIST.has(lowerToken)) return null

  const maxDist = lowerToken.length >= 8 ? 2 : 1
  let bestWord: string | null = null
  let bestDist = maxDist + 1
  let tied = false

  for (const candidate of DOMAIN_VOCAB) {
    if (candidate[0] !== lowerToken[0]) continue
    if (Math.abs(candidate.length - lowerToken.length) > maxDist) continue
    const dist = damerauLevenshtein(lowerToken, candidate)
    if (dist <= maxDist) {
      if (dist < bestDist) {
        bestDist = dist
        bestWord = candidate
        tied = false
      } else if (dist === bestDist && candidate !== bestWord) {
        tied = true
      }
    }
  }

  return tied ? null : bestWord
}

/**
 * Run VaniSetu's two-stage hybrid autocorrection on spoken or typed input:
 * 1) Exact multi-word spacing/phonetic rules + exact misspelling lookup
 * 2) Guarded fuzzy matching against VaniSetu domain vocabulary
 */
export function autocorrectTranscript(rawText: string): AutocorrectResult {
  const trimmed = rawText.trim()
  if (!trimmed) {
    return { text: '', rawText, changed: false, corrections: [] }
  }

  const corrections: TranscriptCorrection[] = []
  let stage1 = trimmed

  // Stage 1a: Multi-word phonetic / spacing cleanup
  for (const [pattern, replacement] of PHRASE_RULES) {
    stage1 = stage1.replace(pattern, (matched) => {
      if (matched !== replacement) {
        corrections.push({ from: matched, to: replacement, stage: 'rule' })
      }
      return replacement
    })
  }

  // Stage 1b + Stage 2: Token-level exact misspelling map then guarded fuzzy match
  const parts = stage1.split(/(\s+)/)
  const outParts = parts.map((segment) => {
    if (!segment || /^\s+$/.test(segment)) return segment
    const match = TOKEN_BOUNDARY_RE.exec(segment)
    if (!match) return segment

    const [, prefix, core, suffix] = match
    const lower = core.toLowerCase()

    const exact = EXACT_MISSPELLINGS[lower]
    if (exact) {
      const cased = preserveCase(core, exact)
      if (cased !== core) {
        corrections.push({ from: core, to: cased, stage: 'rule' })
      }
      return `${prefix}${cased}${suffix}`
    }

    const fuzzy = findFuzzyMatch(lower)
    if (fuzzy) {
      const cased = preserveCase(core, fuzzy)
      if (cased !== core) {
        corrections.push({ from: core, to: cased, stage: 'fuzzy' })
      }
      return `${prefix}${cased}${suffix}`
    }

    return segment
  })

  const text = outParts.join('').replace(/\s+/g, ' ').trim()
  return {
    text,
    rawText,
    changed: text !== trimmed,
    corrections,
  }
}
