import { ALL_LANGS, LANGUAGES, type LangCode } from '../data/languages'
import { NO_MATCH } from '../data/fallback'
import { SCENARIOS, SCENARIO_BY_ID } from '../data/scenarios'
import type { GuideCategory, GuideIcon } from '../data/scenarioTypes'
import type { FieldEntities } from './chat'
import { extractFieldEntities, extractNumericSlots, mergeEntities, normalizeSpokenNumbers } from './ledger'
import { isDeviceOffline, isNativeApp } from './platform'
import { loadCachedTranslation, loadSavedPhraseAsTranslation, saveCachedTranslation } from './storage'

export interface ApiSettings {
  apiKey: string
  baseUrl: string
  model: string
  speechKey: string
  wisprKey: string
}

export interface ConversationTurn {
  role: 'labour' | 'local'
  sourceText: string
  translatedText: string
}

export interface TranslationResult {
  sourceText: string
  translatedText: string
  phonetic: string
  sourceLang: LangCode
  targetLang: LangCode
  confidence: number
  engine: 'offline' | 'ai'
  matchedScenarioId?: string
  title?: string
  category?: GuideCategory
  icon?: GuideIcon
  entities?: FieldEntities
  needsConfirmation?: boolean
  suggestedScenarioIds?: string[]
  apiError?: string
  entityWarning?: string
  fromCache?: boolean
}

const AI_TIMEOUT_MS = 7000
/**
 * The Android WebView cannot reach most API hosts directly (CORS) and a slow
 * request would hold the whole turn. In the app the cloud attempt is allowed a
 * short head start; the instant offline phrasebook answers if it lags.
 */
const NATIVE_AI_DEADLINE_MS = 2200

export const OFFLINE_CONFIDENT_THRESHOLD = 0.58
export const OFFLINE_SUGGEST_THRESHOLD = 0.3

const HINGLISH_SYNONYMS: Array<[RegExp, string]> = [
  [/\b(rupaye|rupay|rupaya|rupees|rs)\b/g, 'rupees'],
  [/\b(paise|paisa)\b/g, 'paisa'],
  [/\b(bukhaar|bukhar)\b/g, 'fever'],
  [/\b(chutti|chhutti)\b/g, 'leave'],
  [/\b(dawai|dawa|goli)\b/g, 'medicine'],
  [/\b(di[hh]a[dr]i|hazri)\b/g, 'wage'],
  [/\b(helmat|helmet)\b/g, 'helmet'],
  [/\b(patta|patra|plank)\b/g, 'scaffold'],
  [/\b(seena|chhati)\b/g, 'chest'],
  [/\b(saans|saas)\b/g, 'breathing'],
  [/\b(patti|bandage)\b/g, 'bandage'],
  [/\b(pair|goda|paon)\b/g, 'leg'],
  [/\b(paani|pani|pyaas)\b/g, 'water'],
]

const normalize = (value: string) => {
  let text = normalizeSpokenNumbers(value)
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  for (const [pattern, replacement] of HINGLISH_SYNONYMS) {
    text = text.replace(pattern, replacement)
  }
  return text
}

interface SlotRule {
  defaultNumber: string
  textPattern: RegExp
  phonPattern: RegExp
}

