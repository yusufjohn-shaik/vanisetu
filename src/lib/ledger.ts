import { LANGUAGES, type LangCode } from '../data/languages'
import { CATEGORY_META, type GuideCategory } from '../data/scenarioTypes'
import type { ChatMessage, FieldEntities } from './chat'

const INDIC_ZERO_CODES = [0x0966, 0x09e6, 0x0b66, 0x0be6, 0x0ce6, 0x0d66, 0x0ae6]

/** Convert Devanagari, Bengali, Odia, Tamil, Kannada, Malayalam, and Gujarati digits to ASCII 0-9. */
export function normalizeDigits(value: string): string {
  return value.replace(/[\u0966-\u096F\u09E6-\u09EF\u0B66-\u0B6F\u0BE6-\u0BEF\u0CE6-\u0CEF\u0D66-\u0D6F\u0AE6-\u0AEF]/g, (ch) => {
    const code = ch.charCodeAt(0)
    for (const zero of INDIC_ZERO_CODES) {
      if (code >= zero && code <= zero + 9) return String(code - zero)
    }
    return ch
  })
}

const SPOKEN_HUNDREDS: Array<[RegExp, number]> = [
  [/(?<![\p{L}\p{M}\p{N}])(?:एक\s*हज[ाा़]?र|ek\s*haza+r)(?![\p{L}\p{M}\p{N}])/giu, 1000],
  [/(?<![\p{L}\p{M}\p{N}])(?:दो\s*हज[ाा़]?र|दू\s*हज[ाा़]?र|do\s*haza+r)(?![\p{L}\p{M}\p{N}])/giu, 2000],
  [/(?<![\p{L}\p{M}\p{N}])(?:तीन\s*हज[ाा़]?र|teen\s*haza+r)(?![\p{L}\p{M}\p{N}])/giu, 3000],
  [/(?<![\p{L}\p{M}\p{N}])(?:पा[ँं]च\s*हज[ाा़]?र|paanch\s*haza+r)(?![\p{L}\p{M}\p{N}])/giu, 5000],
  [/(?<![\p{L}\p{M}\p{N}])(?:सात\s*सौ\s*पचास|saat\s*sau\s*pachaas)(?![\p{L}\p{M}\p{N}])/giu, 750],
  [/(?<![\p{L}\p{M}\p{N}])(?:छह\s*सौ\s*पचास|chhah\s*sau\s*pachaas)(?![\p{L}\p{M}\p{N}])/giu, 650],
  [/(?<![\p{L}\p{M}\p{N}])(?:पा[ँं]च\s*सौ\s*पचास|paanch\s*sau\s*pachaas)(?![\p{L}\p{M}\p{N}])/giu, 550],
  [/(?<![\p{L}\p{M}\p{N}])(?:नौ\s*सौ|nau\s*sau)(?![\p{L}\p{M}\p{N}])/giu, 900],
  [/(?<![\p{L}\p{M}\p{N}])(?:आठ\s*सौ|aath\s*sau)(?![\p{L}\p{M}\p{N}])/giu, 800],
  [/(?<![\p{L}\p{M}\p{N}])(?:सात\s*सौ|saat\s*sau)(?![\p{L}\p{M}\p{N}])/giu, 700],
  [/(?<![\p{L}\p{M}\p{N}])(?:छह\s*सौ|chhah\s*sau)(?![\p{L}\p{M}\p{N}])/giu, 600],
  [/(?<![\p{L}\p{M}\p{N}])(?:पा[ँं]च\s*सौ|paanch\s*sau|पांचशो|পাঁচশো|ஐநூறு|ಐನೂರು|അഞ്ഞൂറ്|पाचशे|પાંચસો)(?![\p{L}\p{M}\p{N}])/giu, 500],
  [/(?<![\p{L}\p{M}\p{N}])(?:चार\s*सौ|chaar\s*sau)(?![\p{L}\p{M}\p{N}])/giu, 400],
  [/(?<![\p{L}\p{M}\p{N}])(?:तीन\s*सौ|teen\s*sau)(?![\p{L}\p{M}\p{N}])/giu, 300],
  [/(?<![\p{L}\p{M}\p{N}])(?:दो\s*सौ|दुई\s*सौ|do\s*sau|দুইশো|இருநூறு|ಇನ್ನೂರು|ഇരുനൂറ്|दोनशे|બસો)(?![\p{L}\p{M}\p{N}])/giu, 200],
  [/(?<![\p{L}\p{M}\p{N}])(?:एक\s*सौ|सौ|ek\s*sau)(?![\p{L}\p{M}\p{N}])/giu, 100],
]

