import { ALL_LANGS, LOCAL_LANGS, type LangCode } from '../data/languages'
import type { GuideCategory, GuideIcon } from '../data/scenarioTypes'
import type { ChatMessage, FieldEntities } from './chat'
import type { ApiSettings, TranslationResult } from './translate'

const SETTINGS_KEY = 'vanisetu.settings.v1'
const PREFS_KEY = 'vanisetu.prefs.v1'
const FEEDBACK_KEY = 'vanisetu.feedback.v1'
const MESSAGES_KEY = 'vanisetu.messages.v1'
const TRANSLATION_CACHE_KEY = 'vanisetu.translation_cache.v1'
const MAX_TRANSLATION_CACHE_ENTRIES = 200

const envStr = (value: string | undefined) => (typeof value === 'string' ? value.trim() : '')

export const DEFAULT_SETTINGS: ApiSettings = {
  apiKey: envStr(import.meta.env.VITE_LLM_API_KEY),
  baseUrl: envStr(import.meta.env.VITE_LLM_BASE_URL) || 'https://api.openai.com/v1',
  model: envStr(import.meta.env.VITE_LLM_MODEL) || 'gpt-4o-mini',
  speechKey: '',
  wisprKey: envStr(import.meta.env.VITE_WISPR_API_KEY),
}

export type ThemeMode = 'light' | 'dark'

export interface Prefs {
  workerLang: LangCode
  localLang: LangCode
  uiLang: LangCode
  flipped: boolean
  theme: ThemeMode
}

export const DEFAULT_PREFS: Prefs = {
  workerLang: 'bho',
  localLang: 'tam',
  uiLang: 'eng',
  flipped: false,
  theme: 'light',
}

export interface FeedbackCounts {
  up: number
  down: number
}

export interface SavedPhrase {
  id: string
  sourceLang: LangCode
  targetLang: LangCode
  sourceText: string
  translatedText: string
  phonetic: string
  createdAt: number
  updatedAt: number
  favorite: boolean
  scenarioId?: string
}

export function isSavableChatMessage(
  message: Pick<
    ChatMessage,
    | 'origin'
    | 'sourceText'
    | 'translatedText'
    | 'confidence'
    | 'needsConfirmation'
    | 'noMatch'
    | 'entityWarning'
    | 'apiError'
  >,
): boolean {
  return (
    message.origin !== 'preview' &&
    message.origin !== 'sample' &&
    Boolean(message.sourceText.trim()) &&
    Boolean(message.translatedText.trim()) &&
    message.confidence >= 0.6 &&
    !message.needsConfirmation &&
    !message.noMatch &&
    !message.entityWarning &&
    !message.apiError
  )
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage can be blocked in private mode; the app still works for this session.
  }
}

export function loadSettings(): ApiSettings {
  const stored = readJson<Partial<ApiSettings>>(SETTINGS_KEY)
  if (!stored) return DEFAULT_SETTINGS
  return {
    apiKey: typeof stored.apiKey === 'string' ? stored.apiKey : DEFAULT_SETTINGS.apiKey,
    baseUrl: typeof stored.baseUrl === 'string' && stored.baseUrl.trim() ? stored.baseUrl : DEFAULT_SETTINGS.baseUrl,
    model: typeof stored.model === 'string' && stored.model.trim() ? stored.model : DEFAULT_SETTINGS.model,
    speechKey: typeof stored.speechKey === 'string' ? stored.speechKey : '',
    wisprKey: typeof stored.wisprKey === 'string' ? stored.wisprKey : DEFAULT_SETTINGS.wisprKey,
  }
}

export function saveSettings(settings: ApiSettings): void {
  writeJson(SETTINGS_KEY, settings)
}

export function loadPrefs(): Prefs {
  const stored = readJson<Partial<Prefs>>(PREFS_KEY)
  if (!stored) return DEFAULT_PREFS
  const isLang = (code: unknown): code is LangCode =>
    typeof code === 'string' && ALL_LANGS.includes(code as LangCode)
  const workerLang = isLang(stored.workerLang) ? stored.workerLang : DEFAULT_PREFS.workerLang
  let localLang = isLang(stored.localLang) ? stored.localLang : DEFAULT_PREFS.localLang
  const uiLang = isLang(stored.uiLang) ? stored.uiLang : DEFAULT_PREFS.uiLang
  // A conversation needs two different languages; older builds could persist the
  // same code on both sides, which makes translation a silent no-op.
  if (localLang === workerLang) {
    localLang =
      LOCAL_LANGS.find((code) => code !== workerLang) ?? DEFAULT_PREFS.localLang
  }
  const theme: ThemeMode = stored.theme === 'dark' ? 'dark' : 'light'
  return { workerLang, localLang, uiLang, flipped: Boolean(stored.flipped), theme }
}