const SLOT_RULES: Record<string, SlotRule> = {
  'daily-wage-confirm': {
    defaultNumber: '500',
    textPattern: /पाँच सौ|पांच सौ|500|৫০০|ஐநூறு|ఐదు వందల[ు]?|ಐನೂರು|അഞ്ഞൂറ്|पाचशे|પાંચસો|five hundred/gi,
    phonPattern: /paanch sau|paansho|ainooru|aidu vandalu|anjooru|paachshe|paanso|five hundred/gi,
  },
  'pay-overtime-check': {
    defaultNumber: '500',
    textPattern: /पाँच सौ|पांच सौ|500|৫০০|ஐநூறு|ఐదు వందల[ు]?|ಐನೂರು|അഞ്ഞൂറ്|पाचशे|પાંચસો|five hundred/gi,
    phonPattern: /paanch sau|paansho|ainooru|aidu vandalu|anjooru|paachshe|paanso|five hundred/gi,
  },
  'pay-wage-ot-upi': {
    defaultNumber: '750',
    textPattern: /750|seven hundred(?: and)? fifty|ఏడు వందల యాభై/gi,
    phonPattern: /saat sau pachaas|saat sau pachas|saat sau pachaasa|seven hundred(?: and)? fifty|edu vandala yaabhai/gi,
  },
  'advance-request': {
    defaultNumber: '1000',
    textPattern: /एक हजार|एक हज़ार|1000|১০০০|ஆயிரம்|ఒక వెయ్యి|వెయ్యి|ಒಂದು ಸಾವಿರ|ആಯಿರം|एक हजार|એક હજાર|one thousand/gi,
    phonPattern: /ek hazaar|ek hajar|aayiram|oka veyyi|veyyi|ondu saavira|one thousand/gi,
  },
  'deduction-why': {
    defaultNumber: '200',
    textPattern: /दो सौ|दुई सौ|200|২০০|இருநூறு|రెండు వందల[ు]?|ಇನ್ನೂರು|ഇരുനൂറ്|दोनशे|બસો|two hundred/gi,
    phonPattern: /do sau|duisho|irunooru|rendu vandalu|innooru|donashe|baso|two hundred/gi,
  },
  'leave-request': {
    defaultNumber: '2',
    textPattern: /दो|दू|दुई|দুই|ரெண்டு|రెండు|ಎರಡು|രണ്ട്|दोन|બે|\btwo\b/gi,
    phonPattern: /\b(do|dui|rendu|eradu|randu|don|be|two)\b/gi,
  },
}

function applySlotPreservation(
  scenarioId: string,
  sourceText: string,
  translatedText: string,
  phonetic: string,
): { translatedText: string; phonetic: string } {
  const slots = extractNumericSlots(sourceText)
  if (!slots.length) return { translatedText, phonetic }
  const rule = SLOT_RULES[scenarioId]
  if (!rule) return { translatedText, phonetic }
  const primary = slots[0]
  if (primary === rule.defaultNumber) return { translatedText, phonetic }

  const nextText = rule.textPattern.test(translatedText)
    ? translatedText.replace(rule.textPattern, primary)
    : `${translatedText} (${primary})`
  rule.textPattern.lastIndex = 0

  const nextPhon = rule.phonPattern.test(phonetic)
    ? phonetic.replace(rule.phonPattern, primary)
    : `${phonetic} (${primary})`
  rule.phonPattern.lastIndex = 0

  return { translatedText: nextText, phonetic: nextPhon }
}

function bigrams(value: string): Map<string, number> {
  const map = new Map<string, number>()
  const compact = value.replace(/\s+/g, ' ')
  for (let index = 0; index < compact.length - 1; index += 1) {
    const gram = compact.slice(index, index + 2)
    map.set(gram, (map.get(gram) ?? 0) + 1)
  }
  return map
}

function diceCoefficient(a: string, b: string): number {
  if (!a || !b) return 0
  if (a === b) return 1
  const first = bigrams(a)
  const second = bigrams(b)
  let overlap = 0
  let total = 0
  first.forEach((count, gram) => {
    total += count
    overlap += Math.min(count, second.get(gram) ?? 0)
  })
  second.forEach((count) => {
    total += count
  })
  if (total === 0) return 0
  return (2 * overlap) / total
}