const SPOKEN_UNITS: Array<[RegExp, string]> = [
  [/(?<![\p{L}\p{M}\p{N}])(?:दस|das)(?![\p{L}\p{M}\p{N}])/giu, '10'],
  [/(?<![\p{L}\p{M}\p{N}])(?:पा[ँं]च|paanch|पांच|पाच)(?![\p{L}\p{M}\p{N}])/giu, '5'],
  [/(?<![\p{L}\p{M}\p{N}])(?:चार|chaar)(?![\p{L}\p{M}\p{N}])/giu, '4'],
  [/(?<![\p{L}\p{M}\p{N}])(?:तीन|teen)(?![\p{L}\p{M}\p{N}])/giu, '3'],
  [/(?<![\p{L}\p{M}\p{N}])(?:दो|दू|दुई|ரெண்டு|ಎರಡು|രണ്ട്|दोन|બે)(?![\p{L}\p{M}\p{N}])/giu, '2'],
  [/(?<![\p{L}\p{M}\p{N}])(?:एक|ek)(?![\p{L}\p{M}\p{N}])/giu, '1'],
]

/** Replace common spoken Hindi/Hinglish/Indic number words with ASCII digits for slot matching & ledger extraction. */
export function normalizeSpokenNumbers(value: string): string {
  let out = normalizeDigits(value)
  for (const [pattern, num] of SPOKEN_HUNDREDS) {
    out = out.replace(pattern, String(num))
  }
  for (const [pattern, digit] of SPOKEN_UNITS) {
    out = out.replace(pattern, digit)
  }
  return out.replace(/\s+/g, ' ').trim()
}

export function extractNumericSlots(text: string): string[] {
  const normalized = normalizeSpokenNumbers(text)
  return [...normalized.matchAll(/\b\d{1,6}\b/g)].map((match) => match[0])
}

const DEFAULT_PAY_AMOUNTS: Record<string, number> = {
  'daily-wage-confirm': 500,
  'pay-overtime-check': 500,
  'pay-confirmed': 700,
  'advance-request': 1000,
  'deduction-why': 200,
}

const URGENT_SCENARIOS = new Set(['chest-pain-breath', 'live-wire', 'worker-fell', 'cut-bleeding'])

