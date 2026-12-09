import type { LangCode } from './languages'

/** Languages with phrases authored inline in the scenario tables. */
export type BaseLangCode = Exclude<LangCode, 'tel' | 'eng'>

export type GuideCategory = 'work' | 'health' | 'pay'

export type GuideIcon =
  | 'helmet'
  | 'scaffold'
  | 'zap'
  | 'wrench'
  | 'fall'
  | 'gloves'
  | 'harness'
  | 'mask'
  | 'heat'
  | 'fever'
  | 'stomach'
  | 'vomit'
  | 'cut'
  | 'dizzy'
  | 'clinic'
  | 'pill'
  | 'toilet'
  | 'eye'
  | 'dose'
  | 'water'
  | 'medicine'
  | 'thanks'
  | 'wage'
  | 'overtime'
  | 'advance'
  | 'wallet'
  | 'ration'
  | 'short'
  | 'deduct'
  | 'leave'
  | 'transfer'
  | 'bank'

export interface Phrase {
  text: string
  phon: string
}

export interface Scenario {
  id: string
  category: GuideCategory
  icon: GuideIcon
  title: string
  summary: string
  keywords: string[]
  phrases: Record<LangCode, Phrase>
  /** Reply lines used in conversations, not shown as worker quick guides. */
  sampleOnly?: boolean
}

/** A scenario authored before Telugu and English were added. */
export type BaseScenario = Omit<Scenario, 'phrases'> & {
  phrases: Record<BaseLangCode, Phrase>
}

export const CATEGORY_META: Record<
  GuideCategory,
  { label: string; short: string; color: string; bg: string }
> = {
  work: { label: 'Work & Safety', short: 'Work', color: '#F59E0B', bg: 'rgba(245,158,11,.14)' },
  health: { label: 'Health', short: 'Health', color: '#FB7185', bg: 'rgba(251,113,133,.14)' },
  pay: { label: 'Pay & Leave', short: 'Pay & Leave', color: '#34D399', bg: 'rgba(52,211,153,.14)' },
}