const STOPWORDS = new Set([
  // Hindi / Bhojpuri / Hinglish
  'है', 'हैं', 'हूँ', 'हु', 'था', 'थी', 'थे', 'बा', 'का', 'के', 'की', 'को', 'में', 'से', 'पर',
  'और', 'आ', 'यह', 'ई', 'वह', 'मैं', 'हम', 'हमरा', 'मुझे', 'मेरा', 'मेरे', 'तुम', 'आप', 'आज',
  'बहुत', 'बहुते', 'अच्छा', 'अच्छी', 'क्या', 'कि', 'ना', 'नहीं', 'नइखे', 'रहा', 'रही', 'रहे', 'हो', 'मौसम',
  'hai', 'hain', 'hoon', 'mein', 'se', 'ko', 'ka', 'ki', 'ke', 'aur', 'bahut', 'aaj', 'kya', 'nahi', 'nahin', 'mausam',
  // English
  'the', 'is', 'am', 'are', 'was', 'were', 'a', 'an', 'in', 'on', 'of', 'to', 'for', 'and', 'or',
  'my', 'i', 'me', 'we', 'you', 'it', 'this', 'that', 'very', 'today', 'nice', 'good', 'fine',
  'sunny', 'rainy', 'hello', 'hi', 'hey', 'weather',
  // Tamil
  'இது', 'அது', 'நான்', 'நீங்க', 'என்', 'எனக்கு', 'இன்று', 'இன்னிக்கு', 'மிகவும்', 'நல்லா', 'நன்றாக', 'உள்ளது', 'இருக்கு', 'ரொம்ப', 'வானிலை',
  // Telugu
  'ఇది', 'అది', 'నేను', 'మీరు', 'నా', 'నాకు', 'ఈరోజు', 'చాలా', 'మంచి', 'బాగుంది', 'ఉంది', 'వాతావరణం',
  // Kannada
  'ಇದು', 'ಅದು', 'ನಾನು', 'ನೀವು', 'ನನ್ನ', 'ನಂಗೆ', 'ಇಂದು', 'ತುಂಬಾ', 'ಚೆನ್ನಾಗಿ', 'ಒಳ್ಳೆಯ', 'ಇದೆ', 'ಹವಾಮಾನ',
  // Malayalam
  'ഇത്', 'അത്', 'ഞാൻ', 'നിങ്ങൾ', 'എനിക്ക്', 'ഇന്ന്', 'വളരെ', 'നല്ല', 'നന്നായി', 'ഉണ്ട്', 'കാലാവസ്ഥ',
  // Marathi
  'हा', 'ही', 'हे', 'मी', 'तुम्ही', 'माझ्या', 'मला', 'आज', 'खूप', 'चांगले', 'आहे', 'आहेत', 'हवामान',
  // Gujarati
  'આ', 'તે', 'હું', 'તમે', 'મને', 'મારા', 'આજે', 'ખૂબ', 'બહુ', 'સારું', 'સારો', 'છે', 'હવામાન',
  // Odia
  'ଏହା', 'ତାହା', 'ମୁଁ', 'ଆପଣ', 'ମୋର', 'ଆଜି', 'ବହୁତ', 'ଭଲ', 'ଅଛି', 'ପାଗ',
  // Bengali
  'এটা', 'ওটা', 'আমি', 'আপনি', 'আমার', 'আজ', 'খুব', 'ভালো', 'আছে', 'আবহাওয়া',
])

const contentString = (normalized: string): string => {
  const tokens = normalized.split(' ').filter((token) => token && !STOPWORDS.has(token))
  return tokens.join(' ')
}

function similarity(rawA: string, rawB: string): number {
  const a = normalize(rawA)
  const b = normalize(rawB)
  if (!a || !b) return 0
  if (a === b) return 1
  const ca = contentString(a)
  const cb = contentString(b)
  if (!ca || !cb) return 0
  if (ca === cb) return 0.96
  if (ca.length >= 4 && cb.includes(ca)) return 0.82 + Math.min(0.14, ca.length / 120)
  if (cb.length >= 4 && ca.includes(cb)) return 0.9
  const aTokens = new Set(ca.split(' ').filter(Boolean))
  const bTokens = new Set(cb.split(' ').filter(Boolean))
  let common = 0
  aTokens.forEach((token) => {
    if (bTokens.has(token)) common += 1
  })
  const jaccard = common / Math.max(1, aTokens.size + bTokens.size - common)
  // Avoid high character-bigram scores when zero content tokens match.
  const diceWeight = common > 0 ? 0.9 : 0.45
  return Math.max(diceCoefficient(ca, cb) * diceWeight, jaccard)
}

interface OfflineMatch {
  scenarioId: string
  score: number
  phraseLanguage: LangCode
}