/** Deterministically extract structured wage, overtime, leave, and safety entities from a turn. */
export function extractFieldEntities(
  text: string,
  scenarioId?: string,
  category?: GuideCategory,
  title?: string,
): FieldEntities | undefined {
  const normalized = normalizeSpokenNumbers(text)
  const out: FieldEntities = {}
  if (category) out.category = category
  if (title) out.topic = title

  const moneyMatch =
    normalized.match(/(?:₹|rs\.?|inr)\s*(\d{2,6})\b/i) ??
    normalized.match(/\b(\d{2,6})\s*(?:रुपये|रुपया|रुपए|पैसे|पैसा|टका|টাকা|ரூபாய்|ರೂಪಾಯಿ|രൂപ|rupees?|rs|inr|dihadi|दिहाड़ी|advance|एडवांस|मजुरी|મજૂરી)(?![\p{L}\p{M}\p{N}])/iu) ??
    normalized.match(/(?:दिहाड़ी|dihadi|wage|salary|advance|एडवांस|कुल|total|पइसा|पैसा|काट[ाे]|cut)\D{0,16}(\d{2,6})\b/i)

  if (moneyMatch) {
    const val = Number(moneyMatch[1])
    if (Number.isFinite(val) && val > 0) out.amountInr = val
  } else if (scenarioId && DEFAULT_PAY_AMOUNTS[scenarioId]) {
    out.amountInr = DEFAULT_PAY_AMOUNTS[scenarioId]
  }

  const otMatch =
    normalized.match(/\b(\d{1,2})\s*(?:घंट[ाे]|घंटे|ghant[ae]|hours?|hrs?|hr|तास|કલાક|மணி|ಗಂಟೆ|മണിക്കൂർ)(?![\p{L}\p{M}\p{N}])/iu) ??
    normalized.match(/(?:overtime|ओवरटाइम|ot)\D{0,12}(\d{1,2})\b/i)
  if (otMatch) {
    const hrs = Number(otMatch[1])
    if (Number.isFinite(hrs) && hrs > 0 && hrs <= 24) out.overtimeHours = hrs
  } else if (scenarioId === 'pay-overtime-check' || scenarioId === 'pay-confirmed') {
    out.overtimeHours = 2
  }

  const leaveMatch = normalized.match(/\b(\d{1,2})\s*(?:दिन|din|days?|दिवस|நாள்|ದಿನ|ദിവസം)(?![\p{L}\p{M}\p{N}])/iu)
  if (leaveMatch && (category === 'pay' || /leave|छुट्टी|chh?utti|रजा|லீவ்|ರಜೆ/i.test(normalized))) {
    const days = Number(leaveMatch[1])
    if (Number.isFinite(days) && days > 0 && days <= 30) out.leaveDays = days
  } else if (scenarioId === 'leave-request') {
    out.leaveDays = 2
  }

  if (
    (scenarioId && URGENT_SCENARIOS.has(scenarioId)) ||
    /तुरंत|turant|emergency|आपातकाल|अस्पताल|hospital|ambulance|blood|खून|रक्त|current|करंट|shock|साँस|सांस|breath/i.test(
      normalized,
    )
  ) {
    out.urgency = 'urgent'
  }

  return Object.keys(out).length ? out : undefined
}

export function mergeEntities(
  aiEntities?: FieldEntities,
  deterministic?: FieldEntities,
): FieldEntities | undefined {
  if (!aiEntities && !deterministic) return undefined
  const merged: FieldEntities = {
    ...deterministic,
    ...aiEntities,
  }
  return Object.keys(merged).length ? merged : undefined
}

export interface ShiftLedgerSummary {
  totalTurns: number
  confirmedCount: number
  confirmedAmountInr: number
  latestPayInr: number | null
  overtimeHours: number
  leaveDays: number
  safetyCount: number
  urgentCount: number
  healthCount: number
  agreedTopics: string[]
}

export function summarizeShiftLedger(messages: ChatMessage[]): ShiftLedgerSummary {
  let confirmedCount = 0
  let confirmedAmountInr = 0
  let latestPayInr: number | null = null
  let overtimeHours = 0
  let leaveDays = 0
  let safetyCount = 0
  let urgentCount = 0
  let healthCount = 0
  const agreedTopics: string[] = []

  for (const item of messages) {
    const ent = item.entities ?? extractFieldEntities(item.sourceText, item.matchedScenarioId, item.category, item.title)
    const cat = ent?.category ?? item.category
    if (cat === 'work') safetyCount += 1
    if (cat === 'health') healthCount += 1
    if (ent?.urgency === 'urgent') urgentCount += 1
    if (ent?.amountInr) latestPayInr = ent.amountInr
    if (ent?.overtimeHours && item.feedback === 'up') overtimeHours += ent.overtimeHours
    if (ent?.leaveDays && item.feedback === 'up') leaveDays += ent.leaveDays

    if (item.feedback === 'up') {
      confirmedCount += 1
      if (ent?.amountInr) confirmedAmountInr = ent.amountInr
      const label = ent?.topic ?? item.title ?? item.sourceText.slice(0, 48)
      if (label && !agreedTopics.includes(label)) agreedTopics.push(label)
    }
  }

  return {
    totalTurns: messages.length,
    confirmedCount,
    confirmedAmountInr,
    latestPayInr,
    overtimeHours,
    leaveDays,
    safetyCount,
    urgentCount,
    healthCount,
    agreedTopics,
  }
}

