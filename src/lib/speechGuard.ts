import type { FieldEntities } from './chat'
import type { GuideCategory } from '../data/scenarioTypes'

const SAFETY_TERMS =
  /helmet|safety|scaffold|harness|live wire|electric shock|fire|fall(?:en)?|injur|bleed|blood|chest pain|breath|hospital|ambulance|danger|खतरा|करंट|हेलमेट|मचान|सेफ्टी|चोट|खून|सांस|अस्पताल|बिजली|విద్యుత్|హెల్మెట్|గాయం|రక్తం|மின்சாரம்|தலைக்கவசம்|காயம்|இரத்தம்/iu

export function needsSafetyRepeat(
  text: string,
  category: GuideCategory | undefined,
  entities: FieldEntities | undefined,
  recognitionConfidence: number | undefined,
): boolean {
  const safetySensitive = entities?.urgency === 'urgent' || (category === 'work' && SAFETY_TERMS.test(text))
  if (!safetySensitive) return false
  return recognitionConfidence === undefined || recognitionConfidence < 0.6
}