export function findOfflineRankedMatches(
  text: string,
  sourceLang: LangCode,
  limit = 3,
): OfflineMatch[] {
  const input = normalize(text)
  if (!input) return []
  const inputTokens = new Set(input.split(' ').filter(Boolean))
  const sourceSide = LANGUAGES[sourceLang].side
  const sourceCandidates = ALL_LANGS.filter((lang) => LANGUAGES[lang].side === sourceSide || lang === sourceLang)

  const matches: OfflineMatch[] = []

  for (const scenario of SCENARIOS) {
    let phraseScore = 0
    let phraseLanguage = sourceLang
    for (const lang of sourceCandidates) {
      const phrase = scenario.phrases[lang]
      const langBonus = lang === sourceLang ? 1.04 : 1
      const textScore = similarity(input, phrase.text) * langBonus
      const phoneticScore = similarity(input, phrase.phon) * 0.94 * langBonus
      const combined = Math.min(1, Math.max(textScore, phoneticScore))
      if (combined > phraseScore) {
        phraseScore = combined
        phraseLanguage = lang
      }
    }

    const keywordHits = scenario.keywords.filter((keyword) => {
      const clean = normalize(keyword)
      if (clean.length <= 1) return false
      return inputTokens.has(clean) || (clean.length >= 4 && input.includes(clean))
    }).length
    const keywordScore = Math.min(0.56, keywordHits * 0.2)
    const titleScore = Math.max(similarity(input, scenario.title) * 0.84, similarity(input, scenario.summary) * 0.78)
    const rawScore = Math.min(1, Math.max(phraseScore, keywordScore, titleScore, phraseScore * 0.82 + keywordScore))
    // Prefer active speaker-side scenarios when a generic reply has equal overlap.
    const roleWeight = scenario.sampleOnly && sourceSide === 'labour' ? 0.92 : 1
    const score = rawScore * roleWeight

    matches.push({ scenarioId: scenario.id, score, phraseLanguage })
  }

  matches.sort((a, b) => b.score - a.score)
  return matches.slice(0, limit)
}

export function findOfflineMatch(text: string, sourceLang: LangCode): OfflineMatch | null {
  return findOfflineRankedMatches(text, sourceLang, 1)[0] ?? null
}

const CLAUSE_SPLITTER = /\s*(?:,|;|\b(?:and|aur|ebong|ar|marrum|mariyu|mattu|oppam|aani|ane)\b|और|आ|तथा|এবং|আর|மற்றும்|మరియు|ఇంకా|ಮತ್ತು|ഒപ്പം|आणि|અને)\s+/iu

function findCompoundClauseMatch(
  cleanText: string,
  primaryId: string,
  sourceLang: LangCode,
): { scenarioId: string; clause: string; score: number } | null {
  const parts = cleanText
    .split(CLAUSE_SPLITTER)
    .map((part) => part.trim())
    .filter((part) => part.split(/\s+/).length >= 2)
  if (parts.length < 2) return null

  const primaryScenario = SCENARIO_BY_ID[primaryId]
  let bestSecondary: { scenarioId: string; clause: string; score: number } | null = null

  for (const part of parts) {
    const match = findOfflineMatch(part, sourceLang)
    if (!match || match.score < 0.42 || match.scenarioId === primaryId) continue
    const candidate = SCENARIO_BY_ID[match.scenarioId]
    if (!candidate || candidate.sampleOnly) continue
    // Avoid duplicating closely coupled pairs that already express one combined need.
    if (
      primaryScenario &&
      ((primaryScenario.id === 'pay-overtime-check' && candidate.id === 'daily-wage-confirm') ||
        (primaryScenario.id === 'daily-wage-confirm' && candidate.id === 'pay-overtime-check'))
    ) {
      continue
    }
    if (!bestSecondary || match.score > bestSecondary.score) {
      bestSecondary = { scenarioId: match.scenarioId, clause: part, score: match.score }
    }
  }
  return bestSecondary
}