const SPOKEN_SUMMARY_TEMPLATES: Record<LangCode, (s: ShiftLedgerSummary) => string> = {
  bho: (s) =>
    `आज के शिफ्ट हिसाब: कुल ${s.totalTurns} बात भइल, ${s.confirmedCount} पक्का भइल। ${
      s.confirmedAmountInr || s.latestPayInr ? `पइसा ${s.confirmedAmountInr || s.latestPayInr} रुपया। ` : ''
    }${s.overtimeHours ? `ओवरटाइम ${s.overtimeHours} घंटा। ` : ''}${
      s.safetyCount ? `सुरक्षा के ${s.safetyCount} बात लिखल बा।` : ''
    }`,
  hin: (s) =>
    `आज का शिफ्ट रिकॉर्ड: कुल ${s.totalTurns} बातचीत हुईं, ${s.confirmedCount} पर सहमति बनी। ${
      s.confirmedAmountInr || s.latestPayInr ? `रकम ${s.confirmedAmountInr || s.latestPayInr} रुपये। ` : ''
    }${s.overtimeHours ? `ओवरटाइम ${s.overtimeHours} घंटे। ` : ''}${
      s.safetyCount ? `सुरक्षा से जुड़े ${s.safetyCount} मुद्दे दर्ज हैं।` : ''
    }`,
  ori: (s) =>
    `ଆଜିର ସିଫ୍ଟ ହିସାବ: ମୋଟ ${s.totalTurns} କଥାବାର୍ତ୍ତା, ${s.confirmedCount} ନିଶ୍ଚିତ ହୋଇଛି। ${
      s.confirmedAmountInr || s.latestPayInr ? `ଟଙ୍କା ${s.confirmedAmountInr || s.latestPayInr}। ` : ''
    }${s.safetyCount ? `ସୁରକ୍ଷା ବିଷୟ ${s.safetyCount}ଟି ଲେଖାଅଛି।` : ''}`,
  ben: (s) =>
    `আজকের শিফট হিসাব: মোট ${s.totalTurns}টি কথা হয়েছে, ${s.confirmedCount}টি নিশ্চিত হয়েছে। ${
      s.confirmedAmountInr || s.latestPayInr ? `টাকা ${s.confirmedAmountInr || s.latestPayInr}। ` : ''
    }${s.safetyCount ? `নিরাপত্তার ${s.safetyCount}টি বিষয় লেখা আছে।` : ''}`,
  tam: (s) =>
    `இன்றைய ஷிப்ட் பதிவு: மொத்தம் ${s.totalTurns} உரையாடல், ${s.confirmedCount} உறுதி செய்யப்பட்டது. ${
      s.confirmedAmountInr || s.latestPayInr ? `தொகை ${s.confirmedAmountInr || s.latestPayInr} ரூபாய். ` : ''
    }${s.safetyCount ? `பாதுகாப்பு பதிவுகள் ${s.safetyCount}.` : ''}`,
  kan: (s) =>
    `ಇಂದಿನ ಶಿಫ್ಟ್ ದಾಖಲೆ: ಒಟ್ಟು ${s.totalTurns} ಮಾತುಕತೆ, ${s.confirmedCount} ಖಚಿತವಾಗಿದೆ. ${
      s.confirmedAmountInr || s.latestPayInr ? `ಮೊತ್ತ ${s.confirmedAmountInr || s.latestPayInr} ರೂಪಾಯಿ. ` : ''
    }${s.safetyCount ? `ಸುರಕ್ಷತೆ ದಾಖಲೆಗಳು ${s.safetyCount}.` : ''}`,
  mal: (s) =>
    `ഇന്നത്തെ ഷിഫ്റ്റ് രേഖ: ആകെ ${s.totalTurns} സംഭാഷണം, ${s.confirmedCount} ഉറപ്പാക്കി. ${
      s.confirmedAmountInr || s.latestPayInr ? `തുക ${s.confirmedAmountInr || s.latestPayInr} രൂപ. ` : ''
    }${s.safetyCount ? `സുരക്ഷാ കുറിപ്പുകൾ ${s.safetyCount}.` : ''}`,
  mar: (s) =>
    `आजची शिफ्ट नोंद: एकूण ${s.totalTurns} संभाषणे, ${s.confirmedCount} निश्चित झाली. ${
      s.confirmedAmountInr || s.latestPayInr ? `रक्कम ${s.confirmedAmountInr || s.latestPayInr} रुपये. ` : ''
    }${s.safetyCount ? `सुरक्षा नोंदी ${s.safetyCount}.` : ''}`,
  guj: (s) =>
    `આજનો શિફ્ટ હિસાબ: કુલ ${s.totalTurns} વાતચીત, ${s.confirmedCount} પાકી થઈ. ${
      s.confirmedAmountInr || s.latestPayInr ? `રકમ ${s.confirmedAmountInr || s.latestPayInr} રૂપિયા. ` : ''
    }${s.safetyCount ? `સુરક્ષા નોંધ ${s.safetyCount}.` : ''}`,
  tel: (s) =>
    `ఈ రోజు షిఫ్ట్ లెక్క: మొత్తం ${s.totalTurns} సంభాషణలు, ${s.confirmedCount} ఖాయమయ్యాయి. ${
      s.confirmedAmountInr || s.latestPayInr ? `డబ్బు ${s.confirmedAmountInr || s.latestPayInr} రూపాయలు. ` : ''
    }${s.overtimeHours ? `ఓవర్‌టైమ్ ${s.overtimeHours} గంటలు. ` : ''}${
      s.safetyCount ? `భద్రతకు సంబంధించిన ${s.safetyCount} విషయాలు నమోదయ్యాయి.` : ''
    }`,
  eng: (s) =>
    `Today's shift record: ${s.totalTurns} turns, ${s.confirmedCount} confirmed. ${
      s.confirmedAmountInr || s.latestPayInr ? `Amount ${s.confirmedAmountInr || s.latestPayInr} rupees. ` : ''
    }${s.overtimeHours ? `Overtime ${s.overtimeHours} hours. ` : ''}${
      s.safetyCount ? `${s.safetyCount} safety issues logged.` : ''
    }`,
}