export function savePrefs(prefs: Prefs): void {
  writeJson(PREFS_KEY, prefs)
}

export function loadFeedback(): FeedbackCounts {
  const stored = readJson<Partial<FeedbackCounts>>(FEEDBACK_KEY)
  return {
    up: typeof stored?.up === 'number' ? stored.up : 0,
    down: typeof stored?.down === 'number' ? stored.down : 0,
  }
}

export function saveFeedback(counts: FeedbackCounts): void {
  writeJson(FEEDBACK_KEY, counts)
}

export function loadMessages(): ChatMessage[] {
  const stored = readJson<unknown>(MESSAGES_KEY)
  if (!Array.isArray(stored)) return []
  return stored
    .filter(
      (item): item is ChatMessage =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ChatMessage).id === 'string' &&
        typeof (item as ChatMessage).translatedText === 'string' &&
        typeof (item as ChatMessage).sourceLang === 'string' &&
        typeof (item as ChatMessage).targetLang === 'string',
    )
    .slice(-50)
}

export function saveMessages(messages: ChatMessage[]): void {
  const persistent = messages
    .filter((message) => message.origin !== 'sample' && message.origin !== 'preview')
    .slice(-50)
  writeJson(MESSAGES_KEY, persistent)
}

export function clearMessages(): void {
  try {
    localStorage.removeItem(MESSAGES_KEY)
  } catch {
    // Ignore storage errors in private browsing mode.
  }
}

const SAVED_PHRASES_KEY = 'vanisetu.saved_phrases.v1'

function normalizeSavedPhraseText(value: string): string {
  return value.trim().normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase()
}

export function savedPhraseIdentity(phrase: Pick<SavedPhrase, 'sourceLang' | 'targetLang' | 'sourceText' | 'scenarioId'>): string {
  if (phrase.scenarioId) {
    return `scenario:${phrase.scenarioId}:${phrase.sourceLang}:${phrase.targetLang}`
  }
  return `${phrase.sourceLang}:${phrase.targetLang}:${normalizeSavedPhraseText(phrase.sourceText)}`
}

export function sortSavedPhrases(phrases: SavedPhrase[]): SavedPhrase[] {
  return [...phrases].sort(
    (left, right) =>
      Number(right.favorite) - Number(left.favorite) ||
      right.updatedAt - left.updatedAt ||
      left.sourceText.localeCompare(right.sourceText),
  )
}

export function loadSavedPhrases(): SavedPhrase[] {
  const stored = readJson<unknown>(SAVED_PHRASES_KEY)
  if (!Array.isArray(stored)) return []
  const phrases = stored.filter((item): item is SavedPhrase => {
    if (!item || typeof item !== 'object') return false
    const phrase = item as Partial<SavedPhrase>
    return (
      typeof phrase.sourceLang === 'string' &&
      ALL_LANGS.includes(phrase.sourceLang as LangCode) &&
      typeof phrase.targetLang === 'string' &&
      ALL_LANGS.includes(phrase.targetLang as LangCode) &&
      typeof phrase.sourceText === 'string' &&
      Boolean(phrase.sourceText.trim()) &&
      typeof phrase.translatedText === 'string' &&
      Boolean(phrase.translatedText.trim()) &&
      typeof phrase.phonetic === 'string' &&
      typeof phrase.createdAt === 'number' &&
      Number.isFinite(phrase.createdAt) &&
      typeof phrase.updatedAt === 'number' &&
      Number.isFinite(phrase.updatedAt) &&
      typeof phrase.favorite === 'boolean' &&
      (phrase.scenarioId === undefined || typeof phrase.scenarioId === 'string')
    )
  })
  const unique = new Map<string, SavedPhrase>()
  for (const phrase of phrases) {
    const identity = savedPhraseIdentity(phrase)
    const existing = unique.get(identity)
    if (!existing || phrase.updatedAt >= existing.updatedAt) {
      unique.set(identity, { ...phrase, id: identity })
    }
  }
  return sortSavedPhrases([...unique.values()])
}

export function saveSavedPhrases(phrases: SavedPhrase[]): void {
  const unique = new Map<string, SavedPhrase>()
  for (const phrase of phrases) unique.set(savedPhraseIdentity(phrase), { ...phrase, id: savedPhraseIdentity(phrase) })
  writeJson(SAVED_PHRASES_KEY, sortSavedPhrases([...unique.values()]))
}