export function offlineTranslate(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
): TranslationResult {
  const cleanText = text.trim()
  const ranked = findOfflineRankedMatches(cleanText, sourceLang, 4)
  const best = ranked[0] ?? null
  const confident = Boolean(best && best.score >= OFFLINE_CONFIDENT_THRESHOLD)
  const scenario = best && confident ? SCENARIO_BY_ID[best.scenarioId] : undefined
  const phrase = scenario?.phrases[targetLang]

  if (sourceLang === targetLang && cleanText) {
    return {
      sourceText: cleanText,
      translatedText: cleanText,
      phonetic: phrase?.phon ?? '',
      sourceLang,
      targetLang,
      confidence: 1,
      engine: 'offline',
      matchedScenarioId: scenario?.id,
      title: scenario?.title,
      category: scenario?.category,
      icon: scenario?.icon,
      entities: extractFieldEntities(cleanText, scenario?.id, scenario?.category, scenario?.title),
    }
  }

  if (!confident && best && best.score >= OFFLINE_SUGGEST_THRESHOLD) {
    const suggestions = ranked
      .filter((item) => item.score >= 0.24 && !SCENARIO_BY_ID[item.scenarioId]?.sampleOnly)
      .slice(0, 3)
      .map((item) => item.scenarioId)
    const finalSuggestions = suggestions.length ? suggestions : [best.scenarioId]
    const fallback = NO_MATCH[targetLang]
    return {
      sourceText: cleanText,
      translatedText: fallback.text,
      phonetic: '',
      sourceLang,
      targetLang,
      confidence: best.score,
      engine: 'offline',
      needsConfirmation: true,
      suggestedScenarioIds: finalSuggestions,
      apiError: undefined,
    }
  }

  if (!scenario || !phrase) {
    const fallback = NO_MATCH[targetLang]
    return {
      sourceText: cleanText,
      translatedText: fallback.text,
      phonetic: fallback.phon,
      sourceLang,
      targetLang,
      confidence: best?.score ?? 0,
      engine: 'offline',
      apiError: undefined,
    }
  }

  // This scenario already carries the wage + overtime + UPI instruction as one
  // unit. Splitting it on "और" would append a second, generic wage sentence.
  const secondary = scenario.id === 'pay-wage-ot-upi' ? null : findCompoundClauseMatch(cleanText, scenario.id, sourceLang)
  if (secondary) {
    const secScenario = SCENARIO_BY_ID[secondary.scenarioId]
    const secPhrase = secScenario?.phrases[targetLang]
    if (secScenario && secPhrase) {
      const clauseParts = cleanText
        .split(CLAUSE_SPLITTER)
        .map((part) => part.trim())
        .filter(Boolean)
      // Preserve the primary scenario's slots from the clause that actually
      // matched it, not blindly from the first clause. Otherwise a compound
      // like "two days leave and 1000 advance" would stamp "2" into the
      // advance amount.
      const primaryClause =
        clauseParts.find(
          (part) => findOfflineMatch(part, sourceLang)?.scenarioId === scenario.id,
        ) ??
        clauseParts[0] ??
        cleanText
      const adapted1 = applySlotPreservation(scenario.id, primaryClause, phrase.text, phrase.phon)
      const adapted2 = applySlotPreservation(secScenario.id, secondary.clause, secPhrase.text, secPhrase.phon)
      return {
        sourceText: cleanText,
        translatedText: `${adapted1.translatedText} ${adapted2.translatedText}`,
        phonetic: `${adapted1.phonetic} ${adapted2.phonetic}`,
        sourceLang,
        targetLang,
        confidence: Math.min(0.98, Math.max(0.42, (best!.score + secondary.score) / 2)),
        engine: 'offline',
        matchedScenarioId: scenario.id,
        title: `${scenario.title} + ${secScenario.title}`,
        category: scenario.category,
        icon: scenario.icon,
        entities: extractFieldEntities(cleanText, scenario.id, scenario.category, `${scenario.title} + ${secScenario.title}`),
      }
    }
  }

  const adapted = applySlotPreservation(scenario.id, cleanText, phrase.text, phrase.phon)
  return {
    sourceText: cleanText,
    translatedText: adapted.translatedText,
    phonetic: adapted.phonetic,
    sourceLang,
    targetLang,
    confidence: Math.min(0.98, Math.max(0.3, best?.score ?? 0.3)),
    engine: 'offline',
    matchedScenarioId: scenario.id,
    title: scenario.title,
    category: scenario.category,
    icon: scenario.icon,
    entities: extractFieldEntities(cleanText, scenario.id, scenario.category, scenario.title),
  }
}

