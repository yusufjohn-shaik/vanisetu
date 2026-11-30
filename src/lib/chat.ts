import type { LangCode, Side } from '../data/languages'
import type { GuideCategory, GuideIcon } from '../data/scenarioTypes'

export type MessageOrigin = 'voice' | 'guide' | 'sample' | 'text'

export interface ChatMessage {
  id: string
  side: Side
  sourceLang: LangCode
  targetLang: LangCode
  sourceText: string
  translatedText: string
  phonetic: string
  confidence: number
  engine: 'offline' | 'ai'
  origin: MessageOrigin
  title?: string
  category?: GuideCategory
  icon?: GuideIcon
  createdAt: number
  feedback?: 'up' | 'down'
  noMatch?: boolean
  apiError?: string
}
