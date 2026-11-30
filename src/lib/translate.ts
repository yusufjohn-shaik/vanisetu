import { ALL_LANGS, LANGUAGES, type LangCode } from '../data/languages'
import { NO_MATCH } from '../data/fallback'
import { SCENARIOS, SCENARIO_BY_ID } from '../data/scenarios'
import type { GuideCategory, GuideIcon } from '../data/scenarioTypes'

export interface ApiSettings {
  apiKey: string
  baseUrl: string
  model: string
  speechKey: string
  wisprKey: string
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
  apiError?: string
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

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

function similarity(rawA: string, rawB: string): number {
  const a = normalize(rawA)
  const b = normalize(rawB)
  if (!a || !b) return 0
  if (a === b) return 1
  if (a.length >= 3 && b.includes(a)) return 0.82 + Math.min(0.14, a.length / 120)
  if (b.length >= 3 && a.includes(b)) return 0.9
  const aTokens = new Set(a.split(' ').filter(Boolean))
  const bTokens = new Set(b.split(' ').filter(Boolean))
  let common = 0
  aTokens.forEach((token) => {
    if (bTokens.has(token)) common += 1
  })
  const jaccard = common / Math.max(1, aTokens.size + bTokens.size - common)
  return Math.max(diceCoefficient(a, b) * 0.92, jaccard)
}

interface OfflineMatch {
  scenarioId: string
  score: number
  phraseLanguage: LangCode
}

export function findOfflineMatch(text: string, sourceLang: LangCode): OfflineMatch | null {
  const input = normalize(text)
  if (!input) return null
  const sourceSide = LANGUAGES[sourceLang].side
  const sourceCandidates = ALL_LANGS.filter((lang) => LANGUAGES[lang].side === sourceSide)

  let best: OfflineMatch | null = null

  for (const scenario of SCENARIOS) {
    let phraseScore = 0
    let phraseLanguage = sourceLang
    for (const lang of sourceCandidates) {
      const phrase = scenario.phrases[lang]
      const textScore = similarity(input, phrase.text)
      const phoneticScore = similarity(input, phrase.phon) * 0.94
      const combined = Math.max(textScore, phoneticScore)
      if (combined > phraseScore) {
        phraseScore = combined
        phraseLanguage = lang
      }
    }

    const keywordHits = scenario.keywords.filter((keyword) => {
      const clean = normalize(keyword)
      return clean.length > 1 && input.includes(clean)
    }).length
    const keywordScore = Math.min(0.52, keywordHits * 0.15)
    const titleScore = Math.max(similarity(input, scenario.title) * 0.84, similarity(input, scenario.summary) * 0.78)
    const score = Math.min(1, Math.max(phraseScore, keywordScore, titleScore, phraseScore * 0.82 + keywordScore))

    if (!best || score > best.score) {
      best = { scenarioId: scenario.id, score, phraseLanguage }
    }
  }

  return best
}

export function offlineTranslate(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
): TranslationResult {
  const cleanText = text.trim()
  const best = findOfflineMatch(cleanText, sourceLang)
  const confident = Boolean(best && best.score >= 0.27)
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

  return {
    sourceText: cleanText,
    translatedText: phrase.text,
    phonetic: phrase.phon,
    sourceLang,
    targetLang,
    confidence: Math.min(0.98, Math.max(0.3, best?.score ?? 0.3)),
    engine: 'offline',
    matchedScenarioId: scenario.id,
    title: scenario.title,
    category: scenario.category,
    icon: scenario.icon,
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
  }
}

const STYLE_GUIDE = `You are a warm, patient interpreter for low-literacy workers in India.
Translate the speaker's meaning into the listener's language.
Rules:
- Use easy, everyday spoken language, never formal or literary language.
- Keep the speaker's tone, urgency, code-mixing and field words (dihadi, overtime, ration, scaffold, UPI, etc.).
- Keep numbers, medicine names, times and units exactly as spoken.
- For health or pay, never add advice that was not said; be precise.
- Do not add explanations, greetings or quotation marks.
- The phonetic field must be simple Roman-script pronunciation for the translated sentence, readable by an Indian speaker.
Return ONLY valid JSON: {"translation":"...","phonetic":"..."}`

function extractJson(content: string): { translation?: unknown; phonetic?: unknown } {
  const cleaned = content.replace(/```json/gi, '').replace(/```/g, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) throw new Error('The AI returned an unreadable response.')
  return JSON.parse(cleaned.slice(start, end + 1)) as { translation?: unknown; phonetic?: unknown }
}

export async function aiTranslate(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
  config: ApiSettings,
): Promise<TranslationResult> {
  if (!config.apiKey.trim()) throw new Error('No AI key saved.')
  const sourceName = LANGUAGES[sourceLang].name
  const targetName = LANGUAGES[targetLang].name
  const hint = findOfflineMatch(text, sourceLang)
  const hintScenario = hint && hint.score > 0.4 ? SCENARIO_BY_ID[hint.scenarioId] : undefined
  const endpoint = /\/chat\/completions\/?$/.test(config.baseUrl.trim())
    ? config.baseUrl.trim()
    : `${config.baseUrl.trim().replace(/\/+$/, '')}/chat/completions`

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 30000)
  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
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
              `Speaker said: ${text}`,
            ]
              .filter(Boolean)
              .join('\n'),
          },
        ],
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

  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const content = body.choices?.[0]?.message?.content
  if (!content) throw new Error('The AI returned an empty answer.')
  const parsed = extractJson(content)
  if (typeof parsed.translation !== 'string' || !parsed.translation.trim()) {
    throw new Error('The AI did not return a translation.')
  }

  const scenario = hintScenario
  return {
    sourceText: text.trim(),
    translatedText: parsed.translation.trim(),
    phonetic: typeof parsed.phonetic === 'string' ? parsed.phonetic.trim() : '',
    sourceLang,
    targetLang,
    confidence: 0.96,
    engine: 'ai',
    matchedScenarioId: scenario?.id,
    title: scenario?.title,
    category: scenario?.category,
    icon: scenario?.icon,
  }
}

export async function translate(
  text: string,
  sourceLang: LangCode,
  targetLang: LangCode,
  config: ApiSettings,
): Promise<TranslationResult> {
  if (sourceLang === targetLang) return offlineTranslate(text, sourceLang, targetLang)
  if (config.apiKey.trim()) {
    try {
      return await aiTranslate(text, sourceLang, targetLang, config)
    } catch (error) {
      const fallback = offlineTranslate(text, sourceLang, targetLang)
      return {
        ...fallback,
        apiError: error instanceof Error ? error.message : 'AI translation failed. Used the offline phrasebook.',
      }
    }
  }
  return offlineTranslate(text, sourceLang, targetLang)
}