export function scenarioTranslation(
  scenarioId: string,
  sourceLang: LangCode,
  targetLang: LangCode,
): TranslationResult {
  const scenario = SCENARIO_BY_ID[scenarioId]
  const source = scenario.phrases[sourceLang]
  const target = scenario.phrases[targetLang]
  return {
    sourceText: source.text,
    translatedText: target.text,
    phonetic: target.phon,
    sourceLang,
    targetLang,
    confidence: 1,
    engine: 'offline',
    matchedScenarioId: scenario.id,
    title: scenario.title,
    category: scenario.category,
    icon: scenario.icon,
    entities: extractFieldEntities(source.text, scenario.id, scenario.category, scenario.title),
  }
}

const STYLE_GUIDE = `You are a warm, patient interpreter and field assistant for low-literacy workers in India.
Translate the speaker's meaning into the listener's language, using conversation history when provided to resolve follow-up questions.
Rules:
- Use easy, natural everyday spoken Indian speech (colloquial Tamil, Telugu, Kannada, Malayalam, Bhojpuri, Bengali, Odia, Marathi, Gujarati, Hindi, or Indian English), never formal, textbook, or literary phrasing.
- Keep the speaker's tone, urgency, code-mixing and field words (dihadi, overtime, ration, scaffold, UPI, etc.).
- Keep numbers, rupee amounts, medicine names, times and units exactly as spoken; write clear spoken phrasing so text-to-speech reads them accurately.
- For health or pay, never add advice that was not said; be precise.
- Do not add explanations, greetings or quotation marks in the translation field.
- The phonetic field must use clear Indian Roman-script pronunciation ("aa" for long आ, "ee" for long ई, "oo" for long ऊ, "th"/"dh" for soft dental sounds, crisp syllables) so an Indian speaker pronounces the translated sentence accurately at a glance.
- Also extract optional structured field entities if clearly present:
  - amountInr: numeric rupee amount (integer or null)
  - overtimeHours: numeric overtime hours (number or null)
  - leaveDays: numeric leave days (integer or null)
  - category: "work" | "health" | "pay" | null
  - topic: short 2-5 word English summary of the intent or null
  - urgency: "urgent" | "normal" | null
Return ONLY valid JSON: {"translation":"...","phonetic":"...","entities":{"amountInr":null,"overtimeHours":null,"leaveDays":null,"category":null,"topic":null,"urgency":null}}`

function extractJson(content: string): { translation?: unknown; phonetic?: unknown; entities?: unknown } {
  const cleaned = content.replace(/```json/gi, '').replace(/```/g, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) throw new Error('The AI returned an unreadable response.')
  return JSON.parse(cleaned.slice(start, end + 1)) as {
    translation?: unknown
    phonetic?: unknown
    entities?: unknown
  }
}

function parseAiEntities(raw: unknown): FieldEntities | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const obj = raw as Record<string, unknown>
  const out: FieldEntities = {}
  if (typeof obj.amountInr === 'number' && Number.isFinite(obj.amountInr) && obj.amountInr > 0) {
    out.amountInr = Math.round(obj.amountInr)
  }
  if (typeof obj.overtimeHours === 'number' && Number.isFinite(obj.overtimeHours) && obj.overtimeHours > 0) {
    out.overtimeHours = obj.overtimeHours
  }
  if (typeof obj.leaveDays === 'number' && Number.isFinite(obj.leaveDays) && obj.leaveDays > 0) {
    out.leaveDays = Math.round(obj.leaveDays)
  }
  if (obj.category === 'work' || obj.category === 'health' || obj.category === 'pay') {
    out.category = obj.category
  }
  if (typeof obj.topic === 'string' && obj.topic.trim()) {
    out.topic = obj.topic.trim().slice(0, 60)
  }
  if (obj.urgency === 'urgent') {
    out.urgency = 'urgent'
  }
  return Object.keys(out).length ? out : undefined
}