export function upsertSavedPhrase(
  phrase: Omit<SavedPhrase, 'id' | 'createdAt' | 'updatedAt' | 'favorite'> &
    Partial<Pick<SavedPhrase, 'createdAt' | 'updatedAt' | 'favorite'>>,
  existing: SavedPhrase[] = loadSavedPhrases(),
  now = Date.now(),
): SavedPhrase[] {
  const identity = savedPhraseIdentity(phrase)
  const previous = existing.find((item) => savedPhraseIdentity(item) === identity)
  const nextPhrase: SavedPhrase = {
    ...phrase,
    id: identity,
    createdAt: previous?.createdAt ?? phrase.createdAt ?? now,
    updatedAt: phrase.updatedAt ?? now,
    favorite: phrase.favorite ?? previous?.favorite ?? false,
  }
  saveSavedPhrases([...existing.filter((item) => savedPhraseIdentity(item) !== identity), nextPhrase])
  return loadSavedPhrases()
}

export function loadSavedPhraseTranslation(
  sourceLang: LangCode,
  targetLang: LangCode,
  sourceText: string,
): TranslationResult | null {
  const normalized = normalizeSavedPhraseText(sourceText)
  if (!normalized || sourceLang === targetLang) return null
  const phrase = loadSavedPhrases().find(
    (item) =>
      item.sourceLang === sourceLang &&
      item.targetLang === targetLang &&
      normalizeSavedPhraseText(item.sourceText) === normalized,
  )
  if (!phrase) return null
  return {
    sourceText: sourceText.trim(),
    translatedText: phrase.translatedText,
    phonetic: phrase.phonetic,
    sourceLang,
    targetLang,
    confidence: 1,
    engine: 'offline',
    fromSavedPhrase: true,
  }
}

export interface CachedTranslationEntry {
  translatedText: string
  phonetic: string
  matchedScenarioId?: string
  title?: string
  category?: GuideCategory
  icon?: GuideIcon
  entities?: FieldEntities
  cachedAt: number
}

function translationCacheKey(sourceLang: LangCode, targetLang: LangCode, sourceText: string): string {
  const normalized = sourceText.trim().replace(/\s+/g, ' ').toLowerCase()
  return `${sourceLang}:${targetLang}:${normalized}`
}

function readTranslationCache(): Record<string, CachedTranslationEntry> {
  const stored = readJson<unknown>(TRANSLATION_CACHE_KEY)
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {}
  return stored as Record<string, CachedTranslationEntry>
}

/** Look up a previously resolved AI translation so repeat phrases work offline. */
export function loadCachedTranslation(
  sourceLang: LangCode,
  targetLang: LangCode,
  sourceText: string,
): TranslationResult | null {
  const clean = sourceText.trim()
  if (!clean || sourceLang === targetLang) return null
  const cache = readTranslationCache()
  const key = translationCacheKey(sourceLang, targetLang, clean)
  const entry = cache[key]
  if (!entry || typeof entry.translatedText !== 'string' || !entry.translatedText.trim()) return null

  entry.cachedAt = Date.now()
  writeJson(TRANSLATION_CACHE_KEY, cache)

  return {
    sourceText: clean,
    translatedText: entry.translatedText,
    phonetic: typeof entry.phonetic === 'string' ? entry.phonetic : '',
    sourceLang,
    targetLang,
    confidence: 0.96,
    engine: 'ai',
    fromCache: true,
    matchedScenarioId: entry.matchedScenarioId,
    title: entry.title,
    category: entry.category,
    icon: entry.icon,
    entities: entry.entities,
  }
}

/** Persist a clean AI translation locally (bounded LRU) for offline reuse. */
export function saveCachedTranslation(
  sourceLang: LangCode,
  targetLang: LangCode,
  sourceText: string,
  result: TranslationResult,
): void {
  const clean = sourceText.trim()
  if (!clean || sourceLang === targetLang) return
  if (!result.translatedText.trim() || result.entityWarning) return

  const cache = readTranslationCache()
  const key = translationCacheKey(sourceLang, targetLang, clean)
  cache[key] = {
    translatedText: result.translatedText.trim(),
    phonetic: result.phonetic.trim(),
    ...(result.matchedScenarioId ? { matchedScenarioId: result.matchedScenarioId } : {}),
    ...(result.title ? { title: result.title } : {}),
    ...(result.category ? { category: result.category } : {}),
    ...(result.icon ? { icon: result.icon } : {}),
    ...(result.entities ? { entities: result.entities } : {}),
    cachedAt: Date.now(),
  }

  const keys = Object.keys(cache)
  if (keys.length > MAX_TRANSLATION_CACHE_ENTRIES) {
    keys
      .sort((a, b) => (cache[a]?.cachedAt ?? 0) - (cache[b]?.cachedAt ?? 0))
      .slice(0, keys.length - MAX_TRANSLATION_CACHE_ENTRIES)
      .forEach((oldestKey) => {
        delete cache[oldestKey]
      })
  }
  writeJson(TRANSLATION_CACHE_KEY, cache)
}

export function clearTranslationCache(): void {
  try {
    localStorage.removeItem(TRANSLATION_CACHE_KEY)
  } catch {
    // Ignore storage errors in private browsing mode.
  }
}
