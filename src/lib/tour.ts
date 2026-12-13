import { ALL_LANGS, type LangCode } from '../data/languages'

export const TOUR_STORAGE_KEY = 'vanisetu.tour.v1'
export const TOUR_AUTO_START_MS = 2400
export const TOUR_AUTO_SKIP_MS = 30_000

export type TourStep = 0 | 1 | 2 | 3 | 4

export interface TourStorageRecord {
  lang: LangCode
  step: number
  hasSeenTour: Partial<Record<LangCode, boolean>>
  completedAt?: number
  skipped?: boolean
}

export interface TourState {
  tourStep: TourStep
  tourLang: LangCode
  tourStartedAt: number | null
  autoSkipAfterMs: number
  hasSeenTour: Partial<Record<LangCode, boolean>>
  usedHindiFallback: boolean
}

const isValidLang = (code: unknown): code is LangCode =>
  typeof code === 'string' && ALL_LANGS.includes(code as LangCode)

export function isTourSuppressedByUrl(search?: string): boolean {
  const query =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
        ? window.location.search
        : ''
  if (!query) return false
  try {
    return new URLSearchParams(query).get('demo') === '1'
  } catch {
    return false
  }
}

export function loadTourStorage(): TourStorageRecord {
  const empty: TourStorageRecord = { lang: 'eng', step: 0, hasSeenTour: {} }
  try {
    const raw = localStorage.getItem(TOUR_STORAGE_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as Partial<TourStorageRecord> | null
    if (!parsed || typeof parsed !== 'object') return empty

    const seen: Partial<Record<LangCode, boolean>> = {}
    if (parsed.hasSeenTour && typeof parsed.hasSeenTour === 'object' && !Array.isArray(parsed.hasSeenTour)) {
      for (const code of ALL_LANGS) {
        if ((parsed.hasSeenTour as Record<string, unknown>)[code] === true) {
          seen[code] = true
        }
      }
    }

    const lang = isValidLang(parsed.lang) ? parsed.lang : 'eng'
    const step = typeof parsed.step === 'number' && parsed.step >= 0 ? parsed.step : 0
    if (isValidLang(parsed.lang) && step >= 4) {
      seen[parsed.lang] = true
    }

    return {
      lang,
      step,
      hasSeenTour: seen,
      ...(typeof parsed.completedAt === 'number' ? { completedAt: parsed.completedAt } : {}),
      ...(typeof parsed.skipped === 'boolean' ? { skipped: parsed.skipped } : {}),
    }
  } catch {
    return empty
  }
}

function writeTourStorage(record: TourStorageRecord): void {
  try {
    localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(record))
  } catch {
    // Ignore storage errors in private browsing mode.
  }
}

export function hasSeenTourForLang(lang: LangCode): boolean {
  return Boolean(loadTourStorage().hasSeenTour[lang])
}

export function markTourSeen(lang: LangCode, step = 4, skipped = false): TourStorageRecord {
  const current = loadTourStorage()
  const next: TourStorageRecord = {
    lang,
    step,
    hasSeenTour: {
      ...current.hasSeenTour,
      [lang]: true,
    },
    completedAt: Date.now(),
    ...(skipped ? { skipped: true } : {}),
  }
  writeTourStorage(next)
  return next
}

export function createInitialTourState(uiLang: LangCode, autoSkipAfterMs = TOUR_AUTO_SKIP_MS): TourState {
  const stored = loadTourStorage()
  return {
    tourStep: 0,
    tourLang: uiLang,
    tourStartedAt: null,
    autoSkipAfterMs,
    hasSeenTour: stored.hasSeenTour,
    usedHindiFallback: false,
  }
}

export function startTourState(state: TourState, lang: LangCode, now = Date.now()): TourState {
  return {
    ...state,
    tourStep: 1,
    tourLang: lang,
    tourStartedAt: now,
    usedHindiFallback: false,
  }
}

export function advanceTourState(state: TourState): { next: TourState; completed: boolean } {
  if (state.tourStep === 0) {
    return { next: state, completed: false }
  }
  if (state.tourStep >= 4) {
    const nextSeen = { ...state.hasSeenTour, [state.tourLang]: true }
    return {
      completed: true,
      next: {
        ...state,
        tourStep: 0,
        tourStartedAt: null,
        hasSeenTour: nextSeen,
      },
    }
  }
  const nextStep = (state.tourStep + 1) as TourStep
  return {
    completed: false,
    next: {
      ...state,
      tourStep: nextStep,
    },
  }
}

export function skipTourState(state: TourState): TourState {
  if (state.tourStep === 0) return state
  return {
    ...state,
    tourStep: 0,
    tourStartedAt: null,
    hasSeenTour: {
      ...state.hasSeenTour,
      [state.tourLang]: true,
    },
  }
}