const UPI_PATTERN = /\bupi\b|यूपीआई|यूपीआय|ಯುಪಿಐ|യുപിഐ|யூபிஐ|యూపీఐ|ইউপিআই|ୟୁପିଆଇ|યુપીઆઈ/iu

/**
 * AI translations occasionally sound fluent while dropping the number or
 * payment channel that makes the sentence actionable. Never auto-speak a
 * pay/health translation that lost one of those details.
 */
function missingCriticalDetails(sourceText: string, translatedText: string): string[] {
  const source = extractFieldEntities(sourceText)
  if (!source) return []
  const target = extractFieldEntities(translatedText) ?? {}
  const missing: string[] = []
  if (source.amountInr && target.amountInr !== source.amountInr) missing.push(`₹${source.amountInr}`)
  if (source.overtimeHours && target.overtimeHours !== source.overtimeHours) {
    missing.push(`${source.overtimeHours}h overtime`)
  }
  if (source.leaveDays && target.leaveDays !== source.leaveDays) missing.push(`${source.leaveDays} leave day(s)`)
  if (UPI_PATTERN.test(sourceText) && !UPI_PATTERN.test(translatedText)) missing.push('UPI')
  return missing
}

export async function aiTranslate(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
  config: ApiSettings,
  useProxy = false,
  history: ConversationTurn[] = [],
): Promise<TranslationResult> {
  const key = config.apiKey.trim()
  if (!key && !useProxy) throw new Error('No AI key saved.')
  if (isDeviceOffline()) throw new Error('Device is offline.')
  const sourceName = LANGUAGES[sourceLang].name
  const targetName = LANGUAGES[targetLang].name
  const hint = findOfflineMatch(text, sourceLang)
  const hintScenario = hint && hint.score > 0.4 ? SCENARIO_BY_ID[hint.scenarioId] : undefined
  const directEndpoint = /\/chat\/completions\/?$/.test(config.baseUrl.trim())
    ? config.baseUrl.trim()
    : `${config.baseUrl.trim().replace(/\/+$/, '')}/chat/completions`

  const recentHistory = history.slice(-6)
  const historyBlock = recentHistory.length
    ? `Recent conversation:\n${recentHistory
        .map(
          (turn) =>
            `- ${turn.role === 'local' ? 'Local' : 'Worker'}: "${turn.sourceText.slice(0, 200)}" -> "${turn.translatedText.slice(0, 200)}"`,
        )
        .join('\n')}`
    : ''

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), AI_TIMEOUT_MS)
  let response: Response
  try {
    response = key
      ? await fetch(directEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: config.model.trim() || 'gpt-4o-mini',
            temperature: 0.2,
            messages: [
              { role: 'system', content: STYLE_GUIDE },
              {
                role: 'user',
                content: [
                  `Speaker language: ${sourceName}`,
                  `Listener language: ${targetName}`,
                  hintScenario ? `Likely topic: ${hintScenario.title} (${hintScenario.summary})` : '',
                  historyBlock,
                  `Speaker said: ${text}`,
                ]
                  .filter(Boolean)
                  .join('\n'),
              },
            ],
          }),
          signal: controller.signal,
        })
      : await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            sourceLang,
            targetLang,
            hint: hintScenario ? `${hintScenario.title} (${hintScenario.summary})` : '',
            history: recentHistory,
          }),
          signal: controller.signal,
        })
  } catch (error) {
    window.clearTimeout(timeout)
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('The AI took too long to reply.')
    }
    throw new Error('Could not reach the AI service. Check the internet or the API address.')
  }
  window.clearTimeout(timeout)

  if (!response.ok) {
    let detail = `AI service error ${response.status}.`
    try {
      const body = (await response.json()) as { error?: { message?: string } }
      if (body?.error?.message) detail = body.error.message
    } catch {
      // Keep the status message.
    }
    throw new Error(detail)
  }

  let parsed: { translation?: unknown; phonetic?: unknown; entities?: unknown }
  if (key) {
    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const content = body.choices?.[0]?.message?.content
    if (!content) throw new Error('The AI returned an empty answer.')
    parsed = extractJson(content)
  } else {
    parsed = (await response.json()) as { translation?: unknown; phonetic?: unknown; entities?: unknown }
  }
  if (typeof parsed.translation !== 'string' || !parsed.translation.trim()) {
    throw new Error('The AI did not return a translation.')
  }

  const scenario = hintScenario
  const aiEntities = parseAiEntities(parsed.entities)
  const deterministic = extractFieldEntities(text, scenario?.id, scenario?.category, scenario?.title)
  const entities = mergeEntities(aiEntities, deterministic)
  const category = entities?.category ?? scenario?.category
  const title = entities?.topic ?? scenario?.title
  const missing = missingCriticalDetails(text, parsed.translation)

  return {
    sourceText: text.trim(),
    translatedText: parsed.translation.trim(),
    phonetic: typeof parsed.phonetic === 'string' ? parsed.phonetic.trim() : '',
    sourceLang,
    targetLang,
    confidence: 0.96,
    engine: 'ai',
    matchedScenarioId: scenario?.id,
    title,
    category,
    icon: scenario?.icon,
    entities,
    entityWarning: missing.length
      ? `Critical detail missing from the AI translation: ${missing.join(', ')}. Confirm before speaking.`
      : undefined,
  }
}

