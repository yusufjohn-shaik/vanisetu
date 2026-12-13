import type { LangCode, Side } from '../data/languages'
import type { GuideCategory, GuideIcon } from '../data/scenarioTypes'

export type MessageOrigin = 'voice' | 'guide' | 'sample' | 'text' | 'reply' | 'preview'

export type SpeechEngine = 'wispr' | 'whisper' | 'device'
export type WageVerificationStatus = 'discussed' | 'confirmed' | 'paid'
export type PaymentMention = 'paid-reported' | 'pending-reported'

export interface WageVerification {
  status: WageVerificationStatus
  supervisorAcknowledged: boolean
  paymentMethod?: string
  paymentMention?: PaymentMention
  updatedAt: number
}

export interface SpeechPipelineSnapshot {
  originalSpeech: string
  selectedTranscript: string
  wisprTranscript?: string
  detectedLanguage?: string
  inputLanguage: LangCode
  detectedTerms: string[]
  translatedText: string
  recognitionSource: SpeechEngine | 'scripted'
  wisprStatus: 'live' | 'failed' | 'not-used' | 'scripted'
  wisprError?: string
  durationMs?: number
  recognitionConfidence?: number
  clarity: 'measured-clear' | 'measured-low' | 'not-provided'
  cloudAudioSent: boolean
  translationTextSentToCloud?: boolean
  transcriptStoredLocally: boolean
  safetyRepeatRequired?: boolean
}

export interface FieldEntities {
  amountInr?: number
  overtimeHours?: number
  leaveDays?: number
  paymentMethod?: string
  paymentMention?: PaymentMention
  category?: GuideCategory
  topic?: string
  urgency?: 'urgent' | 'normal'
}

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
  speechEngine?: SpeechEngine
  origin: MessageOrigin
  matchedScenarioId?: string
  durationMs?: number
  detectedTerms?: string[]
  rawTranscript?: string
  entities?: FieldEntities
  wageVerification?: WageVerification
  speechPipeline?: SpeechPipelineSnapshot
  title?: string
  category?: GuideCategory
  icon?: GuideIcon
  createdAt: number
  feedback?: 'up' | 'down'
  needsConfirmation?: boolean
  entityWarning?: string
  suggestedScenarioIds?: string[]
  noMatch?: boolean
  apiError?: string
}