export function buildNativeSpokenSummary(messages: ChatMessage[], lang: LangCode): string {
  const summary = summarizeShiftLedger(messages)
  return SPOKEN_SUMMARY_TEMPLATES[lang](summary).trim()
}

export function buildShiftReceiptText(messages: ChatMessage[]): string {
  const date = new Date().toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' })
  const summary = summarizeShiftLedger(messages)
  const lines: string[] = [
    `VaniSetu — Shift Safety & Pay Log (${date})`,
    `Turns: ${summary.totalTurns} | Confirmed agreements: ${summary.confirmedCount}`,
  ]
  if (summary.confirmedAmountInr || summary.latestPayInr) {
    lines.push(
      `Pay amount noted: ₹${summary.confirmedAmountInr || summary.latestPayInr}${
        summary.confirmedAmountInr ? ' [CONFIRMED]' : ' [PENDING]'
      }`,
    )
  }
  if (summary.overtimeHours) lines.push(`Confirmed overtime: ${summary.overtimeHours}h`)
  if (summary.safetyCount) lines.push(`Safety items: ${summary.safetyCount} (${summary.urgentCount} urgent)`)
  lines.push('------------------------------------------------------------')

  for (const item of messages) {
    const src = LANGUAGES[item.sourceLang]
    const dst = LANGUAGES[item.targetLang]
    const category = item.category ? CATEGORY_META[item.category].label : 'General'
    const agreed = item.feedback === 'up' ? ' [AGREED]' : ''
    const time = new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    lines.push(`[${time}] (${category})${agreed} ${src.name} -> ${dst.name}`)
    lines.push(`  Said: ${item.sourceText}`)
    lines.push(`  Translated: ${item.translatedText}`)
    if (item.detectedTerms?.length) {
      lines.push(`  Field terms: ${item.detectedTerms.join(', ')}`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

export function buildWhatsAppShareUrl(messages: ChatMessage[]): string {
  const text = buildShiftReceiptText(messages).slice(0, 1800)
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}