export async function translate(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
  config: ApiSettings,
  useProxy = false,
  history: ConversationTurn[] = [],
): Promise<TranslationResult> {
  if (sourceLang === targetLang) return offlineTranslate(text, sourceLang, targetLang)

  const offline = isDeviceOffline()
  const hasAiAccess = Boolean(config.apiKey.trim() || useProxy)
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length
  const canUseCacheFirst = history.length === 0 || wordCount >= 3 || offline || !hasAiAccess

  if (canUseCacheFirst) {
    const cached =
      loadCachedTranslation(sourceLang, targetLang, text) ??
      loadSavedPhraseAsTranslation(sourceLang, targetLang, text)
    if (cached) return cached
  }

  if (hasAiAccess && !offline) {
    const attempt = aiTranslate(text, sourceLang, targetLang, config, useProxy, history)
    if (!isNativeApp()) {
      try {
        const result = await attempt
        saveCachedTranslation(sourceLang, targetLang, text, result)
        return result
      } catch (error) {
        const cached =
          loadCachedTranslation(sourceLang, targetLang, text) ??
          loadSavedPhraseAsTranslation(sourceLang, targetLang, text)
        if (cached) return cached
        const fallback = offlineTranslate(text, sourceLang, targetLang)
        return {
          ...fallback,
          apiError: error instanceof Error ? error.message : 'AI translation failed. Used the offline phrasebook.',
        }
      }
    }

    // Native app: keep the reply snappy. The offline phrasebook is ready now,
    // so let the AI finish only if it beats the deadline.
    const fallback = offlineTranslate(text, sourceLang, targetLang)
    let deadline: number | null = null
    const slowReply = new Promise<TranslationResult>((resolve) => {
      deadline = window.setTimeout(
        () => resolve({ ...fallback, apiError: 'The AI reply was too slow, so the guided phrase was used.' }),
        NATIVE_AI_DEADLINE_MS,
      )
    })
    const aiReply = attempt
      .then((result) => {
        saveCachedTranslation(sourceLang, targetLang, text, result)
        return result
      })
      .catch((error: unknown) => {
        const cached =
          loadCachedTranslation(sourceLang, targetLang, text) ??
          loadSavedPhraseAsTranslation(sourceLang, targetLang, text)
        if (cached) return cached
        return {
          ...fallback,
          apiError: error instanceof Error ? error.message : 'AI translation failed. Used the offline phrasebook.',
        }
      })
    const result = await Promise.race([aiReply, slowReply])
    if (deadline !== null) window.clearTimeout(deadline)
    return result
  }

  const cached =
    loadCachedTranslation(sourceLang, targetLang, text) ??
    loadSavedPhraseAsTranslation(sourceLang, targetLang, text)
  if (cached) return cached
  return offlineTranslate(text, sourceLang, targetLang)
}
