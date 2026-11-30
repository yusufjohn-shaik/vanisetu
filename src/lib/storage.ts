import type { LangCode } from '../data/languages'
import type { ApiSettings } from './translate'

const SETTINGS_KEY = 'vanisetu.settings.v1'
const PREFS_KEY = 'vanisetu.prefs.v1'
const FEEDBACK_KEY = 'vanisetu.feedback.v1'

export const DEFAULT_SETTINGS: ApiSettings = {
  apiKey: '',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  speechKey: '',
  wisprKey: '',
}

export interface Prefs {
  workerLang: LangCode
  localLang: LangCode
  flipped: boolean
}

export const DEFAULT_PREFS: Prefs = {
  workerLang: 'bho',
  localLang: 'tam',
  flipped: false,
}

export interface FeedbackCounts {
  up: number
  down: number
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
    apiKey: typeof stored.apiKey === 'string' ? stored.apiKey : '',
    baseUrl: typeof stored.baseUrl === 'string' && stored.baseUrl.trim() ? stored.baseUrl : DEFAULT_SETTINGS.baseUrl,
    model: typeof stored.model === 'string' && stored.model.trim() ? stored.model : DEFAULT_SETTINGS.model,
    speechKey: typeof stored.speechKey === 'string' ? stored.speechKey : '',
    wisprKey: typeof stored.wisprKey === 'string' ? stored.wisprKey : '',
  }
}

export function saveSettings(settings: ApiSettings): void {
  writeJson(SETTINGS_KEY, settings)
}

export function loadPrefs(): Prefs {
  const stored = readJson<Partial<Prefs>>(PREFS_KEY)
  if (!stored) return DEFAULT_PREFS
  const workerLang = ['bho', 'hin', 'ori', 'ben'].includes(stored.workerLang ?? '')
    ? (stored.workerLang as LangCode)
    : DEFAULT_PREFS.workerLang
  const localLang = ['tam', 'kan', 'mal', 'mar', 'guj'].includes(stored.localLang ?? '')
    ? (stored.localLang as LangCode)
    : DEFAULT_PREFS.localLang
  return { workerLang, localLang, flipped: Boolean(stored.flipped) }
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
